// backend/controllers/extraController.js
const User = require('../models/User');
const Chat = require('../models/Chat');
const Post = require('../models/Post');
const Message = require('../models/Message');
const cloud = require('../utils/cloudinary');
const Saved = require('../models/Saved');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

exports.aiAvatar = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Avatar image file is required' });
    }
    const { verifyImageMagicBytes } = require('../utils/multer');
    if (typeof verifyImageMagicBytes === 'function' && !verifyImageMagicBytes(req.file.path)) {
      if (fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (_) {}
      }
      return res.status(400).json({ success: false, message: 'Invalid image file signature' });
    }
    const oldAvatar = req.user.avatar;
    const up = await cloud.uploads(req.file.path, 'avatars', {
      transformation: [{ width: 512, height: 512, crop: 'fill', gravity: 'face', effect: 'improve' }],
    });
    req.user.avatar = up.secure_url;
    await req.user.save();
    if (oldAvatar && String(oldAvatar).includes('cloudinary')) {
      cloud.deleteFile(oldAvatar).catch(() => {});
    }
    return res.json({ url: up.secure_url });
  } catch (err) {
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch (_) {}
    }
    return res.status(503).json({ success: false, message: 'Media Storage Unavailable' });
  }
};

exports.voice = async (req, res) => {
  try {
    const { chatId } = req.params;

    const chat = await Chat.findById(chatId);
    if (!chat) {
      return res.status(404).json({ message: "Chat not found" });
    }

    // Verify membership authorization
    const isParticipant = (chat.participants || []).some(p => String(p) === String(req.user._id));
    if (!isParticipant && req.user.role !== 'admin') {
      return res.status(403).json({ message: "Forbidden: You are not a participant in this conversation." });
    }

    let audioUrl = req.body?.url;
    if (!audioUrl && req.file) {
      try {
        const up = await cloud.uploads(req.file.path, 'voice');
        audioUrl = up.secure_url || up.url;
      } catch (uploadErr) {
        if (process.env.NODE_ENV === 'production') {
          if (req.file.path && fs.existsSync(req.file.path)) {
            try { fs.unlinkSync(req.file.path); } catch (_) {}
          }
          return res.status(503).json({ success: false, message: 'Media Storage Unavailable' });
        }
        audioUrl = `/uploads/${req.file.filename}`;
      } finally {
        if (audioUrl && !audioUrl.startsWith('/uploads/') && req.file.path && fs.existsSync(req.file.path)) {
          try { fs.unlinkSync(req.file.path); } catch (_) {}
        }
      }
    }

    if (!audioUrl) {
      return res.status(400).json({ message: "Audio file or URL is required" });
    }

    const isSecret = req.body?.isEncrypted === 'true' || req.body?.isEncrypted === true || Boolean(chat.isSecret);
    const ephemeralDuration = Number(req.body?.ephemeralDuration || chat.ephemeralDuration || 0);
    const expiresAt = ephemeralDuration > 0 ? new Date(Date.now() + ephemeralDuration * 1000) : null;

    // 1. Create a proper Message document
    const newMessage = await Message.create({
      chat: chatId,
      sender: req.user._id,
      audio: audioUrl,
      type: 'voice',
      content: '🎤 Voice Message',
      isEncrypted: isSecret,
      isEphemeral: ephemeralDuration > 0,
      ephemeralDuration,
      expiresAt,
    });

    await newMessage.populate('sender', 'name username avatar');

    // 2. Update Chat's lastMessage & increment unread counters
    const updateOps = {
      $set: { lastMessage: newMessage._id, updatedAt: new Date() },
      $inc: {},
    };
    (chat.participants || []).forEach((pid) => {
      if (String(pid) !== String(req.user._id)) {
        updateOps.$inc[`unread.${String(pid)}`] = 1;
      }
    });
    await Chat.findByIdAndUpdate(chatId, updateOps);

    // 3. Emit standardized { chatId, message } payload to participant rooms and chat room
    const io = req.app.get('io') || global.io;
    if (io) {
      const payload = { chatId: String(chatId), message: newMessage };
      (chat.participants || []).forEach((pid) => {
        io.to(String(pid)).emit('receiveMessage', payload);
      });
      io.to(String(chatId)).emit('receiveMessage', payload);
    }

    res.status(201).json({ 
      success: true, 
      message: "Voice message sent",
      data: newMessage 
    });

  } catch (error) {
    console.error("Voice message error:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
exports.insights = async (req, res) => {
  try {
    const Post = require('../models/Post');
    const userId = req.user?._id;
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
    sevenDaysAgo.setUTCHours(0, 0, 0, 0);

    const matchQuery = { createdAt: { $gte: sevenDaysAgo } };
    if (userId) matchQuery.user = userId;

    const dailyStats = await Post.aggregate([
      { $match: matchQuery },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
          views: { $sum: { $ifNull: ["$views", 0] } }
        }
      }
    ]);

    const statsMap = new Map(dailyStats.map(s => [s._id, s.views]));
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dates = [];
    const views = [];

    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() - i);
      const dateKey = d.toISOString().split('T')[0];
      dates.push(dayNames[d.getUTCDay()]);
      views.push(statsMap.get(dateKey) || 0);
    }

    res.json({ dates, views });
  } catch (err) {
    res.json({
      dates: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      views: [0, 0, 0, 0, 0, 0, 0]
    });
  }
};

// Toggle save/bookmark
exports.toggleSave = async (req, res) => {
  try {
    const userId = req.user._id;
    const postId = req.params.postId;
    if (!mongoose.Types.ObjectId.isValid(postId)) return res.status(400).json({ message: 'Invalid post id' });
    
    let record = await Saved.findOne({ user: userId });
    if (!record) {
      record = new Saved({ user: userId, posts: [] });
    }

    const already = record.posts.map(String).includes(String(postId));
    if (already) {
      record.posts = record.posts.filter(p => String(p) !== String(postId));
    } else {
      record.posts.push(postId);
    }
    await record.save();
    return res.json({ saved: !already, count: record.posts.length });
  } catch (err) {
    console.error('toggleSave err', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

// Get saved posts for a user (owner or admin only) with Pagination
exports.getSavedByUser = async (req, res) => {
  try {
    const userId = req.params.id;
    const page = Math.max(0, parseInt(req.query.page || 0, 10) || 0);
    const limit = Math.min(Math.max(1, parseInt(req.query.limit || 12, 10) || 12), 50);

    if (!mongoose.Types.ObjectId.isValid(userId)) return res.status(400).json({ message: 'Invalid user id' });
    if (String(req.user._id) !== String(userId) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Saved bookmarks are private' });
    }

    const record = await Saved.findOne({ user: userId })
      .populate({
        path: 'posts',
        match: req.query.cursor ? { createdAt: { $lt: new Date(req.query.cursor) } } : {},
        options: { sort: { createdAt: -1 } },
        populate: { path: 'user', select: 'name avatar' }
      });

    const { redactPaywalledPost } = require('./postsController');
    const allValid = (record?.posts || [])
      .filter((post) => post !== null && !post.isArchived && !post.isFlagged)
      .map((post) => redactPaywalledPost(post, req.user._id));
    const start = req.query.cursor ? 0 : page * limit;
    const paginated = allValid.slice(start, start + limit);

    return res.json(paginated);
  } catch (err) {
    console.error('getSavedByUser err', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

// Simple reels placeholder
exports.getReels = async (req, res) => {
  try {
    const reels = await Post.find({ videos: { $exists: true, $ne: [] } }).sort({ createdAt: -1 }).limit(50).populate('user', 'name avatar');
    return res.json(reels);
  } catch (err) {
    return res.status(500).json({ message: 'Server error' });
  }
};

// Route /extra/shop/items directly to live ShopItem/Product catalog
exports.getShopItems = async (req, res) => {
  const shopController = require('./shopController');
  return shopController.list(req, res);
};

exports.uploadFile = async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'No file uploaded' });
    try {
      if (process.env.CLOUDINARY_CLOUD_NAME) {
        const up = await cloud.uploads(req.file.path, 'general');
        try { fs.unlinkSync(req.file.path); } catch (_) {}
        return res.json({ url: up.secure_url });
      }
    } catch (cloudErr) {
      console.warn('Cloudinary upload fallback to disk:', cloudErr.message);
    }
    if (process.env.NODE_ENV === 'production') {
      try { if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path); } catch (_) {}
      return res.status(503).json({ success: false, message: 'Media Storage Unavailable' });
    }
    const localUrl = `/uploads/${path.basename(req.file.path)}`;
    res.json({ url: localUrl });
  } catch (e) {
    console.error('Upload failed:', e);
    res.status(500).json({ message: 'Upload failed' });
  }
};