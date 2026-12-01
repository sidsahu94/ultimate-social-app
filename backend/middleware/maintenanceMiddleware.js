const SystemSetting = require('../models/SystemSetting');
const jwt = require('jsonwebtoken');
const User = require('../models/User');

let cachedMaintenance = false;
let lastCheck = 0;

exports.checkMaintenance = async (req, res, next) => {
  const path = req.originalUrl || req.path || '';

  // Skip maintenance enforcement for health checks, auth login/refresh, and admin routes (both /api and /api/v1)
  if (
    path.includes('/health') ||
    /\/api(\/v1)?\/auth\/(login|refresh|logout|google-login)/i.test(path) ||
    /\/api(\/v1)?\/admin/i.test(path)
  ) {
    return next();
  }

  // Refresh cached maintenance status every 5 seconds to avoid DB query per request
  const now = Date.now();
  if (now - lastCheck > 5000) {
    try {
      const setting = await SystemSetting.findOne({ key: 'maintenance_mode' }).lean();
      cachedMaintenance = Boolean(setting?.value);
      lastCheck = now;
    } catch {
      // If DB read fails, keep prior cache state
    }
  }

  if (cachedMaintenance) {
    // Allow Founder bypass even if protect middleware hasn't run yet by checking Authorization/cookie JWT
    let u = req.user;
    if (!u) {
      try {
        let token = null;
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
          token = req.headers.authorization.split(' ')[1];
        } else if (req.cookies && req.cookies.jwt) {
          token = req.cookies.jwt;
        }
        if (token && process.env.JWT_SECRET) {
          const decoded = jwt.verify(token, process.env.JWT_SECRET);
          if (decoded?.id) {
            u = await User.findById(decoded.id).select('role isFounder email').lean();
          }
        }
      } catch (_) {}
    }

    if (u && u.role === 'admin' && (u.isFounder || u.email === 'teamuniversal49@gmail.com')) {
      return next();
    }

    // Freeze non-founder write requests
    if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
      return res.status(503).json({
        success: false,
        maintenance: true,
        message: 'Platform is currently undergoing scheduled emergency maintenance. Operations are temporarily frozen.'
      });
    }
  }

  next();
};

exports.setMaintenanceState = async (isActive) => {
  cachedMaintenance = Boolean(isActive);
  lastCheck = Date.now();
  await SystemSetting.findOneAndUpdate(
    { key: 'maintenance_mode' },
    { value: Boolean(isActive) },
    { upsert: true, new: true }
  );
  return cachedMaintenance;
};

exports.getMaintenanceState = async () => {
  try {
    const setting = await SystemSetting.findOne({ key: 'maintenance_mode' }).lean();
    cachedMaintenance = Boolean(setting?.value);
    lastCheck = Date.now();
    return cachedMaintenance;
  } catch {
    return cachedMaintenance;
  }
};
