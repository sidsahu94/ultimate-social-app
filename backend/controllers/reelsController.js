// backend/controllers/reelsController.js
const Reel = require('../models/Reel');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const fs = require('fs');
const path = require('path');
const cloudinaryUtil = require('../utils/cloudinary');
const { deleteFile } = require('../utils/cloudinary');

// ---------------- SAFE UPLOAD ----------------
const safeUpload = async (filePath) => {
  try {
    const r = await cloudinaryUtil.uploads(
      filePath,
      'social_reels',
      { resource_type: 'video' }
    );
    try { fs.unlinkSync(filePath); } catch {}
    return r.secure_url;
  } catch (e) {
    if (process.env.NODE_ENV === 'production') {
      try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
      const err = new Error('Media Storage Unavailable');
      err.statusCode = 503;
      throw err;
    }
    console.error('Reel upload error', e);
    return `/uploads/${path.basename(filePath)}`;
  }
};

// ---------------- UPLOAD REEL ----------------
exports.uploadReel = async (req, res) => {
  try {
    if (!req.files?.length && !req.file) {
      return res.status(400).json({ message: 'No video file provided' });
    }

    const file = req.files ? req.files[0] : req.file;
    const url = await safeUpload(file.path);

    const reel = new Reel({
      user: req.user._id,
      videoUrl: url,
      caption: req.body.caption || '',
      audioName: String(req.body.audioName || 'Original Audio').trim().slice(0, 120),
      originalReel: req.body.originalReel || null,
      posterUrl: String(req.body.posterUrl || '').trim(),
      duration: Number(req.body.duration) || 0,
      tags: Array.isArray(req.body.tags)
        ? req.body.tags.slice(0, 15).map((t) => String(t).toLowerCase().trim())
        : String(req.body.caption || '').match(/#[a-zA-Z0-9_]+/g)?.map((t) => t.slice(1).toLowerCase()).slice(0, 15) || [],
    });

    await reel.save();
    await reel.populate('user', 'name avatar');

    res.status(201).json(reel);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
};

// ---------------- FEED (With Cursor Pagination) ----------------
exports.feed = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 50);
    const query = {};
    if (req.query.cursor) {
      query.createdAt = { $lt: new Date(req.query.cursor) };
    }

    const reels = await Reel.find(query)
      .populate('user', 'name avatar')
      .sort({ createdAt: -1 })
      .limit(limit);

    const reelsWithMeta = reels.map((r) => ({
      ...r.toObject(),
      isLikedByMe: req.user
        ? r.likes.some((u) => u.toString() === req.user._id.toString())
        : false,
    }));

    
    if (!reelsWithMeta || reelsWithMeta.length === 0) {
      const demoReels = [
        {
          _id: 'demo1',
          videoUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,du_8,w_540,q_auto/dog.mp4',
          posterUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,w_540,q_auto/dog.jpg',
          caption: 'Golden hours & cinematic freedom ✨🐕 #SocialVerseMoments #CinematicNoir',
          user: { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80' },
          likes: ['user1', 'user2', 'user3'],
          comments: [1, 2]
        },
        {
          _id: 'demo2',
          videoUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,du_8,w_540,q_auto/sea_turtle.mp4',
          posterUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,w_540,q_auto/sea_turtle.jpg',
          caption: 'Azure currents & deep tranquility 🌊🐢 #OceanDrift #NatureArt',
          user: { name: 'Kai Sterling', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80' },
          likes: ['user1'],
          comments: []
        },
        {
          _id: 'demo3',
          videoUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,du_8,w_540,q_auto/elephants.mp4',
          posterUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,w_540,q_auto/elephants.jpg',
          caption: 'Serengeti sovereigns under dusk 🐘🌅 #Wildlife #MajesticEarth',
          user: { name: 'Aria Chen', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&auto=format&fit=crop&q=80' },
          likes: ['user1', 'user2'],
          comments: [1]
        },
        {
          _id: 'demo4',
          videoUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,du_8,w_540,q_auto/samples/cld-sample-video.mp4',
          posterUrl: 'https://res.cloudinary.com/demo/video/upload/so_0,w_540,q_auto/samples/cld-sample-video.jpg',
          caption: 'Precision cadence & fluid motion ⚡🏎️ #SpeedCraft #NoirVision',
          user: { name: 'Marcus Thorne', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop&q=80' },
          likes: ['user1', 'user2', 'user3', 'user4'],
          comments: [1, 2, 3]
        }
      ];
      return res.json(demoReels);
    }

    res.json(reelsWithMeta);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ---------------- LIKE / UNLIKE REEL ----------------
exports.likeReel = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    // Try atomic like first
    let updated = await Reel.findOneAndUpdate(
      { _id: id, likes: { $ne: userId } },
      { $addToSet: { likes: userId } },
      { new: true }
    ).select('likes');

    let isLiked = true;

    if (!updated) {
      // Either already liked (so unlike) or not found
      updated = await Reel.findOneAndUpdate(
        { _id: id, likes: userId },
        { $pull: { likes: userId } },
        { new: true }
      ).select('likes');
      isLiked = false;
    }

    if (!updated) {
      return res.status(404).json({ message: 'Reel not found' });
    }

    res.json({
      success: true,
      likesCount: (updated.likes || []).length,
      isLiked,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

// ---------------- INCREMENT VIEW ----------------
exports.viewReel = async (req, res) => {
  try {
    const { id } = req.params;
    const mongoose = require('mongoose');
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return res.json({ success: false });
    }
    const viewerKey = req.user?._id ? String(req.user._id) : String(req.ip || 'anon');
    try {
      const redisClient = require('../config/redis');
      const seenKey = `reelview:${id}:${viewerKey}`;
      if (await redisClient.get(seenKey)) {
        return res.json({ success: true, deduped: true });
      }
      await redisClient.setEx(seenKey, '1', 600);
    } catch (_) {}

    await Reel.findByIdAndUpdate(id, { $inc: { views: 1 } });
    res.json({ success: true });
  } catch (err) {
    res.status(200).json({ success: false }); 
  }
};

// ---------------- TIP REEL CREATOR ----------------
exports.tipReel = async (req, res) => {
  try {
    const { id } = req.params;
    const rawAmount = Number(req.body.amount || 10);
    const amount = Math.floor(rawAmount);
    if (!Number.isFinite(rawAmount) || amount < 1 || amount > 50000) {
      return res.status(400).json({ success: false, message: 'Tip amount must be between 1 and 50,000 coins' });
    }
    const userId = req.user._id;
    const bcrypt = require('bcryptjs');

    if (String(id).startsWith('demo')) {
      return res.status(400).json({ success: false, message: 'Cannot tip showcase demo reels.' });
    }

    const reel = await Reel.findById(id).populate('user', 'name avatar isDeleted role username');
    if (!reel) {
      return res.status(404).json({ success: false, message: 'Reel not found' });
    }
    if (reel.user && (reel.user.isDeleted || reel.user.role === 'banned')) {
      return res.status(404).json({ success: false, message: 'Creator account unavailable' });
    }

    const creatorId = reel?.user?._id || reel?.user;
    if (creatorId && String(creatorId) === String(userId)) {
      return res.status(400).json({ success: false, message: 'Cannot tip your own reel' });
    }

    let redisClient = null;
    try {
      redisClient = require('../config/redis');
      const fails = Number(await redisClient.get(`pin_fail:${userId}`)) || 0;
      if (fails >= 5) {
        return res.status(429).json({ success: false, message: 'Too many incorrect PIN attempts. Try again in 15 minutes.' });
      }
    } catch (_) {}

    const pin = req.body.pin;
    const sender = await User.findById(userId).select('+walletPin wallet name username');
    if (!sender) {
      return res.status(404).json({ success: false, message: 'Sender not found' });
    }
    const senderBalance = Number(sender?.wallet?.balance || 0);

    if (amount >= 5 || sender?.walletPin) {
      if (!pin) {
        return res.status(403).json({ success: false, message: 'Wallet PIN required for tips of 5 coins or more' });
      }
      const isPinValid = sender.walletPin ? await bcrypt.compare(String(pin), sender.walletPin) : false;
      if (!isPinValid) {
        try {
          if (redisClient) {
            const cur = Number(await redisClient.get(`pin_fail:${userId}`)) || 0;
            await redisClient.setEx(`pin_fail:${userId}`, String(cur + 1), 900);
          }
        } catch (_) {}
        return res.status(401).json({ success: false, message: 'Incorrect Wallet PIN' });
      }
      try { if (redisClient) await redisClient.del(`pin_fail:${userId}`); } catch (_) {}
    }

    if (senderBalance < amount) {
      return res.status(400).json({
        success: false,
        message: `Insufficient Treasury coins (${senderBalance} coins available). Claim your daily bonus in Wallet!`
      });
    }

    const { debitSpendCoins, refundSpendDebit, creditEarnedCoins } = require('../utils/walletHelper');

    // Atomic debit sender BEFORE writing Transaction ledger so failed debit never creates orphan records
    const { updated: updatedSender, deductPromo, deductEarned } = await debitSpendCoins(userId, amount);
    if (!updatedSender) {
      return res.status(400).json({ success: false, message: 'Insufficient balance or concurrent transaction' });
    }

    const idempotencyKey = req.body.idempotencyKey
      ? `reeltip:${userId}:${String(req.body.idempotencyKey)}`
      : `reeltip:${userId}:${id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`;

    let creatorName = reel?.user?.name || 'Creator';
    try {
      await Transaction.create([
        {
          user: userId,
          type: 'debit',
          amount,
          description: `Tipped ${creatorName} on reel`,
          idempotencyKey
        },
        ...(creatorId ? [{
          user: creatorId,
          type: 'credit',
          amount,
          description: `Reel tip from @${sender.username || sender.name}`,
          idempotencyKey: `${idempotencyKey}:credit`
        }] : [])
      ]);
    } catch (txErr) {
      if (txErr.code === 11000) {
        await refundSpendDebit(userId, amount, deductPromo, deductEarned);
        return res.status(409).json({ success: false, message: 'Duplicate tip ignored' });
      }
    }

    if (creatorId) {
      const updatedCreator = await creditEarnedCoins(creatorId, amount);

      const io = req.app.get('io') || global.io;
      if (io && updatedCreator) {
        io.to(String(creatorId)).emit('wallet:update', {
          balance: updatedCreator.wallet.balance,
          amount,
          message: `${sender.name} tipped you ${amount} coins on your reel! 💎`
        });
      }
    }

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(userId)).emit('wallet:update', { balance: updatedSender.wallet.balance });
    }

    res.json({
      success: true,
      message: `Successfully tipped ${amount} coins to ${creatorName}!`,
      balance: updatedSender.wallet.balance,
      amount
    });
  } catch (err) {
    console.error('tipReel err', err);
    res.status(500).json({ success: false, message: 'Server error during tip' });
  }
};

// ---------------- DELETE REEL ----------------
exports.deleteReel = async (req, res) => {
  try {
    const reel = await Reel.findById(req.params.id);
    if (!reel) return res.status(404).json({ message: 'Reel not found' });

    // Check ownership
    if (String(reel.user) !== String(req.user._id) && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Unauthorized' });
    }

    if (reel.videoUrl) {
      if (reel.videoUrl.startsWith('/uploads/')) {
        const localFile = path.join(__dirname, '..', 'uploads', path.basename(reel.videoUrl));
        try { if (fs.existsSync(localFile)) fs.unlinkSync(localFile); } catch (_) {}
      } else {
        await deleteFile(reel.videoUrl, { resource_type: 'video' }).catch(() => {});
      }
    }

    await Reel.findByIdAndDelete(req.params.id);
    res.json({ message: 'Reel deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getByAudio = async (req, res) => {
  try {
    const track = decodeURIComponent(String(req.params.track || '')).trim();
    if (!track) return res.json({ success: true, data: [] });
    const escaped = track.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reels = await Reel.find({ audioName: new RegExp(`^${escaped}$`, 'i') })
      .populate('user', 'name username avatar')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return res.json({ success: true, track, count: reels.length, data: reels });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load reels for track' });
  }
};
