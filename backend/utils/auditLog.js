// backend/utils/auditLog.js
const AuditLog = require('../models/AuditLog');
const AnalyticsEvent = require('../models/AnalyticsEvent');

exports.recordAuditLog = async ({ req, actor, action, targetType = 'system', targetId = '', details = {} }) => {
  try {
    const actorId = actor || req?.user?._id;
    if (!actorId || !action) return null;
    const ip =
      req?.headers?.['x-forwarded-for']?.toString().split(',')[0].trim() ||
      req?.ip ||
      '';
    const userAgent = String(req?.headers?.['user-agent'] || '').slice(0, 300);
    return await AuditLog.create({
      actor: actorId,
      action,
      targetType,
      targetId: String(targetId || ''),
      details,
      ip,
      userAgent,
    });
  } catch (_) {
    return null;
  }
};

exports.trackAnalyticsEvent = async ({ userId = null, eventType, entityId = '', metadata = {} }) => {
  try {
    if (!eventType) return null;
    return await AnalyticsEvent.create({
      user: userId || null,
      eventType,
      entityId: String(entityId || ''),
      metadata,
    });
  } catch (_) {
    return null;
  }
};
