// backend/routes/appeals.js
const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const Appeal = require('../models/Appeal');
const User = require('../models/User');
const Notification = require('../models/Notification');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { recordAuditLog } = require('../utils/auditLog');

// Submit appeal as authenticated user
router.post('/', protect, async (req, res) => {
  try {
    const { type = 'other', targetId = '', reason, evidence = '' } = req.body || {};
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'Appeal reason is required' });
    }
    const appeal = await Appeal.create({
      user: req.user._id,
      type,
      targetId: String(targetId || ''),
      reason: String(reason).trim().slice(0, 2000),
      evidence: String(evidence || '').trim().slice(0, 2000),
    });
    return res.status(201).json({ success: true, data: appeal });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to submit appeal' });
  }
});

// Submit ban appeal for banned accounts (verifies credentials directly)
router.post('/account', async (req, res) => {
  try {
    const { email, password, reason, evidence = '' } = req.body || {};
    if (!email || !password || !reason) {
      return res.status(400).json({ success: false, message: 'Email, password, and reason are required' });
    }
    const user = await User.findOne({ email: String(email).trim().toLowerCase() }).select('+password role isBanned');
    if (!user || !user.password) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    const ok = await bcrypt.compare(String(password), user.password);
    if (!ok) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    const appeal = await Appeal.create({
      user: user._id,
      type: 'account_ban',
      targetId: String(user._id),
      reason: String(reason).trim().slice(0, 2000),
      evidence: String(evidence || '').trim().slice(0, 2000),
    });
    return res.status(201).json({ success: true, data: appeal });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to submit ban appeal' });
  }
});

// List caller's own appeals
router.get('/mine', protect, async (req, res) => {
  try {
    const appeals = await Appeal.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(50).lean();
    return res.json({ success: true, data: appeals });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load appeals' });
  }
});

// Moderator / Admin appeals queue
router.get('/queue', protect, restrictTo('admin', 'moderator'), async (req, res) => {
  try {
    const { status } = req.query;
    const filter = status ? { status } : {};
    const appeals = await Appeal.find(filter)
      .populate('user', 'name username email avatar role isBanned')
      .populate('reviewedBy', 'name username')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json({ success: true, data: appeals });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load appeals queue' });
  }
});

// Moderator / Admin review decision
router.put('/:id/review', protect, restrictTo('admin', 'moderator'), async (req, res) => {
  try {
    const { status, moderatorNote = '' } = req.body || {};
    if (!['under_review', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid appeal review status' });
    }
    const appeal = await Appeal.findById(req.params.id);
    if (!appeal) return res.status(404).json({ success: false, message: 'Appeal not found' });

    appeal.status = status;
    appeal.moderatorNote = String(moderatorNote || '').trim().slice(0, 1000);
    appeal.reviewedBy = req.user._id;
    appeal.reviewedAt = new Date();
    await appeal.save();

    if (status === 'approved' && appeal.type === 'account_ban') {
      await User.findByIdAndUpdate(appeal.user, {
        $set: { isBanned: false, role: 'user' },
      });
    }

    await Notification.create({
      user: appeal.user,
      actor: req.user._id,
      type: 'system',
      message: `Your appeal (${appeal.type}) status is now: ${status}. ${appeal.moderatorNote || ''}`.trim(),
      data: { link: '/report', appealId: appeal._id },
    }).catch(() => {});

    await recordAuditLog({
      req,
      action: `appeal_${status}`,
      targetType: 'appeal',
      targetId: appeal._id,
      details: { type: appeal.type, moderatorNote: appeal.moderatorNote },
    });

    return res.json({ success: true, data: appeal });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to review appeal' });
  }
});

module.exports = router;
