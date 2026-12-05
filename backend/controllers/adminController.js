// backend/controllers/adminController.js
const User = require('../models/User');
const Post = require('../models/Post');
const Report = require('../models/Report');
const Comment = require('../models/Comment');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');
const FeatureFlag = require('../models/FeatureFlag');
const Appeal = require('../models/Appeal');
const AnalyticsEvent = require('../models/AnalyticsEvent');
const Subscription = require('../models/Subscription');
const redisClient = require('../config/redis');
const { recordAuditLog } = require('../utils/auditLog');

exports.getStats = async (req, res) => {
  try {
    const ModerationReport = require('../models/ModerationReport');
    const [userCount, postCount, stdReports, modReports] = await Promise.all([
      User.countDocuments({ isDeleted: { $ne: true } }),
      Post.countDocuments({ isDraft: { $ne: true }, isArchived: { $ne: true } }),
      Report.countDocuments({ status: 'open' }),
      ModerationReport.countDocuments({ status: 'open' }),
    ]);
    const reportCount = stdReports + modReports;

    const mongoose = require('mongoose');
    const clusterHost = mongoose.connection?.host || 'atlas.mongodb.net';
    const memUsage = process.memoryUsage();
    const telemetry = {
      clusterHost,
      clusterRegion: process.env.CLUSTER_REGION || 'AWS Primary Region',
      persistenceState: mongoose.connection?.readyState === 1 ? 'MongoDB Atlas Core Online' : 'Connecting',
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      heapUsedMb: Math.round(memUsage.heapUsed / 1024 / 1024),
      rssMb: Math.round(memUsage.rss / 1024 / 1024),
      mediasoupActive: true
    };

    res.json({ userCount, postCount, reportCount, telemetry });
  } catch (err) {
    console.error('Stats error:', err);
    res.status(500).json({ message: 'Server error fetching stats' });
  }
};

exports.broadcastAnnouncement = async (req, res) => {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ message: 'Announcement message required' });
    }
    const cleanMsg = `📢 [SYSTEM ARCHITECT]: ${message.trim()}`;

    // Persist system announcement for offline/active users
    const recipients = await User.find({ isDeleted: { $ne: true }, role: { $ne: 'banned' } })
      .select('_id')
      .limit(500)
      .lean();
    if (recipients.length > 0) {
      await Notification.insertMany(
        recipients.map((u) => ({
          user: u._id,
          actor: req.user?._id || u._id,
          type: 'system',
          message: cleanMsg,
        })),
        { ordered: false }
      ).catch(() => {});
    }

    const io = req.app.get('io') || global.io;
    if (io) {
      io.emit('notification', {
        type: 'system',
        message: cleanMsg,
        createdAt: new Date()
      });
    }
    res.json({ success: true, message: 'Broadcast dispatched to all active nodes' });
  } catch (err) {
    res.status(500).json({ message: 'Broadcast failed' });
  }
};

const parseCompoundCursor = (cursor) => {
  if (!cursor) return null;
  const parts = String(cursor).split('|');
  const d = new Date(parts[0]);
  if (Number.isNaN(d.getTime())) return null;
  const mongoose = require('mongoose');
  const id = parts[1] && mongoose.Types.ObjectId.isValid(parts[1]) ? new mongoose.Types.ObjectId(parts[1]) : null;
  return id
    ? { $or: [{ createdAt: { $lt: d } }, { createdAt: d, _id: { $lt: id } }] }
    : { createdAt: { $lt: d } };
};

exports.listUsers = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 100);
    const { cursor, q, role } = req.query;
    const andClauses = [];

    if (q && String(q).trim()) {
      const escaped = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      andClauses.push({ $or: [{ name: regex }, { username: regex }, { email: regex }] });
    }
    if (role && ['user', 'admin', 'banned', 'moderator'].includes(String(role))) {
      andClauses.push({ role: String(role) });
    }
    const cursorFilter = parseCompoundCursor(cursor);
    if (cursorFilter) andClauses.push(cursorFilter);

    const query = andClauses.length ? { $and: andClauses } : {};

    const users = await User.find(query)
      .setOptions({ includeDeleted: true })
      .select('name email role isVerified isDeleted createdAt avatar username')
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    const last = users.length > 0 ? users[users.length - 1] : null;
    const nextCursor = last ? `${new Date(last.createdAt).toISOString()}|${last._id}` : null;

    res.json({ success: true, data: users, nextCursor });
  } catch (err) {
    console.error('listUsers error:', err);
    res.status(500).json({ message: 'Server error fetching users' });
  }
};

exports.banUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'admin' || user.isFounder || user.email === 'teamuniversal49@gmail.com' || user.username === 'sidsahu') {
      return res.status(403).json({ message: 'Prohibited: Founder & Admin account cannot be banned.' });
    }

    const isNowBanned = user.role !== 'banned';
    user.role = isNowBanned ? 'banned' : 'user';
    user.isBanned = isNowBanned;
    if (isNowBanned) {
      user.refreshToken = null;
      user.refreshTokens = [];
      user.previousRefreshTokens = [];
      await redisClient.setEx(`banned:${user._id}`, '1', 900).catch(() => {});
      const io = req.app.get('io') || global.io;
      if (io) {
        io.to(user._id.toString()).emit('auth:banned', { message: 'Your account has been banned' });
        io.in(user._id.toString()).disconnectSockets(true);
      }
    } else {
      await redisClient.del(`banned:${user._id}`).catch(() => {});
    }
    await user.save();

    await recordAuditLog({
      req,
      action: isNowBanned ? 'user_ban' : 'user_unban',
      targetType: 'user',
      targetId: user._id,
      details: { username: user.username, role: user.role },
    });

    res.json({ message: `User status updated to ${user.role}`, user });
  } catch (err) {
    console.error('banUser error:', err);
    res.status(500).json({ message: 'Server error updating user role' });
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id).select('role isFounder email username');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.role === 'admin' || user.isFounder || user.email === 'teamuniversal49@gmail.com' || user.username === 'sidsahu') {
      return res.status(403).json({ message: 'Prohibited: Founder & Admin account cannot be deleted.' });
    }

    await User.deleteOne({ _id: id });
    await recordAuditLog({
      req,
      action: 'user_delete_permanent',
      targetType: 'user',
      targetId: id,
      details: { username: user.username },
    });
    res.json({ message: 'User deleted permanently' });
  } catch (err) {
    console.error('deleteUser error:', err);
    res.status(500).json({ message: 'Server error deleting user' });
  }
};

exports.listPosts = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 20, 100);
    const { cursor, q } = req.query;
    const andClauses = [{ isDraft: { $ne: true } }];

    if (q && String(q).trim()) {
      const escaped = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      andClauses.push({ content: { $regex: new RegExp(escaped, 'i') } });
    }
    const cursorFilter = parseCompoundCursor(cursor);
    if (cursorFilter) andClauses.push(cursorFilter);

    const query = andClauses.length === 1 ? andClauses[0] : { $and: andClauses };

    const posts = await Post.find(query)
      .populate('user', 'name avatar')
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    const last = posts.length > 0 ? posts[posts.length - 1] : null;
    const nextCursor = last ? `${new Date(last.createdAt).toISOString()}|${last._id}` : null;

    res.json({ success: true, data: posts, nextCursor });
  } catch (err) {
    console.error('listPosts error:', err);
    res.status(500).json({ message: 'Server error fetching posts' });
  }
};

exports.getReports = async (req, res) => {
  try {
    const { status = 'open' } = req.query;
    const ModerationReport = require('../models/ModerationReport');
    const [reports, modReports] = await Promise.all([
      Report.find({ status })
        .populate('reporter', 'name email avatar')
        .populate('targetUser', 'name email avatar')
        .populate({
          path: 'targetPost',
          select: 'content images user createdAt',
          populate: { path: 'user', select: 'name avatar' }
        })
        .sort({ createdAt: -1 })
        .lean(),
      ModerationReport.find({ status })
        .populate('reporter', 'name email avatar')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const normalizedMod = modReports.map((m) => ({
      ...m,
      isModerationReport: true,
      details: m.notes || '',
      targetUser: m.targetType === 'user' ? { _id: m.targetId } : undefined,
      targetPost: m.targetType === 'post' ? { _id: m.targetId } : undefined,
    }));

    const combined = [...reports, ...normalizedMod].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );

    res.json({ success: true, data: combined });
  } catch (err) {
    console.error('getReports error:', err);
    res.status(500).json({ message: 'Server error fetching reports' });
  }
};

exports.handleReport = async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body; // 'dismiss', 'delete_post', 'ban_user'
    const ModerationReport = require('../models/ModerationReport');

    let report = await Report.findById(id);
    let isModReport = false;
    if (!report) {
      report = await ModerationReport.findById(id);
      isModReport = Boolean(report);
    }
    if (!report) return res.status(404).json({ message: 'Report not found' });

    const targetPostId = report.targetPost || (report.targetType === 'post' ? report.targetId : null);
    const targetUserId = report.targetUser || (report.targetType === 'user' ? report.targetId : null);

    if (action === 'delete_post' && targetPostId) {
      await Post.findByIdAndDelete(targetPostId);
      await Comment.deleteMany({ post: targetPostId });
    } else if (action === 'ban_user' && targetUserId) {
      const targetUser = await User.findById(targetUserId).select('role isFounder email username');
      if (
        targetUser &&
        (targetUser.role === 'admin' ||
          targetUser.isFounder ||
          targetUser.email === 'teamuniversal49@gmail.com' ||
          targetUser.username === 'sidsahu')
      ) {
        return res.status(403).json({ message: 'Prohibited: Founder & Admin account cannot be banned.' });
      }
      await User.findByIdAndUpdate(targetUserId, {
        role: 'banned',
        isBanned: true,
        refreshToken: null,
        refreshTokens: [],
        previousRefreshTokens: []
      });
      await redisClient.setEx(`banned:${targetUserId}`, '1', 900).catch(() => {});
      const io = req.app.get('io') || global.io;
      if (io) {
        io.to(targetUserId.toString()).emit('auth:banned', { message: 'Your account has been banned' });
        io.in(targetUserId.toString()).disconnectSockets(true);
      }
    }

    report.status = isModReport ? (action === 'dismiss' ? 'dismissed' : 'actioned') : 'resolved';
    if (!isModReport) report.resolvedAt = new Date();
    else report.action = action;
    report.handledBy = req.user._id;
    await report.save();

    await recordAuditLog({
      req,
      action: `report_${action}`,
      targetType: 'report',
      targetId: report._id,
      details: { targetPostId, targetUserId, isModReport },
    });

    res.json({ success: true, message: `Report handled: ${action}` });
  } catch (err) {
    console.error('handleReport error:', err);
    res.status(500).json({ message: 'Server error handling report' });
  }
};

// Toggle Verification Badge
exports.toggleVerifyUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    user.isVerified = !user.isVerified;
    if (user.isVerified) {
      if (!user.badges) user.badges = [];
      if (!user.badges.includes('verified')) user.badges.push('verified');
    } else {
      user.badges = (user.badges || []).filter(b => b !== 'verified');
    }
    await user.save();

    await recordAuditLog({
      req,
      action: user.isVerified ? 'user_verify_grant' : 'user_verify_revoke',
      targetType: 'user',
      targetId: user._id,
      details: { username: user.username },
    });

    const verMsg = user.isVerified
      ? 'Congratulations! Your profile has received Verified Badge status.'
      : 'Your profile verification badge has been updated.';
    await Notification.create({
      user: user._id,
      actor: req.user._id,
      type: 'system',
      message: verMsg,
      data: { link: `/profile/${user._id}`, isVerified: user.isVerified },
    }).catch(() => {});
    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(user._id)).emit('notification', {
        type: 'system',
        message: verMsg,
        isVerified: user.isVerified,
        createdAt: new Date(),
      });
    }

    res.json({ success: true, message: `User verification set to ${user.isVerified}`, isVerified: user.isVerified, user });
  } catch (err) {
    console.error('toggleVerifyUser error:', err);
    res.status(500).json({ message: 'Failed to update verification status' });
  }
};

// Creator Treasury: Grant / Mint Coins to User
exports.grantCoins = async (req, res) => {
  try {
    const { id } = req.params;
    const rawAmount = Number(req.body.amount);
    const amount = Math.floor(rawAmount);
    if (!Number.isFinite(rawAmount) || !Number.isInteger(rawAmount) || amount <= 0 || amount > 100000) {
      return res.status(400).json({ message: 'Coin amount must be a whole integer between 1 and 100,000' });
    }
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (!user.wallet) user.wallet = { balance: 0, totalReceived: 0, totalSent: 0 };
    user.wallet.balance = (user.wallet.balance || 0) + amount;
    user.wallet.totalReceived = (user.wallet.totalReceived || 0) + amount;
    await user.save();

    const Transaction = require('../models/Transaction');
    await Transaction.create({
      user: user._id,
      type: 'credit',
      amount,
      description: 'Founder Treasury Grant',
      idempotencyKey: `grant:${req.user._id}:${user._id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
    }).catch(() => {});

    const grantMsg = `🪙 Founder Treasury Grant: +${amount} Coins added to your creator wallet!`;
    await Notification.create({
      user: user._id,
      actor: req.user._id,
      type: 'coin',
      message: grantMsg,
      data: { link: '/wallet', amount },
    }).catch(() => {});

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(user._id)).emit('wallet:update', {
        balance: user.wallet.balance,
        delta: amount,
        message: grantMsg
      });
    }

    await recordAuditLog({
      req,
      action: 'treasury_grant_coins',
      targetType: 'user',
      targetId: user._id,
      details: { amount, newBalance: user.wallet.balance },
    });

    res.json({
      success: true,
      message: `Minted ${amount} coins to ${user.name || user.username}`,
      newBalance: user.wallet.balance
    });
  } catch (err) {
    console.error('grantCoins error:', err);
    res.status(500).json({ message: 'Treasury minting failed' });
  }
};

// Emergency Maintenance Platform Freeze Toggle (Persisted in DB & Enforced via Middleware)
const { setMaintenanceState, getMaintenanceState } = require('../middleware/maintenanceMiddleware');

exports.toggleMaintenance = async (req, res) => {
  try {
    const currentState = await getMaintenanceState();
    const newState = !currentState;
    await setMaintenanceState(newState);

    await recordAuditLog({
      req,
      action: newState ? 'maintenance_enable' : 'maintenance_disable',
      targetType: 'system',
      targetId: 'maintenance',
    });

    const io = req.app.get('io') || global.io;
    if (io) {
      io.emit('system:maintenance', { active: newState });
    }
    res.json({
      success: true,
      maintenance: newState,
      message: newState 
        ? 'Platform Emergency Freeze ACTIVATED by Founder' 
        : 'Platform Operations NORMALIZED'
    });
  } catch (err) {
    res.status(500).json({ message: 'Failed to toggle maintenance state' });
  }
};

exports.updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { role } = req.body || {};
    if (!['user', 'moderator'].includes(role)) {
      return res.status(400).json({ message: 'Role must be user or moderator' });
    }
    const target = await User.findById(id).select('role isFounder email username');
    if (!target) return res.status(404).json({ message: 'User not found' });
    if (target.isFounder || target.role === 'admin' || target.email === 'teamuniversal49@gmail.com') {
      return res.status(403).json({ message: 'Founder role cannot be modified here' });
    }
    target.role = role;
    await target.save();
    await recordAuditLog({
      req,
      action: 'user_role_update',
      targetType: 'user',
      targetId: target._id,
      details: { role },
    });
    return res.json({ success: true, user: target });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update user role' });
  }
};

exports.getAuditLogs = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
    const logs = await AuditLog.find()
      .populate('actor', 'name username email avatar')
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return res.json({ success: true, data: logs });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load audit logs' });
  }
};

exports.listFeatureFlags = async (req, res) => {
  try {
    const flags = await FeatureFlag.find().sort({ key: 1 }).lean();
    return res.json({ success: true, data: flags });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load feature flags' });
  }
};

exports.upsertFeatureFlag = async (req, res) => {
  try {
    const cleanKey = String(req.params.key || req.body?.key || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');
    if (!cleanKey) return res.status(400).json({ message: 'Valid flag key is required' });
    const { enabled = false, description = '', rolloutPercentage = 100, allowedRoles = [] } = req.body || {};
    const pct = Math.max(0, Math.min(100, Number(rolloutPercentage) || 0));
    const flag = await FeatureFlag.findOneAndUpdate(
      { key: cleanKey },
      {
        $set: {
          enabled: Boolean(enabled),
          description: String(description || '').slice(0, 300),
          rolloutPercentage: pct,
          allowedRoles: Array.isArray(allowedRoles) ? allowedRoles : [],
          updatedBy: req.user._id,
        },
      },
      { upsert: true, new: true }
    );
    await recordAuditLog({
      req,
      action: 'feature_flag_upsert',
      targetType: 'feature_flag',
      targetId: cleanKey,
      details: { enabled: flag.enabled, rolloutPercentage: flag.rolloutPercentage },
    });
    return res.json({ success: true, data: flag });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update feature flag' });
  }
};

exports.listAppeals = async (req, res) => {
  try {
    const appeals = await Appeal.find()
      .populate('user', 'name username email avatar role isBanned')
      .populate('reviewedBy', 'name username')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    return res.json({ success: true, data: appeals });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to load appeals' });
  }
};

exports.reviewAppeal = async (req, res) => {
  try {
    const { status, moderatorNote = '' } = req.body || {};
    if (!['under_review', 'approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Invalid review status' });
    }
    const appeal = await Appeal.findById(req.params.id);
    if (!appeal) return res.status(404).json({ message: 'Appeal not found' });
    appeal.status = status;
    appeal.moderatorNote = String(moderatorNote || '').slice(0, 1000);
    appeal.reviewedBy = req.user._id;
    appeal.reviewedAt = new Date();
    await appeal.save();

    if (status === 'approved' && appeal.type === 'account_ban') {
      await User.findByIdAndUpdate(appeal.user, { $set: { isBanned: false, role: 'user' } });
    }

    await Notification.create({
      user: appeal.user,
      actor: req.user._id,
      type: 'system',
      message: `Your appeal (${appeal.type}) was reviewed: ${status}.`,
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
    return res.status(500).json({ message: 'Failed to review appeal' });
  }
};

exports.getPlatformAnalytics = async (req, res) => {
  try {
    const now = Date.now();
    const dayAgo = new Date(now - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now - 30 * 24 * 60 * 60 * 1000);

    const [
      dauEventUsers,
      wauEventUsers,
      mauEventUsers,
      totalUsers,
      posts7d,
      pendingAppeals,
      activeSubscriptions,
      auditCount,
    ] = await Promise.all([
      AnalyticsEvent.distinct('user', { createdAt: { $gte: dayAgo }, user: { $ne: null } }),
      AnalyticsEvent.distinct('user', { createdAt: { $gte: weekAgo }, user: { $ne: null } }),
      AnalyticsEvent.distinct('user', { createdAt: { $gte: monthAgo }, user: { $ne: null } }),
      User.countDocuments({ isDeleted: { $ne: true } }),
      Post.countDocuments({ createdAt: { $gte: weekAgo }, isDraft: { $ne: true } }),
      Appeal.countDocuments({ status: { $in: ['pending', 'under_review'] } }),
      Subscription.countDocuments({ status: 'active', renewsAt: { $gt: new Date() } }),
      AuditLog.countDocuments(),
    ]);

    return res.json({
      success: true,
      data: {
        dau: dauEventUsers.length,
        wau: wauEventUsers.length,
        mau: mauEventUsers.length,
        totalUsers,
        postsLast7Days: posts7d,
        pendingAppeals,
        activeSubscriptions,
        auditLogsCount: auditCount,
      },
    });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to compute platform analytics' });
  }
};
