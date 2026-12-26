const mongoose = require('mongoose');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const User = require('../models/User');

let createNotification = async () => {};
try {
  createNotification = require('../utils/notify');
} catch (_) {}

const asIds = (arr = []) => [...new Set(arr.map(String).filter(Boolean))];
const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const chatPopulate = [
  { path: 'participants', select: 'name avatar isVerified userStatus role' },
  { path: 'admins', select: 'name avatar role' },
  {
    path: 'lastMessage',
    select: 'content sender createdAt isForwarded media audio type isEncrypted editedAt deletedAt',
    populate: { path: 'sender', select: 'name avatar' },
  },
  {
    path: 'pinnedMessages',
    select: 'content sender createdAt media audio type isEncrypted isForwarded editedAt',
    populate: { path: 'sender', select: 'name avatar' },
  },
];

const messagePopulate = [
  { path: 'sender', select: 'name avatar' },
  {
    path: 'replyTo',
    select: 'content sender isEncrypted media audio deletedAt',
    populate: { path: 'sender', select: 'name avatar' },
  },
];

const toIdString = (p) => (p && p._id ? String(p._id) : String(p || ''));

const emitToChat = async (req, chat, event, payload) => {
  const io = req.app.get('io') || global.io;
  if (!io || !chat?.participants) return;
  chat.participants.forEach((p) => {
    const pid = toIdString(p);
    if (pid) io.to(pid).emit(event, payload);
  });
};

const ensureParticipant = (chat, userId) => {
  const uid = String(userId?._id || userId || '');
  return chat?.participants?.some((p) => toIdString(p) === uid);
};

const findChatOrFail = async (chatId, userId, res) => {
  if (!isValidId(chatId)) {
    res.status(400).json({ message: 'Invalid chat id' });
    return null;
  }
  const chat = await Chat.findById(chatId).populate(chatPopulate);
  if (!chat) {
    res.status(404).json({ message: 'Chat not found' });
    return null;
  }
  if (!ensureParticipant(chat, userId) && String(userId.role || '') !== 'admin') {
    res.status(403).json({ message: 'Not allowed' });
    return null;
  }
  return chat;
};

exports.createChat = async (req, res) => {
  try {
    const participants = req.body.participants || [];
    const name = String(req.body.name || '').trim();
    const isGroup = Boolean(req.body.isGroup);

    const memberIds = asIds([...(participants || []), req.user._id.toString()]);
    if (memberIds.length < 2) {
      return res.status(400).json({ message: 'Need at least 2 members' });
    }

    if (isGroup && !name) {
      return res.status(400).json({ message: 'Group name is required' });
    }

    const otherMembers = memberIds.filter((id) => id !== String(req.user._id));
    const [me, targets] = await Promise.all([
      User.findById(req.user._id).select('blockedUsers'),
      User.find({ _id: { $in: otherMembers } }).select('blockedUsers isDeleted isDeactivated role'),
    ]);

    if (targets.length !== otherMembers.length || targets.some((t) => t.isDeleted || t.isDeactivated || t.role === 'banned')) {
      return res.status(404).json({ message: 'Selected user is unavailable' });
    }

    for (const t of targets) {
      if (me?.blockedUsers?.map(String).includes(String(t._id)) || t.blockedUsers?.map(String).includes(String(me._id))) {
        return res.status(403).json({ message: 'You cannot chat with this user (Blocked).' });
      }
      if (isGroup) {
        for (const otherT of targets) {
          if (String(otherT._id) !== String(t._id) && t.blockedUsers?.map(String).includes(String(otherT._id))) {
            return res.status(403).json({ message: 'Two selected members have blocked each other.' });
          }
        }
      }
    }

    if (!isGroup && memberIds.length === 2) {
      const existing = await Chat.findOne({
        isGroup: false,
        participants: { $all: memberIds, $size: 2 },
      })
        .populate(chatPopulate)
        .populate({
          path: 'lastMessage',
          populate: { path: 'sender', select: 'name avatar' },
        });

      if (existing) return res.json(existing);
    }

    const chat = await Chat.create({
      participants: memberIds,
      name: isGroup ? name : '',
      chatName: isGroup ? name : '',
      isGroup,
      isGroupChat: isGroup,
      admins: isGroup ? [req.user._id] : [],
      unread: {},
      pinnedMessages: [],
    });

    const populated = await Chat.findById(chat._id).populate(chatPopulate);

    await emitToChat(req, populated, 'chat:created', populated);
    res.status(201).json(populated);
  } catch (e) {
    console.error('createChat error:', e);
    res.status(500).json({ message: 'Error creating chat' });
  }
};

exports.createGroupChat = async (req, res) => {
  req.body.isGroup = true;
  return exports.createChat(req, res);
};

exports.getChats = async (req, res) => {
  try {
    const chats = await Chat.find({ participants: req.user._id })
      .populate(chatPopulate)
      .sort({ updatedAt: -1 });

    res.json(chats);
  } catch (err) {
    console.error('getChats Error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getChatById = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId).populate(chatPopulate);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });

    if (!ensureParticipant(chat, req.user._id) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Not allowed' });
    }

    const limit = 50;
    const cursor = req.query.cursor || req.query.before;
    const now = new Date();
    const query = {
      chat: chatId,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    };

    if (cursor) {
      const parsedCursor = new Date(cursor);
      if (!Number.isNaN(parsedCursor.getTime())) query.createdAt = { $lt: parsedCursor };
    }

    const messages = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate(messagePopulate)
      .lean();

    const nextCursor = messages.length ? messages[messages.length - 1].createdAt : null;

    let slowModeRemainingSeconds = 0;
    if (chat.isGroup && chat.slowModeSeconds > 0) {
      try {
        const redisClient = require('../config/redis');
        const blockedUntil = await redisClient.get(`slowmode:${chatId}:${req.user._id}`);
        if (blockedUntil) {
          slowModeRemainingSeconds = Math.max(0, Math.ceil((Number(blockedUntil) - Date.now()) / 1000));
        }
      } catch (_) {}
    }

    res.json({
      ...chat.toObject(),
      messages: messages.slice().reverse(),
      nextCursor,
      slowModeRemainingSeconds,
    });
  } catch (err) {
    console.error('getChatById error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getMessages = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId).select('participants');
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Not allowed' });
    }

    const limit = 50;
    const cursor = req.query.before || req.query.cursor;
    const now = new Date();
    const query = {
      chat: chatId,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    };
    if (cursor) {
      const parsedCursor = new Date(cursor);
      if (!Number.isNaN(parsedCursor.getTime())) query.createdAt = { $lt: parsedCursor };
    }

    const messages = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate(messagePopulate)
      .lean();

    res.json(messages);
  } catch (err) {
    console.error('getMessages error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id)) {
      return res.status(403).json({ message: 'Not allowed' });
    }

    // Enforce mutual block check even on existing 1-on-1 threads
    if (!chat.isGroup && !chat.isGroupChat) {
      const otherPid = (chat.participants || []).map(toIdString).find((pid) => pid !== String(req.user._id));
      if (otherPid) {
        const [meDoc, peerDoc] = await Promise.all([
          User.findById(req.user._id).select('blockedUsers').lean(),
          User.findById(otherPid).select('blockedUsers').lean(),
        ]);
        if (
          (meDoc?.blockedUsers || []).map(String).includes(otherPid) ||
          (peerDoc?.blockedUsers || []).map(String).includes(String(req.user._id))
        ) {
          return res.status(403).json({ message: 'You cannot send messages to this user (Blocked).' });
        }
      }
    }

    const isGroupAdmin =
      (chat.admins || []).map(toIdString).includes(String(req.user._id)) ||
      String(req.user.role) === 'admin';

    if (chat.isGroup && (chat.announcementsOnly || chat.adminsOnly) && !isGroupAdmin) {
      return res.status(403).json({ message: 'This group is set to Admin-Only Announcements.' });
    }

    if (chat.isGroup && chat.slowModeSeconds > 0 && !isGroupAdmin) {
      try {
        const redisClient = require('../config/redis');
        const slowKey = `slowmode:${chatId}:${req.user._id}`;
        const blockedUntil = await redisClient.get(slowKey);
        if (blockedUntil) {
          const secsLeft = Math.max(1, Math.ceil((Number(blockedUntil) - Date.now()) / 1000));
          return res.status(429).json({
            message: `Slow mode active. Please wait ${secsLeft}s before sending again.`,
            retryAfter: secsLeft,
          });
        }
        await redisClient.setEx(
          slowKey,
          String(Date.now() + chat.slowModeSeconds * 1000),
          chat.slowModeSeconds
        );
      } catch (_) {}
    }

    const {
      content = '',
      media = null,
      audio = null,
      replyTo = null,
      isForwarded = false,
      isEncrypted = false,
      isEphemeral = false,
      ephemeralDuration = 0,
      type = 'text',
      pollOptions = [],
    } = req.body;

    const sanitizeMediaUrl = (u) => {
      if (!u) return null;
      const s = String(u).trim();
      return /^(\/uploads\/|https?:\/\/)/i.test(s) ? s : null;
    };
    const safeMedia = sanitizeMediaUrl(media);
    const safeAudio = sanitizeMediaUrl(audio);
    const safePollOptions = Array.isArray(pollOptions)
      ? pollOptions
          .map((opt) => ({
            text: String(opt?.text ?? opt ?? '').trim().slice(0, 120),
            votes: [],
          }))
          .filter((opt) => opt.text)
          .slice(0, 8)
      : [];
    if (type === 'poll' && safePollOptions.length < 2) {
      return res.status(400).json({ message: 'Polls require at least 2 valid options' });
    }

    const duration = Math.min(Math.max(0, Number(ephemeralDuration || chat.ephemeralDuration || 0) || 0), 604800);
    const shouldExpire = Boolean(isEphemeral) || duration > 0;
    const expiresAt = shouldExpire && duration > 0 ? new Date(Date.now() + duration * 1000) : null;

    const message = await Message.create({
      chat: chatId,
      sender: req.user._id,
      content: String(content || ''),
      media: safeMedia,
      audio: safeAudio,
      replyTo: replyTo || null,
      isForwarded,
      isEncrypted: isEncrypted || !!chat.isSecret,
      isEphemeral: shouldExpire,
      ephemeralDuration: duration,
      expiresAt,
      type,
      pollOptions: safePollOptions,
    });

    const incOps = {};
    chat.participants.forEach((p) => {
      const pid = toIdString(p);
      if (isValidId(pid) && pid !== String(req.user._id)) {
        incOps[`unread.${pid}`] = 1;
      }
    });

    const updateQuery = {
      $set: { lastMessage: message._id, updatedAt: new Date() },
      ...(Object.keys(incOps).length > 0 ? { $inc: incOps } : {}),
    };

    try {
      await Chat.findByIdAndUpdate(chatId, updateQuery);
    } catch (_) {
      // Repair corrupted null unread map and retry increment
      await Chat.updateOne({ _id: chatId }, { $set: { unread: {}, lastMessage: message._id, updatedAt: new Date() } });
    }

    const populatedMsg = await Message.findById(message._id).populate(messagePopulate);

    await emitToChat(req, chat, 'receiveMessage', { chatId, message: populatedMsg });

    // Send Web Push to participants not currently online on Socket.IO
    try {
      const { sendPushToUser } = require('./notificationsController');
      const io = req.app.get('io') || global.io;
      for (const pidRaw of chat.participants || []) {
        const pid = toIdString(pidRaw);
        if (!pid || pid === String(req.user._id)) continue;
        const roomSize = io?.sockets?.adapter?.rooms?.get(pid)?.size || 0;
        if (roomSize === 0) {
          sendPushToUser(pid, {
            title: req.user.name || 'New Message',
            body: isEncrypted ? '🔒 Encrypted Secret Message' : (content || 'Sent an attachment').slice(0, 80),
            url: `/chat/${chatId}`,
          }).catch(() => {});
        }
      }
    } catch (_) {}

    res.json(populatedMsg);
  } catch (err) {
    console.error('sendMessage error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateMessage = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const { newContent, content, isEncrypted } = req.body;
    const msg = await Message.findById(messageId);
    if (!msg || String(msg.chat) !== String(chatId) || msg.deletedAt) {
      return res.status(404).json({ message: 'Message not found' });
    }
    if (String(msg.sender) !== String(req.user._id) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Not allowed' });
    }

    const nextText = typeof newContent === 'string' ? newContent : (typeof content === 'string' ? content : msg.content);
    if (!String(nextText || '').trim()) {
      return res.status(400).json({ message: 'Edited message content cannot be empty' });
    }
    msg.content = nextText;
    if (typeof isEncrypted === 'boolean') msg.isEncrypted = isEncrypted;
    msg.editedAt = new Date();
    await msg.save();

    const populated = await Message.findById(msg._id).populate(messagePopulate);
    const chat = await Chat.findById(chatId).select('participants lastMessage');
    await emitToChat(req, chat, 'message:updated', {
      chatId,
      messageId: msg._id,
      newContent: populated.content,
      editedAt: populated.editedAt,
      pollOptions: populated.pollOptions,
    });
    if (chat && String(chat.lastMessage) === String(msg._id)) {
      await emitToChat(req, chat, 'chat:updated', { _id: chatId, lastMessage: populated });
    }

    res.json(populated);
  } catch (err) {
    console.error('updateMessage error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.deleteMessage = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const msg = await Message.findById(messageId);
    if (!msg || String(msg.chat) !== String(chatId)) return res.status(404).json({ message: 'Message not found' });
    if (String(msg.sender) !== String(req.user._id) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Not allowed' });
    }

    const updatedMsg = await Message.findByIdAndUpdate(
      messageId,
      {
        deletedAt: new Date(),
        content: '[deleted]',
        media: null,
        audio: null,
        isSystem: true,
      },
      { new: true }
    );

    const chat = await Chat.findById(chatId).select('participants lastMessage');
    await emitToChat(req, chat, 'message:deleted', { chatId, messageId });
    if (chat && String(chat.lastMessage) === String(messageId)) {
      await emitToChat(req, chat, 'chat:updated', { _id: chatId, lastMessage: updatedMsg });
    }

    res.json({ success: true, message: 'Message deleted' });
  } catch (err) {
    console.error('deleteMessage error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId).select('participants unread');
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id)) return res.status(403).json({ message: 'Not allowed' });

    if (!chat.unread || typeof chat.unread !== 'object') {
      await Chat.updateOne({ _id: chatId }, { $set: { unread: {} } });
    }
    await Chat.updateOne(
      { _id: chatId },
      { $set: { [`unread.${String(req.user._id)}`]: 0 } }
    );

    await Message.updateMany(
      { chat: chatId, readBy: { $ne: req.user._id } },
      { $addToSet: { readBy: req.user._id } }
    );

    await emitToChat(req, chat, 'messages:read', {
      chatId,
      userId: String(req.user._id),
    });

    res.json({ success: true });
  } catch (err) {
    console.error('markAsRead error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.togglePin = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const chat = await Chat.findById(chatId).populate(chatPopulate);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id)) return res.status(403).json({ message: 'Not allowed' });

    const validMsg = await Message.exists({ _id: messageId, chat: chatId, deletedAt: null });
    if (!validMsg) {
      return res.status(404).json({ message: 'Pin target message not found in this chat' });
    }

    const exists = chat.pinnedMessages.map((m) => toIdString(m)).includes(String(messageId));
    if (exists) {
      chat.pinnedMessages = chat.pinnedMessages.filter((id) => toIdString(id) !== String(messageId));
      await Message.findByIdAndUpdate(messageId, { isPinned: false });
    } else {
      chat.pinnedMessages.push(messageId);
      await Message.findByIdAndUpdate(messageId, { isPinned: true });
    }

    await chat.save();
    const updated = await Chat.findById(chatId).populate(chatPopulate);

    await emitToChat(req, updated, 'chat:pinned', {
      chatId,
      messageId,
      isPinned: !exists,
      pinnedMessages: updated.pinnedMessages,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('togglePin error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateGroupDetails = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id) || !chat.isGroup) return res.status(403).json({ message: 'Not allowed' });

    if (!chat.admins.map(String).includes(String(req.user._id)) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Admins only' });
    }

    const nextName = String(req.body.name || req.body.chatName || '').trim();
    if (nextName) {
      chat.name = nextName;
      chat.chatName = nextName;
    }

    await chat.save();
    const updated = await Chat.findById(chatId).populate(chatPopulate);
    await emitToChat(req, updated, 'chat:updated', updated);
    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('updateGroupDetails error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.updateGroupSettings = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id) || !chat.isGroup) return res.status(403).json({ message: 'Not allowed' });

    if (!chat.admins.map(String).includes(String(req.user._id)) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Admins only' });
    }

    if (req.body.slowModeSeconds !== undefined) {
      const secs = Math.max(0, Math.min(300, Number(req.body.slowModeSeconds) || 0));
      chat.slowModeSeconds = secs;
    }
    const adminOnlyFlag =
      typeof req.body.adminsOnly === 'boolean'
        ? req.body.adminsOnly
        : req.body.announcementsOnly;
    if (typeof adminOnlyFlag === 'boolean') {
      chat.announcementsOnly = adminOnlyFlag;
      chat.adminsOnly = adminOnlyFlag;
    }

    await chat.save();
    const updated = await Chat.findById(chatId).populate(chatPopulate);
    await emitToChat(req, updated, 'chat:updated', updated);
    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('updateGroupSettings error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.reactToMessage = async (req, res) => {
  try {
    const { chatId, messageId } = req.params;
    const emoji = String(req.body.emoji || '❤️').slice(0, 8);
    const chat = await findChatOrFail(chatId, req.user._id, res);
    if (!chat) return;

    const msg = await Message.findOne({ _id: messageId, chat: chatId, deletedAt: null });
    if (!msg) return res.status(404).json({ message: 'Message not found' });

    msg.reactions = msg.reactions || [];
    const uid = String(req.user._id);
    const existingIdx = msg.reactions.findIndex((r) => String(r.by) === uid);
    if (existingIdx > -1) {
      if (msg.reactions[existingIdx].emoji === emoji) {
        msg.reactions.splice(existingIdx, 1);
      } else {
        msg.reactions[existingIdx].emoji = emoji;
      }
    } else {
      msg.reactions.push({ by: req.user._id, emoji });
    }
    await msg.save();

    await emitToChat(req, chat, 'message:reacted', {
      chatId,
      messageId,
      reactions: msg.reactions,
    });
    res.json({ success: true, reactions: msg.reactions });
  } catch (err) {
    console.error('reactToMessage error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.manageMembers = async (req, res) => {
  try {
    const { chatId } = req.params;
    const { userId, action } = req.body;
    const chat = await Chat.findById(chatId);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!chat.isGroup) return res.status(400).json({ message: 'Not a group chat' });

    if (!chat.admins.map(String).includes(String(req.user._id)) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Admins only' });
    }

    if (!isValidId(userId)) return res.status(400).json({ message: 'Invalid user id' });

    const creatorId = chat.admins?.[0] ? toIdString(chat.admins[0]) : null;
    if ((action === 'remove' || action === 'demote') && creatorId && String(userId) === creatorId && String(req.user._id) !== creatorId) {
      return res.status(403).json({ message: 'Cannot remove or demote the group creator' });
    }

    if (action === 'add') {
      const [meDoc, targetDoc] = await Promise.all([
        User.findById(req.user._id).select('blockedUsers').lean(),
        User.findById(userId).select('blockedUsers isDeleted role').lean(),
      ]);
      if (!targetDoc || targetDoc.isDeleted || targetDoc.role === 'banned') {
        return res.status(404).json({ message: 'Target user unavailable' });
      }
      if (
        (meDoc?.blockedUsers || []).map(String).includes(String(userId)) ||
        (targetDoc.blockedUsers || []).map(String).includes(String(req.user._id))
      ) {
        return res.status(403).json({ message: 'Cannot add blocked user to group' });
      }
      if (!chat.participants.map(toIdString).includes(String(userId))) chat.participants.push(userId);
    } else if (action === 'remove') {
      chat.participants = chat.participants.filter((id) => toIdString(id) !== String(userId));
      chat.admins = chat.admins.filter((id) => toIdString(id) !== String(userId));
    } else if (action === 'promote') {
      if (!chat.participants.map(toIdString).includes(String(userId))) {
        return res.status(400).json({ message: 'User must be a group participant before promoting' });
      }
      if (!chat.admins.map(toIdString).includes(String(userId))) chat.admins.push(userId);
    } else if (action === 'demote') {
      chat.admins = chat.admins.filter((id) => toIdString(id) !== String(userId));
    } else {
      return res.status(400).json({ message: 'Invalid action' });
    }

    if (chat.admins.length === 0 && chat.participants.length > 0) {
      chat.admins.push(chat.participants[0]);
    }

    await chat.save();
    const updated = await Chat.findById(chatId).populate(chatPopulate);
    await emitToChat(req, updated, 'chat:updated', updated);
    if (action === 'remove') {
      const io = req.app.get('io') || global.io;
      if (io) io.to(String(userId)).emit('chat:removed', { chatId });
    }
    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('manageMembers error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.leaveGroup = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!chat.isGroup) return res.status(400).json({ message: 'Not a group chat' });

    chat.participants = chat.participants.filter((id) => toIdString(id) !== String(req.user._id));
    chat.admins = chat.admins.filter((id) => toIdString(id) !== String(req.user._id));

    const io = req.app.get('io') || global.io;
    if (io) io.to(String(req.user._id)).emit('chat:removed', { chatId });

    if (chat.participants.length === 0) {
      await Chat.findByIdAndDelete(chatId);
      return res.json({ success: true, deleted: true });
    }

    if (chat.admins.length === 0 && chat.participants.length > 0) {
      chat.admins.push(chat.participants[0]);
    }

    await chat.save();
    const updated = await Chat.findById(chatId).populate(chatPopulate);
    await emitToChat(req, updated, 'chat:updated', updated);
    res.json({ success: true, data: updated });
  } catch (err) {
    console.error('leaveGroup error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.searchMessages = async (req, res) => {
  try {
    const { chatId } = req.params;
    const q = String(req.query.q || '').trim();
    if (!q) return res.json([]);

    const chat = await Chat.findById(chatId).select('participants');
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Not allowed' });
    }

    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const now = new Date();
    const results = await Message.find({
      chat: chatId,
      content: regex,
      deletedAt: null,
      isEncrypted: { $ne: true },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate(messagePopulate);

    res.json(results);
  } catch (err) {
    console.error('searchMessages error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.votePoll = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { optionIndex } = req.body;
    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ message: 'Message not found' });
    if (message.type !== 'poll') return res.status(400).json({ message: 'Not a poll' });

    const chat = await Chat.findById(message.chat).select('participants');
    if (!chat || !ensureParticipant(chat, req.user._id)) {
      return res.status(403).json({ message: 'Forbidden: You are not a member of this chat' });
    }

    if (message.pollExpiresAt && new Date(message.pollExpiresAt) < new Date()) {
      return res.status(400).json({ message: 'This poll has closed' });
    }

    const idx = Number(optionIndex);
    const targetBefore = message.pollOptions?.[idx];
    if (!Number.isInteger(idx) || !targetBefore) {
      return res.status(400).json({ message: 'Invalid option' });
    }
    const alreadyVoted = (targetBefore.votes || []).some((id) => String(id) === String(req.user._id));

    message.pollOptions = (message.pollOptions || []).map((opt) => ({
      ...opt.toObject?.() || opt,
      votes: (opt.votes || []).filter((id) => String(id) !== String(req.user._id)),
    }));

    const target = message.pollOptions[idx];
    if (!alreadyVoted) {
      target.votes = [...(target.votes || []), req.user._id];
    }

    message.markModified('pollOptions');
    await message.save();

    const populated = await Message.findById(messageId).populate(messagePopulate);
    await emitToChat(req, chat, 'message:updated', {
      chatId: String(message.chat),
      messageId: message._id,
      pollOptions: populated.pollOptions,
    });

    res.json({ success: true, pollOptions: populated.pollOptions });
  } catch (err) {
    console.error('votePoll error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.deleteChat = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id) && String(req.user.role) !== 'admin') {
      return res.status(403).json({ message: 'Not allowed' });
    }

    await emitToChat(req, chat, 'chat:deleted', { chatId });

    try {
      const { deleteFile } = require('../utils/cloudinary');
      const mediaMsgs = await Message.find({
        chat: chatId,
        $or: [{ media: { $ne: null } }, { audio: { $ne: null } }],
      })
        .select('media audio')
        .limit(200)
        .lean();
      const urls = mediaMsgs.flatMap((m) => [m.media, m.audio].filter((u) => u && String(u).includes('cloudinary')));
      for (let i = 0; i < urls.length; i += 10) {
        await Promise.allSettled(urls.slice(i, i + 10).map((u) => deleteFile(u)));
      }
    } catch (_) {}

    await Message.deleteMany({ chat: chatId });
    await Chat.findByIdAndDelete(chatId);
    res.json({ success: true, message: 'Chat deleted' });
  } catch (err) {
    console.error('deleteChat error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.toggleEphemeral = async (req, res) => {
  try {
    const { chatId } = req.params;
    const { ephemeralDuration, isSecret } = req.body;
    const chat = await Chat.findById(chatId);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id)) {
      return res.status(403).json({ message: 'Not allowed' });
    }

    const auditParts = [];
    if (typeof ephemeralDuration === 'number' && Number.isFinite(ephemeralDuration)) {
      chat.ephemeralDuration = Math.min(Math.max(0, Math.floor(ephemeralDuration)), 604800);
      auditParts.push(
        chat.ephemeralDuration > 0
          ? `Disappearing messages set to ${chat.ephemeralDuration}s`
          : 'Disappearing messages turned off'
      );
    }
    if (typeof isSecret === 'boolean') {
      chat.isSecret = isSecret;
      auditParts.push(isSecret ? 'Secret encryption enabled' : 'Secret encryption disabled');
    }
    await chat.save();

    if (auditParts.length > 0) {
      const sysMsg = await Message.create({
        chat: chatId,
        sender: req.user._id,
        type: 'system',
        isSystem: true,
        content: `${req.user.name || 'Member'}: ${auditParts.join(' • ')}`,
      });
      await emitToChat(req, chat, 'receiveMessage', { chatId, message: sysMsg });
    }

    await emitToChat(req, chat, 'chatSettingsUpdated', {
      chatId,
      ephemeralDuration: chat.ephemeralDuration,
      isSecret: chat.isSecret,
    });

    res.json({
      success: true,
      chatId,
      ephemeralDuration: chat.ephemeralDuration,
      isSecret: chat.isSecret,
    });
  } catch (err) {
    console.error('toggleEphemeral error:', err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.toggleArchive = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId);
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id)) {
      return res.status(403).json({ message: 'Not allowed' });
    }
    const uid = String(req.user._id);
    const alreadyArchived = (chat.archivedBy || []).some((id) => String(id) === uid);
    await Chat.updateOne(
      { _id: chatId },
      alreadyArchived ? { $pull: { archivedBy: req.user._id } } : { $addToSet: { archivedBy: req.user._id } }
    );
    return res.json({ success: true, archived: !alreadyArchived, chatId });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to toggle archive' });
  }
};

exports.markDelivered = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId).select('participants').lean();
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id)) {
      return res.status(403).json({ message: 'Not allowed' });
    }
    const result = await Message.updateMany(
      {
        chat: chatId,
        sender: { $ne: req.user._id },
        deliveredTo: { $ne: req.user._id },
        deletedAt: null,
      },
      { $addToSet: { deliveredTo: req.user._id } }
    );
    return res.json({ success: true, updatedCount: result.modifiedCount || 0 });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to mark delivered' });
  }
};

exports.getSharedMedia = async (req, res) => {
  try {
    const { chatId } = req.params;
    const chat = await Chat.findById(chatId).select('participants').lean();
    if (!chat) return res.status(404).json({ message: 'Chat not found' });
    if (!ensureParticipant(chat, req.user._id)) {
      return res.status(403).json({ message: 'Not allowed' });
    }
    const now = new Date();
    const mediaMessages = await Message.find({
      chat: chatId,
      deletedAt: null,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      $and: [
        {
          $or: [
            { media: { $exists: true, $ne: null, $ne: '' } },
            { audio: { $exists: true, $ne: null, $ne: '' } },
          ],
        },
      ],
    })
      .select('sender type media audio content createdAt')
      .populate('sender', 'name username avatar')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json({ success: true, data: mediaMessages });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load shared media' });
  }
};

// aliases
exports.accessChat = exports.createChat;
exports.fetchChats = exports.getChats;
exports.allMessages = async (req, res) => {
  req.query.before = req.query.before || req.query.cursor;
  return exports.getMessages(req, res);
};
exports.renameGroup = exports.updateGroupDetails;
exports.addToGroup = async (req, res) => {
  req.body.action = 'add';
  return exports.manageMembers(req, res);
};
exports.removeFromGroup = async (req, res) => {
  req.body.action = 'remove';
  return exports.manageMembers(req, res);
};