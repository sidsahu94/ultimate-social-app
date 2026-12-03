const { createClient } = require('redis');

let redisClient = null;

let lastLogAt = 0;

const formatRedisError = (err) => {
  if (!err) return 'Unknown error';
  if (err.message) return err.message;
  if (Array.isArray(err.errors) && err.errors.length > 0) {
    return err.errors.map((e) => e?.message || e?.code || String(e)).join('; ');
  }
  return err.code || String(err);
};

async function connectRedis() {
  const url = (process.env.REDIS_URL || '').trim();
  if (
    !url ||
    url.includes('your-cloud-url') ||
    (url.includes('localhost:6379') && process.env.NODE_ENV === 'production')
  ) {
    return;
  }
  try {
    redisClient = createClient({
      url: process.env.REDIS_URL,
      socket: {
        reconnectStrategy: (retries) => Math.min(retries * 2000, 30000),
      },
    });

    redisClient.on('error', (err) => {
      const now = Date.now();
      if (now - lastLogAt > 30000) {
        lastLogAt = now;
        console.warn('Redis Client Warning:', formatRedisError(err));
      }
    });

    await redisClient.connect();
    console.log('✅ Redis Connected');
  } catch (err) {
    console.warn(`⚠ Redis unavailable (${formatRedisError(err)}). Continuing without cache/blacklist.`);
    redisClient = null;
  }
}

connectRedis();

module.exports = {
  get: async (key) => {
    if (!redisClient) return null;

    try {
      return await redisClient.get(key);
    } catch {
      return null;
    }
  },

  set: async (key, value) => {
    if (!redisClient) return;

    try {
      await redisClient.set(key, value);
    } catch {}
  },

  setEx: async (key, value, ttlSeconds = 60) => {
    if (!redisClient) return;
    try {
      const payload = typeof value === 'string' ? value : JSON.stringify(value);
      await redisClient.set(key, payload, { EX: ttlSeconds });
    } catch {}
  },

  del: async (key) => {
    if (!redisClient) return;
    try {
      await redisClient.del(key);
    } catch {}
  },

  isReady: () => Boolean(redisClient && redisClient.isOpen),
};