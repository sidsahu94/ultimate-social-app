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

const redisClient = require('../config/redis');

// Global timeout registry for reconnect grace period
const disconnectTimeouts = new Map();
// Global online users registry (userId -> Set of socketIds)
const activeOnlineUsers = new Map();
// Global audio lounge registry (userId -> { _id, name, avatar, isMuted, socketIds: Set<string> })
const loungeParticipants = new Map();
// Authorized 1:1 WebRTC call rooms (callRoomId -> Set<userId>)
const callRoomParticipants = new Map();

const createSocketRateLimiter = () => {
  const hits = new Map();
  return (event, maxCount = 20, windowMs = 10000) => {
    const now = Date.now();
    const entry = hits.get(event) || [];
    const recent = entry.filter((t) => now - t < windowMs);
    if (recent.length >= maxCount) return false;
    recent.push(now);
    hits.set(event, recent);
    return true;
  };
};

module.exports = (io) => {
  // =================================================================
  // MIDDLEWARE: Authentication & Session Validation
  // =================================================================
  io.use(async (socket, next) => {
    try {
      let token = null;

      // 1. Handshake Auth short-lived access token first
      if (socket.handshake.auth && socket.handshake.auth.token) {
        token = socket.handshake.auth.token;
      }

      if (!token) {
        return next(new Error('Authentication error: No access token provided'));
      }

      const blacklisted = await redisClient.get(`blacklist:${token}`).catch(() => null);
      if (blacklisted) {
        return next(new Error('Authentication error: Token revoked'));
      }

      // 2. Verify strictly against JWT_SECRET (never accept long-lived refresh tokens here)
      const decoded = jwt.verify(token, process.env.JWT_SECRET || '');

      // 3. Validate User & Ban Status in DB + Redis
      const user = await User.findById(decoded.id).select('_id name avatar role isBanned isDeleted');

      if (!user || user.isDeleted) {
        return next(new Error('Authentication error: User not found or deactivated'));
      }

      const redisBanned = await redisClient.get(`banned:${user._id}`).catch(() => null);
      if (user.role === 'banned' || user.isBanned || redisBanned) {
        return next(new Error('Authentication error: Account banned'));
      }

      // 4. Attach User Context to Socket
      socket.user = user;
      socket.userId = user._id.toString();

      // Auto-join personal room for direct emits (and privileged admin moderation room)
      socket.join(socket.userId);
      if (user.role === 'admin') {
        socket.join('admins');
      }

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
    const allowSocketEvent = createSocketRateLimiter();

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
      if (!allowSocketEvent('call:start', 10, 60000)) return;
      if (!toUserId || !roomId || !mongoose.Types.ObjectId.isValid(String(toUserId))) return;
      const targetId = String(toUserId);
      const cleanRoom = String(roomId).trim();

      // Prevent hijacking an existing call room owned by other users
      const existingParticipants = callRoomParticipants.get(cleanRoom);
      if (existingParticipants && !existingParticipants.has(userId)) {
        socket.emit('room:error', { message: 'Cannot hijack an active call room' });
        return;
      }
      const foreignDbCall = await ActiveCall.exists({
        roomId: cleanRoom,
        host: { $ne: userId },
        participants: { $ne: userId },
      });
      if (foreignDbCall) {
        socket.emit('room:error', { message: 'Unauthorized call room ID' });
        return;
      }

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

    socket.on('call:signal', async ({ to, signal, roomId } = {}) => {
      if (!to || !signal) return;
      const targetSocketId = String(to);
      // Verify target socket shares an authorized call room with sender
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (!targetSocket) return;
      const sharedRoom = roomId
        ? (socket.rooms.has(String(roomId)) && targetSocket.rooms.has(String(roomId)))
        : Array.from(socket.rooms).some((r) => r !== socket.id && r !== userId && targetSocket.rooms.has(r));
      if (!sharedRoom) return;
      io.to(targetSocketId).emit('call:signal', { signal, from: socket.id });
    });

    socket.on('call:rejected', ({ roomId } = {}) => {
      if (!roomId) return;
      const cleanRoom = String(roomId);
      if (socket.rooms.has(cleanRoom) || callRoomParticipants.get(cleanRoom)?.has(userId)) {
        io.to(cleanRoom).emit('call:rejected');
        callRoomParticipants.delete(cleanRoom);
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
      try {
        if (!spaceId || !mongoose.Types.ObjectId.isValid(String(spaceId))) return;
        const activeSpace = await Space.exists({ _id: spaceId, isActive: { $ne: false } });
        if (!activeSpace) {
          socket.emit('room:error', { message: 'Audio space is inactive or unavailable' });
          return;
        }
        const room = `space_${spaceId}`;
        socket.join(room);
        io.to(room).emit('space:user-joined', { spaceId, user: socket.user });
      } catch (_) {}
    });

    socket.on('space:leave', ({ spaceId } = {}) => {
      if (!spaceId) return;
      const room = `space_${spaceId}`;
      socket.leave(room);
      io.to(room).emit('space:user-left', { spaceId, userId });
    });

    socket.on('space:raise-hand', ({ spaceId } = {}) => {
      if (!allowSocketEvent('space:raise-hand', 5, 30000)) return;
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
      const safeLevel = Math.max(0, Math.min(100, Number(audioLevel) || 0));
      socket.to(room).emit('space:speaking', { spaceId, userId, audioLevel: safeLevel });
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
      if (!allowSocketEvent('live:comment', 15, 10000)) return;
      if (!payload.roomId || !socket.rooms.has(String(payload.roomId))) return;
      const text = String(payload.text || payload.message || payload.content || '').trim().slice(0, 300);
      if (!text) return;
      io.to(String(payload.roomId)).emit('live:comment', {
        roomId: String(payload.roomId),
        text,
        message: text,
        createdAt: new Date().toISOString(),
        user: { _id: userId, name: socket.user.name, avatar: socket.user.avatar }
      });
    });

    socket.on('live:reaction', (payload = {}) => {
      if (!allowSocketEvent('live:reaction', 20, 10000)) return;
      if (!payload.roomId || !socket.rooms.has(String(payload.roomId))) return;
      const emoji = String(payload.emoji || '❤️').slice(0, 8);
      io.to(String(payload.roomId)).emit('live:reaction', { roomId: String(payload.roomId), emoji, userId });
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
      let stillOnlineElsewhere = false;
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          activeOnlineUsers.delete(userId);
          io.emit('user:offline', userId);
        } else {
          stillOnlineElsewhere = true;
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

      // Only schedule ActiveCall destruction if this user has no other open tabs/sockets
      if (stillOnlineElsewhere) {
        return;
      }

      const timeoutId = setTimeout(async () => {
        try {
          if (activeOnlineUsers.has(userId)) {
            disconnectTimeouts.delete(userId);
            return;
          }
          const calls = await ActiveCall.find({ host: userId });

          if (calls.length > 0) {
            calls.forEach((call) => {
              if (call.roomId) {
                io.to(call.roomId).emit('call:ended', {
                  reason: 'host_disconnected'
                });
                callRoomParticipants.delete(call.roomId);
              }
            });

            await ActiveCall.deleteMany({ host: userId });

            console.log(`[WebRTC] Host ${userId} dropped. Room destroyed after grace period.`);
          }
        } catch (err) {
          console.error('Error cleaning up WebRTC call:', err);
        }

        disconnectTimeouts.delete(userId);
      }, 15000);

      disconnectTimeouts.set(userId, timeoutId);
    });
  });
};