// backend/controllers/reportController.js
const Report = require('../models/Report');
const User = require('../models/User');
const Post = require('../models/Post');
const Notification = require('../models/Notification');

exports.createReport = async (req, res) => {
  try {
    const { targetUser, targetPost, reason, details } = req.body;
    if (!reason || !String(reason).trim()) return res.status(400).json({ message: 'Reason required' });
    if (targetUser && String(targetUser) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot report yourself' });
    }

    const dupFilter = { reporter: req.user._id, status: 'open' };
    if (targetPost) dupFilter.targetPost = targetPost;
    else if (targetUser) dupFilter.targetUser = targetUser;
    if (targetPost || targetUser) {
      const existing = await Report.findOne(dupFilter).lean();
      if (existing) {
        return res.status(200).json(existing);
      }
    }

    const rpt = new Report({
      reporter: req.user._id,
      targetUser: targetUser || null,
      targetPost: targetPost || null,
      reason: String(reason).trim().slice(0, 200),
      details: details ? String(details).trim().slice(0, 1000) : undefined,
    });
    await rpt.save();
    return res.status(201).json(rpt);
  } catch (err) {
    console.error('createReport err', err);
    return res.status(500).json({ message: 'Server error' });
  }
};

exports.getReports = async (req, res) => {
  try {
    const q = await Report.find().sort({ createdAt: -1 }).populate('reporter', 'name email').populate('targetUser', 'name').populate('targetPost', 'content');
    return res.json(q);
  } catch (err) {
    console.error('getReports err', err);
    return res.status(500).json({ message: 'Server error' });
  }
};// Import Notification model

exports.updateReport = async (req, res) => {
  try {
    const { status, action } = req.body; // status: 'resolved', action: 'ban', 'warn', 'hide_post'
    
    const report = await Report.findById(req.params.id);
    if (!report) return res.status(404).json({ message: 'Report not found' });

    // 1. Update Report State
    if (status) report.status = status;
    if (action) report.action = action;
    report.handledBy = req.user._id;

    // 2. 🔥 AUTO-EXECUTE ACTION LOGIC
    if (status === 'resolved' || status === 'actioned') {
        
        // A) Ban User (with founder & admin guard)
        if (action === 'ban' && report.targetUser) {
            const targetUser = await User.findById(report.targetUser).select('role isFounder email username');
            if (
              targetUser &&
              (targetUser.role === 'admin' ||
                targetUser.isFounder ||
                targetUser.email === 'teamuniversal49@gmail.com' ||
                targetUser.username === 'sidsahu')
            ) {
              return res.status(403).json({ message: 'Prohibited: Founder & Admin account cannot be banned.' });
            }
            const redisClient = require('../config/redis');
            await User.findByIdAndUpdate(report.targetUser, {
              role: 'banned',
              isBanned: true,
              refreshToken: null,
              refreshTokens: [],
              previousRefreshTokens: []
            });
            await redisClient.setEx(`banned:${report.targetUser}`, '1', 900).catch(() => {});
            const io = req.app.get('io') || global.io;
            if (io) {
              io.to(report.targetUser.toString()).emit('auth:banned', { message: 'Your account has been banned' });
              io.in(report.targetUser.toString()).disconnectSockets(true);
            }
        }
        
        // B) Hide/Flag Post
        if ((action === 'hide_post' || action === 'remove') && report.targetPost) {
            await Post.findByIdAndUpdate(report.targetPost, { isFlagged: true });
        }

        // C) Send Warning
        if (action === 'warn' && report.targetUser) {
             await Notification.create({
                 user: report.targetUser,
                 type: 'system',
                 message: `⚠️ Community Warning: Your content was reported for "${report.reason}". Please review our guidelines.`
             });
        }
    }

    await report.save();
    res.json(report);
  } catch (err) {
    console.error('Update report error:', err);
    res.status(500).json({ message: 'Error processing report action' });
  }
};

// 🔥 NEW: Get My Reports
exports.getMyReports = async (req, res) => {
  try {
    const reports = await Report.find({ reporter: req.user._id })
      .sort({ createdAt: -1 })
      .populate('targetUser', 'name')
      .populate('targetPost', 'content'); // Just a snippet
    res.json(reports);
  } catch (err) {
    res.status(500).json({ message: 'Server error' });
  }
};