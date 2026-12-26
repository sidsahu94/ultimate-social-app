// backend/middleware/idempotency.js
const crypto = require('crypto');
const redisClient = require('../config/redis');

// In-memory fallback cache with 15-minute TTL and bounded size
const localCache = new Map();
const MAX_CACHE_ENTRIES = 1000;
const TTL_MS = 15 * 60 * 1000;

function pruneExpired() {
  const now = Date.now();
  for (const [k, v] of localCache.entries()) {
    if (v.expiresAt <= now) localCache.delete(k);
  }
  while (localCache.size > MAX_CACHE_ENTRIES) {
    const firstKey = localCache.keys().next().value;
    localCache.delete(firstKey);
  }
}

/**
 * Enforces HTTP Idempotency-Key semantics on write endpoints (POST/PUT/PATCH).
 * If a caller supplies an Idempotency-Key header, repeated identical requests within 15 minutes
 * replay the original JSON status/body instead of executing the mutation again.
 */
module.exports = function idempotencyMiddleware(req, res, next) {
  if (!['POST', 'PUT', 'PATCH'].includes(req.method)) return next();
  const rawKey = req.headers['idempotency-key'];
  if (!rawKey || typeof rawKey !== 'string') return next();

  const key = rawKey.trim().slice(0, 128);
  if (!key) return next();

  const actor = req.user?._id
    ? String(req.user._id)
    : req.headers.authorization
    ? crypto.createHash('sha256').update(String(req.headers.authorization)).digest('hex').slice(0, 16)
    : req.ip || 'anon';
  const cacheKey = `idem:${actor}:${req.method}:${req.baseUrl}${req.path}:${key}`;

  (async () => {
    try {
      let cached = null;
      if (redisClient && typeof redisClient.get === 'function') {
        const raw = await redisClient.get(cacheKey).catch(() => null);
        if (raw) cached = JSON.parse(raw);
      }
      if (!cached) {
        const entry = localCache.get(cacheKey);
        if (entry && entry.expiresAt > Date.now()) {
          cached = entry.value;
        }
      }

      if (cached) {
        res.setHeader('X-Idempotent-Replay', 'true');
        return res.status(cached.status || 200).json(cached.body);
      }

      const origJson = res.json.bind(res);
      res.json = (body) => {
        if (res.statusCode >= 200 && res.statusCode < 500) {
          const payload = { status: res.statusCode, body };
          pruneExpired();
          localCache.set(cacheKey, { expiresAt: Date.now() + TTL_MS, value: payload });
          if (redisClient && typeof redisClient.setEx === 'function') {
            redisClient.setEx(cacheKey, JSON.stringify(payload), 900).catch(() => {});
          }
        }
        return origJson(body);
      };

      return next();
    } catch (_) {
      return next();
    }
  })();
};
