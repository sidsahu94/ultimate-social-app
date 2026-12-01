const { createClient } = require('redis');

let redisClient = null;

async function connectRedis() {
  if (!process.env.REDIS_URL) {
    return;
  }
  try {
    redisClient = createClient({
      url: process.env.REDIS_URL,
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > 3) {
            console.warn('Redis reconnection retries exhausted; continuing without token blacklist.');
            return false;
          }
          return Math.min(retries * 500, 2000);
        },
      },
    });

    redisClient.on('error', (err) => {
      console.warn('Redis Client Warning:', err.message);
    });

    await redisClient.connect();

    console.log('✅ Redis Connected');

  } catch (err) {
    console.warn(
      '⚠ Redis unavailable. Continuing without blacklist.'
    );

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