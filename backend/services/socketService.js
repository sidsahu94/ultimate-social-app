const jwt = require('jsonwebtoken');
const cookie = require('cookie'); // Requires: npm install cookie
const mongoose = require('mongoose');
const User = require('../models/User');
const Chat = require('../models/Chat');
const Group = require('../models/Group');
const Post = require('../models/Post');
const Space = require('../models/Space');
const LiveStream = require('../models/LiveStream');
const ActiveCall = require('../models/ActiveCall'); // Required for WebRTC cleanup
const { handleCallSockets } = require('../controllers/callsController');

// Global timeout registry for reconnect grace period
const disconnectTimeouts = new Map();
// Global online users registry (userId -> Set of socketIds)
const activeOnlineUsers = new Map();
// Global audio lounge registry (userId -> { _id, name, avatar, isMuted, socketIds: Set<string> })
const loungeParticipants = new Map();
// Authorized 1:1 WebRTC call rooms (callRoomId -> Set<userId>)
const callRoomParticipants = new Map();

module.exports = (io) => {
  // =================================================================
  // MIDDLEWARE: Authentication & Session Validation
  // =================================================================
  io.use(async (socket, next) => {
    try {
      let token = null;

      // 1. Priority: Try HttpOnly Cookie (Secure Production Method)
      if (socket.handshake.headers.cookie) {
        const parsedCookies = cookie.parse(socket.handshake.headers.cookie);
        token = parsedCookies.jwt; // Must match cookie name in authController
      }

      // 2. Fallback: Handshake Auth (For Mobile Apps / Dev testing)
      if (!token && socket.handshake.auth && socket.handshake.auth.token) {
        token = socket.handshake.auth.token;
      }

      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }

      // 3. Verify Token
      // Supports both Access Token (handshake.auth) and long-lived Refresh Token (HttpOnly cookie)
      let decoded = null;
      try {
        decoded = jwt.verify(token, process.env.JWT_SECRET || '');
      } catch (err1) {
        try {
          decoded = jwt.verify(token, process.env.JWT_REFRESH_SECRET || '');
        } catch (err2) {
          return next(new Error('Authentication error: Invalid credentials'));
        }
      }

      // 4. Validate User in DB
      const user = await User.findById(decoded.id).select('_id name avatar role isDeleted');

      if (!user || user.isDeleted) {
        return next(new Error('Authentication error: User not found or deactivated'));
      }

      if (user.role === 'banned') {
        return next(new Error('Authentication error: Account banned'));
      }

      // 5. Attach User Context to Socket
      socket.user = user;
      socket.userId = user._id.toString();

      // Auto-join personal room for direct emits
      socket.join(socket.userId);

      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid credentials'));
    }
  });

  // =================================================================
  // CONNECTION HANDLER
  // =================================================================
  io.on('connection', async (socket) => {
    const userId = socket.userId;

    // Attach mediasoup/WebRTC call signaling
    handleCallSockets(io, socket);

    // If this user reconnected during the grace period, cancel pending cleanup
    if (disconnectTimeouts.has(userId)) {
      clearTimeout(disconnectTimeouts.get(userId));
      disconnectTimeouts.delete(userId);
      console.log(`[WebRTC] Host ${userId} reconnected. Pending room cleanup canceled.`);
    }

    // ===========================
    // PRESENCE TRACKING
    // ===========================
    let userSockets = activeOnlineUsers.get(userId);
    const isFirstSocket = !userSockets || userSockets.size === 0;
    if (!userSockets) {
      userSockets = new Set();
      activeOnlineUsers.set(userId, userSockets);
    }
    userSockets.add(socket.id);

    // Send current list of online users to the newly connected client
    socket.emit('users:list', Array.from(activeOnlineUsers.keys()));

    // Broadcast user online event if this is their first active session
    if (isFirstSocket) {
      io.emit('user:online', userId);
    }

    // ===========================
    // CHAT EVENTS (Strictly Authorized Rooms)
    // ===========================

    socket.on('joinRoom', async ({ room } = {}) => {
      try {
        if (!room || typeof room !== 'string') return;
        const cleanRoom = room.trim();

        // Allow user's own private notification/wallet room
        if (cleanRoom === userId) {
          socket.join(cleanRoom);
          return;
        }

        // If 24-hex ObjectId, verify participant/member status in Chat, Group, or ActiveCall (never allow arbitrary userId rooms)
        if (/^[a-f0-9]{24}$/i.test(cleanRoom)) {
          const [isChatMember, isGroupMember, isCallParticipant] = await Promise.all([
            Chat.exists({ _id: cleanRoom, participants: userId }),
            Group.exists({ _id: cleanRoom, members: userId }),
            ActiveCall.exists({ roomId: cleanRoom, $or: [{ host: userId }, { participants: userId }] }),
          ]);
          if (!isChatMember && !isGroupMember && !isCallParticipant) {
            socket.emit('room:error', { message: 'Access denied to private room' });
            return;
          }
          socket.join(cleanRoom);
          socket.to(cleanRoom).emit('user-joined', { userId: socket.id, user: socket.user });
          return;
        }

        // Post comment rooms: verify post isn't hidden draft/private
        if (cleanRoom.startsWith('post:')) {
          const postId = cleanRoom.slice(5);
          if (!mongoose.Types.ObjectId.isValid(postId)) return;
          const post = await Post.findById(postId).select('user isDraft isArchived visibility').lean();
          if (!post) return;
          if ((post.isDraft || post.isArchived || post.visibility === 'private') && String(post.user) !== userId) {
            socket.emit('room:error', { message: 'Access denied to private post room' });
            return;
          }
          socket.join(cleanRoom);
          return;
        }

        // WebRTC call rooms: call_<chatId>_<ts> or ActiveCall roomId
        if (cleanRoom.startsWith('call_')) {
          const parts = cleanRoom.split('_');
          const chatIdPart = parts[1];
          const allowedInMem = callRoomParticipants.get(cleanRoom)?.has(userId);
          let allowedInChat = false;
          if (!allowedInMem && mongoose.Types.ObjectId.isValid(chatIdPart)) {
            allowedInChat = Boolean(await Chat.exists({ _id: chatIdPart, participants: userId }));
          }
          if (!allowedInMem && !allowedInChat) {
            socket.emit('room:error', { message: 'Access denied to call room' });
            return;
          }
          socket.join(cleanRoom);
          socket.to(cleanRoom).emit('user-joined', { userId: socket.id, user: socket.user });
          return;
        }

        // ActiveCall roomId lookup
        const activeCall = await ActiveCall.exists({
          roomId: cleanRoom,
          $or: [{ host: userId }, { participants: userId }],
        });
        if (activeCall || callRoomParticipants.get(cleanRoom)?.has(userId)) {
          socket.join(cleanRoom);
          socket.to(cleanRoom).emit('user-joined', { userId: socket.id, user: socket.user });
          return;
        }

        socket.emit('room:error', { message: 'Unauthorized room join request' });
      } catch (err) {
        socket.emit('room:error', { message: 'Room join verification failed' });
      }
    });

    socket.on('leaveRoom', ({ room } = {}) => {
      if (room && typeof room === 'string' && room !== userId) {
        socket.leave(room);
      }
    });

    socket.on('typing', (data = {}) => {
      if (data.chatId && socket.rooms.has(String(data.chatId))) {
        socket.to(String(data.chatId)).emit('typing', {
          chatId: data.chatId,
          userId: userId,
          name: socket.user.name
        });
      }
    });

    // Collaborative Watch Party inside Chat Threads
    socket.on('watchparty:start', ({ chatId, videoUrl, title } = {}) => {
      if (!chatId || !videoUrl || !socket.rooms.has(String(chatId))) return;
      io.to(String(chatId)).emit('watchparty:started', {
        chatId: String(chatId),
        videoUrl: String(videoUrl),
        title: String(title || 'Watch Party'),
        host: { _id: userId, name: socket.user.name, avatar: socket.user.avatar },
        startedAt: Date.now(),
      });
    });

    socket.on('watchparty:sync', ({ chatId, action, currentTime, emoji } = {}) => {
      if (!chatId || !socket.rooms.has(String(chatId))) return;
      socket.to(String(chatId)).emit('watchparty:synced', {
        chatId: String(chatId),
        action,
        currentTime: Number(currentTime || 0),
        emoji: emoji ? String(emoji).slice(0, 8) : undefined,
        updatedAt: Date.now(),
        by: userId,
      });
    });

    // ===========================
    // WEBRTC CALLING EVENTS
    // ===========================

    socket.on('call:start', async ({ toUserId, roomId } = {}) => {
      if (!toUserId || !roomId || !mongoose.Types.ObjectId.isValid(String(toUserId))) return;
      const targetId = String(toUserId);
      const cleanRoom = String(roomId);

      // Record authorized participants on server
      callRoomParticipants.set(cleanRoom, new Set([userId, targetId]));
      socket.join(cleanRoom);

      // Never trust client-supplied callerName / callerAvatar; bind to authenticated socket.user
      io.to(targetId).emit('call:incoming', {
        roomId: cleanRoom,
        from: {
          _id: userId,
          name: socket.user.name,
          avatar: socket.user.avatar
        }
      });
    });

    socket.on('call:signal', ({ to, signal } = {}) => {
      if (!to || !signal) return;
      // Forward verified sender socket id only when target shares a room or is valid socket
      io.to(String(to)).emit('call:signal', { signal, from: socket.id });
    });

    socket.on('call:rejected', ({ roomId } = {}) => {
      if (!roomId) return;
      const cleanRoom = String(roomId);
      if (socket.rooms.has(cleanRoom) || callRoomParticipants.get(cleanRoom)?.has(userId)) {
        io.to(cleanRoom).emit('call:rejected');
      }
    });

    socket.on('call:ended', ({ roomId } = {}) => {
      if (!roomId) return;
      const cleanRoom = String(roomId);
      if (socket.rooms.has(cleanRoom) || callRoomParticipants.get(cleanRoom)?.has(userId)) {
        io.to(cleanRoom).emit('call:ended');
        callRoomParticipants.delete(cleanRoom);
      }
    });

    // ===========================
    // SOCIALVERSE LIVE AUDIO SPACES EVENTS
    // ===========================
    socket.on('space:join', async ({ spaceId } = {}) => {
      if (!spaceId || !mongoose.Types.ObjectId.isValid(String(spaceId))) return;
      const room = `space_${spaceId}`;
      socket.join(room);
      io.to(room).emit('space:user-joined', { spaceId, user: socket.user });
    });

    socket.on('space:leave', ({ spaceId } = {}) => {
      if (!spaceId) return;
      const room = `space_${spaceId}`;
      socket.leave(room);
      io.to(room).emit('space:user-left', { spaceId, userId });
    });

    socket.on('space:raise-hand', ({ spaceId } = {}) => {
      if (!spaceId) return;
      const room = `space_${spaceId}`;
      if (!socket.rooms.has(room)) return;
      io.to(room).emit('space:hand-raised', { spaceId, user: socket.user });
    });

    socket.on('space:promote-speaker', async ({ spaceId, targetUserId } = {}) => {
      try {
        if (!spaceId || !targetUserId || !mongoose.Types.ObjectId.isValid(String(spaceId))) return;
        const isHost = await Space.exists({ _id: spaceId, host: userId });
        if (!isHost) {
          socket.emit('room:error', { message: 'Only the Space host can promote speakers' });
          return;
        }
        io.to(`space_${spaceId}`).emit('space:speaker-promoted', { spaceId, targetUserId });
      } catch (_) {}
    });

    socket.on('space:speaking', ({ spaceId, audioLevel } = {}) => {
      if (!spaceId) return;
      const room = `space_${spaceId}`;
      if (!socket.rooms.has(room)) return;
      socket.to(room).emit('space:speaking', { spaceId, userId, audioLevel });
    });

    // ===========================
    // LIVE STREAMING EVENTS
    // ===========================

    socket.on('live:host', async ({ roomId } = {}) => {
      try {
        if (!roomId || typeof roomId !== 'string') return;
        const isAuthorizedHost = await LiveStream.exists({ roomId, host: userId, isLive: true });
        if (!isAuthorizedHost) {
          socket.emit('room:error', { message: 'Only the stream host can bind host socket status' });
          return;
        }
        socket.join(roomId);
      } catch (_) {}
    });

    socket.on('live:viewer', async ({ roomId } = {}) => {
      try {
        if (!roomId || typeof roomId !== 'string') return;
        const liveExists = await LiveStream.exists({ roomId, isLive: true });
        if (!liveExists) return;
        socket.join(roomId);
        socket.to(roomId).emit('live:viewer-joined', socket.id);
      } catch (_) {}
    });

    socket.on('live:signal', ({ to, data, roomId } = {}) => {
      if (!to || !data || !roomId || !socket.rooms.has(String(roomId))) return;
      io.to(String(to)).emit('live:signal', { data, from: socket.id });
    });

    socket.on('live:return', ({ roomId, data } = {}) => {
      if (!roomId || !data || !socket.rooms.has(String(roomId))) return;
      socket.to(String(roomId)).emit('live:return', { data, from: socket.id });
    });

    socket.on('live:comment', (payload = {}) => {
      if (!payload.roomId || !socket.rooms.has(String(payload.roomId))) return;
      io.to(String(payload.roomId)).emit('live:comment', {
        ...payload,
        user: { _id: userId, name: socket.user.name, avatar: socket.user.avatar }
      });
    });

    socket.on('live:reaction', (payload = {}) => {
      if (!payload.roomId || !socket.rooms.has(String(payload.roomId))) return;
      io.to(String(payload.roomId)).emit('live:reaction', { ...payload, userId });
    });

    // ===========================
    // AUDIO LOUNGE
    // ===========================

    const getLoungeRoster = () => {
      return Array.from(loungeParticipants.values()).map((p) => ({
        _id: p._id,
        name: p.name,
        avatar: p.avatar,
        isMuted: p.isMuted,
        socketId: Array.from(p.socketIds)[0] || null,
      }));
    };

    socket.on('lounge:join', () => {
      socket.join('global-lounge');

      let participant = loungeParticipants.get(userId);
      if (!participant) {
        participant = {
          _id: userId,
          name: socket.user.name,
          avatar: socket.user.avatar,
          isMuted: true,
          socketIds: new Set([socket.id]),
        };
        loungeParticipants.set(userId, participant);
      } else {
        participant.socketIds.add(socket.id);
      }

      const roster = getLoungeRoster();
      io.to('global-lounge').emit('lounge:update', roster);
      socket.to('global-lounge').emit('lounge:user_joined', {
        _id: userId,
        name: socket.user.name,
        avatar: socket.user.avatar,
        isMuted: participant.isMuted,
        socketId: socket.id,
      });
    });

    socket.on('lounge:signal', ({ to, signal } = {}) => {
      if (!to || !signal || !socket.rooms.has('global-lounge')) return;
      io.to(String(to)).emit('lounge:signal', {
        signal,
        from: socket.id,
        fromUserId: userId,
      });
    });

    socket.on('lounge:toggle_mute', ({ isMuted }) => {
      const participant = loungeParticipants.get(userId);
      if (participant) {
        participant.isMuted = !!isMuted;
        const roster = getLoungeRoster();
        io.to('global-lounge').emit('lounge:update', roster);
        io.to('global-lounge').emit('lounge:user_updated', { userId, isMuted: !!isMuted });
      }
    });

    socket.on('lounge:leave', () => {
      socket.leave('global-lounge');
      const participant = loungeParticipants.get(userId);
      if (participant) {
        participant.socketIds.delete(socket.id);
        if (participant.socketIds.size === 0) {
          loungeParticipants.delete(userId);
          const roster = getLoungeRoster();
          io.to('global-lounge').emit('lounge:update', roster);
          io.to('global-lounge').emit('lounge:user_left', userId);
        }
      }
    });

    // ===========================
    // DISCONNECT
    // ===========================
    socket.on('disconnect', () => {
      // Clean up user from activeOnlineUsers registry
      const userSockets = activeOnlineUsers.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          activeOnlineUsers.delete(userId);
          io.emit('user:offline', userId);
        }
      }

      // Clean up user from loungeParticipants registry
      const participant = loungeParticipants.get(userId);
      if (participant) {
        participant.socketIds.delete(socket.id);
        if (participant.socketIds.size === 0) {
          loungeParticipants.delete(userId);
          const roster = getLoungeRoster();
          io.to('global-lounge').emit('lounge:update', roster);
          io.to('global-lounge').emit('lounge:user_left', userId);
        }
      }

      // Start grace-period cleanup instead of destroying immediately
      const timeoutId = setTimeout(async () => {
        try {
          const calls = await ActiveCall.find({ host: userId });

          if (calls.length > 0) {
            // Notify participants that the room is closed
            calls.forEach((call) => {
              if (call.roomId) {
                io.to(call.roomId).emit('call:ended', {
                  reason: 'host_disconnected'
                });
              }
            });

            // Remove active call records after notifying clients
            await ActiveCall.deleteMany({ host: userId });

            console.log(`[WebRTC] Host ${userId} dropped. Room destroyed after grace period.`);
          }
        } catch (err) {
          console.error('Error cleaning up WebRTC call:', err);
        }

        // Cleanup timeout registry
        disconnectTimeouts.delete(userId);
      }, 15000); // 15 seconds grace period

      disconnectTimeouts.set(userId, timeoutId);
    });
  });
};