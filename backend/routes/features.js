// backend/routes/features.js
const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const FeatureFlag = require('../models/FeatureFlag');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { recordAuditLog } = require('../utils/auditLog');

const optionalAuth = (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    return protect(req, res, next);
  }
  return next();
};

function bucketFor(key, userId) {
  const hash = crypto.createHash('sha256').update(`${key}:${userId || 'guest'}`).digest();
  return hash.readUInt16BE(0) % 100;
}

// Evaluate active feature flags for current user/session
router.get('/', optionalAuth, async (req, res) => {
  try {
    const flags = await FeatureFlag.find().sort({ key: 1 }).lean();
    const role = req.user?.role || 'user';
    const userId = req.user?._id ? String(req.user._id) : 'guest';
    const evaluated = {};
    for (const f of flags) {
      if (!f.enabled) {
        evaluated[f.key] = false;
        continue;
      }
      if (Array.isArray(f.allowedRoles) && f.allowedRoles.length > 0 && !f.allowedRoles.includes(role)) {
        evaluated[f.key] = false;
        continue;
      }
      const pct = Number.isFinite(f.rolloutPercentage) ? f.rolloutPercentage : 100;
      evaluated[f.key] = pct >= 100 || bucketFor(f.key, userId) < pct;
    }
    return res.json({ success: true, flags: evaluated, definitions: flags });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to evaluate feature flags' });
  }
});

// Admin upsert feature flag
router.put('/:key', protect, restrictTo('admin'), async (req, res) => {
  try {
    const cleanKey = String(req.params.key || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (!cleanKey) return res.status(400).json({ success: false, message: 'Invalid flag key' });

    const { enabled = false, description = '', rolloutPercentage = 100, allowedRoles = [] } = req.body || {};
    const pct = Math.max(0, Math.min(100, Number(rolloutPercentage) || 0));

    const flag = await FeatureFlag.findOneAndUpdate(
      { key: cleanKey },
      {
        $set: {
          enabled: Boolean(enabled),
          description: String(description || '').slice(0, 300),
          rolloutPercentage: pct,
          allowedRoles: Array.isArray(allowedRoles) ? allowedRoles.filter((r) => ['user', 'moderator', 'admin'].includes(r)) : [],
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
    return res.status(500).json({ success: false, message: 'Failed to save feature flag' });
  }
});

module.exports = router;
