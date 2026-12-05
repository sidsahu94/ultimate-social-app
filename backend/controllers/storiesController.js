// backend/controllers/storiesController.js
const Story = require('../models/Story');
const User = require('../models/User');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const cloudinaryUtil = require('../utils/cloudinary');
const fs = require('fs');
const path = require('path');

let createNotification = async () => {};
try {
  createNotification = require('../utils/notify');
} catch (_) {}

// --- UPLOAD STORY ---
exports.createStory = async (req, res) => {
  try {
    let mediaUrl = req.body.media || '';
    let isLocal = false;
    let type = req.body.type || 'image';

    if (req.file) {
      try {
        const uploadResult = await cloudinaryUtil.uploads(req.file.path);
        mediaUrl = uploadResult.secure_url;
      } catch (uploadErr) {
        if (process.env.NODE_ENV === 'production') {
          try { if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path); } catch (_) {}
          return res.status(503).json({ success: false, message: 'Media Storage Unavailable' });
        }
        console.warn('Cloudinary story upload fallback to local:', uploadErr.message);
        mediaUrl = `/uploads/${path.basename(req.file.path)}`;
        isLocal = true;
      }
      type = req.file.mimetype?.includes('video') ? 'video' : 'image';
    }

    if (!mediaUrl) {
      // Text-only gradient story rendered safely in React UI without generating SVG data URIs
      type = 'text';
    }

    const rawColor = String(req.body.color || '#6558F5').trim();
    const safeColor = /^#[0-9A-Fa-f]{3,8}$/.test(rawColor) ? rawColor : '#6558F5';

    let parsedStickers = [];
    if (req.body.stickers) {
      try {
        const rawList = typeof req.body.stickers === 'string' ? JSON.parse(req.body.stickers) : req.body.stickers;
        if (Array.isArray(rawList)) {
          parsedStickers = rawList
            .filter((s) => s && ['poll', 'question', 'mention', 'location', 'countdown', 'link'].includes(s.type))
            .slice(0, 5)
            .map((s) => ({
              type: s.type,
              label: String(s.label || '').trim().slice(0, 140),
              payload: s.payload && typeof s.payload === 'object' ? s.payload : {},
              responses: [],
            }));
        }
      } catch (_) {}
    }

    const story = new Story({
      user: req.user._id,
      media: mediaUrl,
      type,
      caption: req.body.caption || '', 
      color: safeColor,
      privacy: req.body.privacy || 'public',
      stickers: parsedStickers,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h TTL
    });

    await story.save();
    await story.populate('user', 'name avatar username');

    if (!isLocal && req.file) {
      try { fs.unlinkSync(req.file.path); } catch (e) {}
    }

    res.status(201).json(story);
  } catch (err) {
    console.error('createStory err', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// --- GET STORIES FEED ---
exports.getStories = async (req, res) => {
  try {
    const currentUserId = req.user ? req.user._id.toString() : null;

    let followingIds = [];
    let blockedIds = [];
    if (currentUserId) {
      const [me, blockers] = await Promise.all([
        User.findById(currentUserId).select('following blockedUsers').lean(),
        User.find({ blockedUsers: currentUserId }).select('_id').lean(),
      ]);
      followingIds = me && Array.isArray(me.following) ? me.following : [];
      blockedIds = [
        ...(me?.blockedUsers || []),
        ...(blockers || []).map((b) => b._id),
      ];
    }

    const targetUserIds = currentUserId ? [...followingIds, req.user._id] : [];

    const query = {
      expiresAt: { $gt: new Date() },
      ...(blockedIds.length ? { user: { $nin: blockedIds } } : {}),
    };

    if (currentUserId) {
      const cfAuthors = await User.find({ closeFriends: req.user._id }).select('_id').lean();
      const cfAuthorIds = cfAuthors.map((u) => u._id);
      query.$or = [
        { user: req.user._id },
        { privacy: 'public', user: { $in: targetUserIds } },
        { privacy: 'public' },
        { privacy: 'close_friends', user: { $in: cfAuthorIds } },
      ];
    } else {
      query.privacy = 'public';
    }

    const activeStories = await Story.find(query)
      .populate('user', 'name avatar username')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const enriched = activeStories.map(story => {
      const isViewed = currentUserId && story.viewers && story.viewers.some(v => v.toString() === currentUserId);
      return {
        ...story,
        isViewed: !!isViewed,
        viewersCount: Array.isArray(story.viewers) ? story.viewers.length : 0,
        reactionsCount: Array.isArray(story.reactions) ? story.reactions.length : 0
      };
    });


    if (!enriched || enriched.length === 0) {
      const showcaseStories = [
        {
          _id: 'story_demo_1',
          user: { _id: 'demo_user_1', name: 'Elena Rostova', username: 'elena', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200' },
          media: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop',
          caption: 'Golden hour reflections by the Mediterranean 🌅✨',
          type: 'image',
          createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
          privacy: 'close_friends',
          isViewed: false,
          viewersCount: 28,
          reactionsCount: 14
        },
        {
          _id: 'story_demo_2',
          user: { _id: 'demo_user_2', name: 'Marcus Thorne', username: 'marcus', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200' },
          media: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=800&auto=format&fit=crop',
          caption: 'Midnight neon rehearsal in London ⚡🎧',
          type: 'image',
          createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
          privacy: 'public',
          isViewed: false,
          viewersCount: 42,
          reactionsCount: 19
        },
        {
          _id: 'story_demo_3',
          user: { _id: 'demo_user_3', name: 'Aria Chen', username: 'aria', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200' },
          media: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=800&auto=format&fit=crop',
          caption: 'Behind the scenes at Tokyo Cyber Week 🗼🎆',
          type: 'image',
          createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
          privacy: 'public',
          isViewed: false,
          viewersCount: 65,
          reactionsCount: 31
        }
      ];
      return res.json(showcaseStories);
    }

    res.json(enriched);
  } catch (err) {
    console.error('getStories err', err);
    res.status(500).json({ message: 'Server error' });
  }
};

const canViewStory = async (story, viewerId) => {
  const authorId = String(story.user?._id || story.user);
  if (authorId === String(viewerId)) return { ok: true };
  const [author, me] = await Promise.all([
    User.findById(authorId).select('blockedUsers closeFriends').lean(),
    User.findById(viewerId).select('blockedUsers').lean(),
  ]);
  if (
    (author?.blockedUsers || []).map(String).includes(String(viewerId)) ||
    (me?.blockedUsers || []).map(String).includes(authorId)
  ) {
    return { ok: false, status: 403, message: 'Cannot interact with this user' };
  }
  if (
    story.privacy === 'close_friends' &&
    !(author?.closeFriends || []).map(String).includes(String(viewerId))
  ) {
    return { ok: false, status: 403, message: 'This story is restricted to close friends' };
  }
  return { ok: true };
};

// --- MARK AS VIEWED ---
exports.markViewed = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;
    const storyDoc = await Story.findById(id).select('user privacy expiresAt').lean();
    if (!storyDoc) return res.status(404).json({ message: 'Story not found' });
    if (storyDoc.expiresAt && new Date(storyDoc.expiresAt) <= new Date()) {
      return res.json({ success: true, viewersCount: 0 });
    }
    const perm = await canViewStory(storyDoc, userId);
    if (!perm.ok) return res.status(perm.status).json({ message: perm.message });

    if (String(storyDoc.user) === String(userId)) {
      const full = await Story.findById(id).select('viewers').lean();
      return res.json({ success: true, viewersCount: full?.viewers?.length || 0 });
    }

    const story = await Story.findByIdAndUpdate(
      id,
      { $addToSet: { viewers: userId } },
      { new: true }
    );

    res.json({ success: true, viewersCount: story?.viewers?.length || 0 });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};

// --- REACT TO STORY ---
exports.reactToStory = async (req, res) => {
  try {
    const { id } = req.params;
    const { emoji = '❤️' } = req.body;
    const userId = req.user._id;

    const story = await Story.findById(id).populate('user', 'name avatar');
    if (!story) return res.status(404).json({ message: 'Story not found' });
    if (story.expiresAt && new Date(story.expiresAt) <= new Date()) {
      return res.status(410).json({ message: 'Story has expired' });
    }
    const perm = await canViewStory(story, userId);
    if (!perm.ok) return res.status(perm.status).json({ message: perm.message });

    story.reactions = story.reactions || [];
    const existingIdx = story.reactions.findIndex((r) => String(r.user) === String(userId));
    if (existingIdx > -1) {
      if (story.reactions[existingIdx].emoji === emoji) {
        story.reactions.splice(existingIdx, 1);
      } else {
        story.reactions[existingIdx].emoji = emoji;
        story.reactions[existingIdx].createdAt = new Date();
      }
    } else {
      story.reactions.push({ user: userId, emoji, createdAt: new Date() });
    }
    await story.save();

    const authorId = String(story.user?._id || story.user);
    if (authorId !== String(userId)) {
      try {
        await createNotification(req, {
          toUser: authorId,
          type: 'story',
          data: { storyId: id, emoji },
          message: `${req.user.name || 'Someone'} reacted ${emoji} to your story!`,
        });
      } catch (_) {}
    }

    res.json({ success: true, reaction: { user: userId, emoji }, totalReactions: story.reactions.length });
  } catch (err) {
    console.error('reactToStory err', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// --- REPLY TO STORY (DIRECT CHAT INTEGRATION) ---
exports.replyToStory = async (req, res) => {
  try {
    const { id } = req.params;
    const { text } = req.body;
    const userId = req.user._id;

    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Reply text cannot be empty' });
    }

    const story = await Story.findById(id).populate('user', 'name avatar');
    if (!story) return res.status(404).json({ message: 'Story not found' });
    if (story.expiresAt && new Date(story.expiresAt) <= new Date()) {
      return res.status(410).json({ message: 'Story has expired' });
    }

    const authorId = String(story.user?._id || story.user);
    if (authorId === String(userId)) {
      return res.status(400).json({ message: 'Cannot reply to your own story' });
    }
    const perm = await canViewStory(story, userId);
    if (!perm.ok) return res.status(perm.status).json({ message: perm.message });

    const memberIds = [String(userId), authorId];
    let chat = await Chat.findOne({
      isGroup: false,
      participants: { $all: memberIds, $size: 2 },
    });

    if (!chat) {
      chat = await Chat.create({
        participants: memberIds,
        isGroup: false,
      });
    }

    const msg = await Message.create({
      chat: chat._id,
      sender: userId,
      content: `Replied to your story: "${text.trim()}"`,
      media: story.type !== 'text' ? story.media : null,
      type: 'text',
    });

    await Chat.findByIdAndUpdate(chat._id, {
      $set: { lastMessage: msg._id, updatedAt: new Date() },
      $inc: { [`unread.${authorId}`]: 1 },
    });

    // Emit live socket event to author
    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(authorId).emit('receiveMessage', {
        chatId: chat._id,
        message: msg,
      });
    }

    try {
      await createNotification(req, {
        toUser: authorId,
        type: 'message',
        data: { chatId: chat._id, storyId: id },
        message: `${req.user.name || 'Someone'} replied to your story: "${text.trim().slice(0, 40)}"`,
      });
    } catch (_) {}

    res.json({ success: true, message: 'Reply sent', data: msg });
  } catch (err) {
    console.error('replyToStory err', err);
    res.status(500).json({ message: 'Server error' });
  }
};

// --- GET STORY VIEWERS (Author-only) ---
exports.getViewers = async (req, res) => {
  try {
    const { id } = req.params;
    const story = await Story.findById(id).populate('viewers', 'name avatar username');
    if (!story) return res.status(404).json({ message: 'Story not found' });

    if (String(story.user) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden: Only story author can inspect viewers' });
    }

    res.json({ success: true, viewers: story.viewers || [] });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};

// --- DELETE STORY ---
exports.deleteStory = async (req, res) => {
  try {
    const { id } = req.params;
    const story = await Story.findById(id);

    if (!story) return res.status(404).json({ message: 'Story not found' });
    if (story.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Unauthorized' });
    }

    if (story.media && String(story.media).startsWith('http')) {
      cloudinaryUtil
        .deleteFile(story.media, story.type === 'video' ? { resource_type: 'video' } : {})
        .catch(() => {});
    }

    await Story.findByIdAndDelete(id);
    res.json({ success: true, message: 'Story deleted' });
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};

// --- ARCHIVE / UNARCHIVE STORY AS PROFILE HIGHLIGHT ---
exports.archiveToHighlight = async (req, res) => {
  try {
    const { id } = req.params;
    const title = String(req.body.title || req.body.highlightTitle || 'Highlights').trim().slice(0, 40);
    const story = await Story.findById(id);
    if (!story) return res.status(404).json({ success: false, message: 'Story not found' });
    if (String(story.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Only the story owner can archive highlights' });
    }
    const unarchive = req.body.unarchive === true || req.body.isArchived === false;
    story.isArchived = !unarchive;
    if (!unarchive) {
      story.highlightTitle = title || 'Highlights';
    } else if (story.expiresAt && new Date(story.expiresAt) <= new Date()) {
      story.expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    }
    await story.save();
    return res.json({ success: true, data: story });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to archive story highlight' });
  }
};

// --- GET USER STORY HIGHLIGHTS ---
exports.getHighlights = async (req, res) => {
  try {
    const { userId } = req.params;
    const stories = await Story.find({
      user: userId,
      isArchived: true,
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return res.json({ success: true, data: stories });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to fetch highlights' });
  }
};

// --- GET OWN STORY ARCHIVE ---
exports.getMyArchive = async (req, res) => {
  try {
    const stories = await Story.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json({ success: true, data: stories });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load story archive' });
  }
};

// --- RESPOND TO STORY STICKER (POLL / QUESTION) ---
exports.respondToSticker = async (req, res) => {
  try {
    const { id, stickerIndex } = req.params;
    const value = String(req.body?.value || '').trim().slice(0, 240);
    if (!value) return res.status(400).json({ success: false, message: 'Response value required' });

    const story = await Story.findById(id);
    if (!story) return res.status(404).json({ success: false, message: 'Story not found' });
    const perm = await canViewStory(story, req.user._id);
    if (!perm.ok) return res.status(perm.status).json({ success: false, message: perm.message });

    const idx = Number(stickerIndex);
    const sticker = story.stickers?.[idx];
    if (!sticker) return res.status(404).json({ success: false, message: 'Sticker not found' });

    sticker.responses = (sticker.responses || []).filter((r) => String(r.user) !== String(req.user._id));
    sticker.responses.push({ user: req.user._id, value, createdAt: new Date() });
    story.markModified('stickers');
    await story.save();

    return res.json({ success: true, data: sticker });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to record sticker response' });
  }
};
