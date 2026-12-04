// backend/middleware/requestLogger.js

const logger = require('../utils/logger');
const diagnosticsService = require('../services/diagnosticsService');

module.exports = (req, res, next) => {
  // Skip static assets
  const ignored = [
    '.js',
    '.css',
    '.png',
    '.jpg',
    '.jpeg',
    '.svg',
    '.ico',
    '.webp',
    '.map'
  ];

  const cleanPath = String(req.originalUrl || req.url || '').split('?')[0];
  const shouldIgnore = ignored.some(ext => cleanPath.endsWith(ext));

  if (shouldIgnore) {
    return next();
  }

  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    diagnosticsService.recordHttpRequest({
      method: req.method,
      path: cleanPath,
      statusCode: res.statusCode,
      durationMs: duration,
    });
    logger.info(`${req.method} ${cleanPath} ${res.statusCode} ${duration}ms`);
  });

  next();
};