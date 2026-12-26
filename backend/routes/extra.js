// backend/routes/extra.js
const express = require('express');
const router = express.Router();

// Ensure both protect and optionalAuth are imported from your auth middleware
const { protect, optionalAuth, restrictTo } = require('../middleware/authMiddleware');
const upload = require('../utils/multer');

const extraController = require('../controllers/extraController');
const searchSuggestController = require('../controllers/searchSuggestController');
const { chatLimiter, reportLimiter, grievanceLimiter } = require('../middleware/rateLimit');

// AI Avatar Generation
router.post('/ai/avatar', protect, upload.single('avatar'), extraController.aiAvatar);

// General File Upload
router.post('/upload', protect, upload.single('media'), extraController.uploadFile);

// Voice Messages (Rate Limited)
router.post('/voice/:chatId', protect, chatLimiter, upload.single('audio'), extraController.voice);

// Saving / Bookmarking
router.post('/save/:postId', protect, extraController.toggleSave); 
router.get('/save/:id', protect, extraController.getSavedByUser); 

// Profile Insights
router.get('/insights', protect, extraController.insights);

// 🔥 FIX: Suggestions now use optionalAuth instead of protect
// This allows the home page to load suggestions for guests without throwing a 401 error.
router.get('/suggestions', optionalAuth, searchSuggestController.suggestions); 

// Reels Feed (Public)
router.get('/reels', extraController.getReels); 

// Shop Items (Public)
router.get('/shop/items', extraController.getShopItems);

// Submit Support / Incident Report (Authenticated + Rate Limited)
router.post('/report', protect, reportLimiter, async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const Report = require('../models/Report');
    const { reason, details, targetUser, targetPost } = req.body || {};
    const cleanReason = String(reason || '').trim().slice(0, 300);
    if (!cleanReason) {
      return res.status(400).json({ success: false, message: 'Reason is required' });
    }
    if (targetUser && !mongoose.Types.ObjectId.isValid(String(targetUser))) {
      return res.status(400).json({ success: false, message: 'Invalid targetUser ID' });
    }
    if (targetPost && !mongoose.Types.ObjectId.isValid(String(targetPost))) {
      return res.status(400).json({ success: false, message: 'Invalid targetPost ID' });
    }

    const reporterId = req.user._id;

    const report = await Report.create({
      reporter: reporterId,
      targetUser: targetUser || undefined,
      targetPost: targetPost || undefined,
      reason: cleanReason,
      details: String(details || '').slice(0, 2000),
      status: 'open'
    });

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to('admins').emit('mod:new-report', {
        _id: report._id,
        reason: report.reason,
        status: report.status,
        createdAt: report.createdAt,
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Support ticket logged successfully',
      ticketId: report._id
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to create report' });
  }
});

// Public Statutory Grievance / Takedown / DPDPA Request (Unauthenticated allowed, strictly rate-limited)
router.post('/grievance', optionalAuth, grievanceLimiter, async (req, res) => {
  try {
    const Report = require('../models/Report');
    const { subject, details, contactEmail } = req.body || {};
    const cleanSubject = String(subject || '').trim().slice(0, 200);
    const cleanDetails = String(details || '').trim().slice(0, 3000);
    const cleanEmail = String(contactEmail || req.user?.email || '').trim().toLowerCase().slice(0, 160);
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!cleanSubject || !cleanDetails) {
      return res.status(400).json({ success: false, message: 'Subject and details are required' });
    }
    if (!emailRe.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Valid contact email is required' });
    }

    const report = await Report.create({
      reporter: req.user?._id || undefined,
      contactEmail: cleanEmail,
      isPublicGrievance: true,
      reason: `[DPDPA/Grievance] ${cleanSubject}`,
      details: cleanDetails,
      status: 'open',
    });

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to('admins').emit('mod:new-report', {
        _id: report._id,
        reason: report.reason,
        isPublicGrievance: true,
        status: report.status,
        createdAt: report.createdAt,
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Statutory grievance logged. Acknowledgment target: 24 hours.',
      ticketId: report._id,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to submit grievance' });
  }
});

// Incident Reports (Admin / Moderation)
router.get('/reports', protect, restrictTo('admin'), async (req, res) => {
  try {
    const Report = require('../models/Report');
    const reports = await Report.find()
      .populate('reporter', 'name email avatar')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json({ success: true, data: reports });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load reports' });
  }
});

router.post('/reports/:id/handle', protect, restrictTo('admin'), async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const Report = require('../models/Report');
    const ALLOWED_STATUSES = new Set(['open', 'investigating', 'resolved', 'dismissed']);
    const action = String(req.body?.action || 'resolved').trim().toLowerCase();
    if (!ALLOWED_STATUSES.has(action)) {
      return res.status(400).json({ success: false, message: 'Invalid report status action' });
    }
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(400).json({ success: false, message: 'Invalid report ID' });
    }
    const updated = await Report.findByIdAndUpdate(
      req.params.id,
      { $set: { status: action, handledBy: req.user._id } },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }
    return res.json({ success: true, message: `Report marked as ${action}`, data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update report' });
  }
}); 

module.exports = router;