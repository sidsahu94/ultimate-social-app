// backend/services/diagnosticsService.js
const mongoose = require('mongoose');

const MAX_REQUEST_HISTORY = 250;
const MAX_ERROR_HISTORY = 100;

const state = {
  startedAt: Date.now(),
  totalRequests: 0,
  statusBuckets: { s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0 },
  totalDurationMs: 0,
  recentRequests: [],
  recentErrors: [],
  cronRuns: {},
};

const redactSensitive = (text) => {
  return String(text || '')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/([a-zA-Z0-9._%+-])[a-zA-Z0-9._%+-]*@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '$1***@$2')
    .slice(0, 300);
};

function recordHttpRequest({ method, path, statusCode, durationMs }) {
  state.totalRequests += 1;
  state.totalDurationMs += Number(durationMs || 0);
  if (statusCode >= 500) state.statusBuckets.s5xx += 1;
  else if (statusCode >= 400) state.statusBuckets.s4xx += 1;
  else if (statusCode >= 300) state.statusBuckets.s3xx += 1;
  else state.statusBuckets.s2xx += 1;

  state.recentRequests.unshift({
    method,
    path,
    statusCode,
    durationMs: Math.round(durationMs || 0),
    at: new Date().toISOString(),
  });
  if (state.recentRequests.length > MAX_REQUEST_HISTORY) {
    state.recentRequests.length = MAX_REQUEST_HISTORY;
  }
}

function recordError({ method, path, statusCode, message }) {
  state.recentErrors.unshift({
    method,
    path,
    statusCode,
    message: redactSensitive(message),
    at: new Date().toISOString(),
  });
  if (state.recentErrors.length > MAX_ERROR_HISTORY) {
    state.recentErrors.length = MAX_ERROR_HISTORY;
  }
}

function recordCronRun(jobName, status = 'ok', detail = '') {
  state.cronRuns[jobName] = {
    jobName,
    status,
    detail: redactSensitive(detail),
    lastRunAt: new Date().toISOString(),
  };
}

function getTelemetrySnapshot() {
  const avgLatencyMs = state.totalRequests > 0
    ? Math.round(state.totalDurationMs / state.totalRequests)
    : 0;
  const slowRequests = state.recentRequests
    .filter((r) => r.durationMs >= 750)
    .slice(0, 20);

  return {
    totalRequests: state.totalRequests,
    avgLatencyMs,
    statusBuckets: { ...state.statusBuckets },
    recentErrors: state.recentErrors.slice(0, 50),
    slowRequests,
    recentRequests: state.recentRequests.slice(0, 40),
    cronRuns: Object.values(state.cronRuns),
  };
}

async function getSystemSummary(app) {
  const mem = process.memoryUsage();
  const dbConn = mongoose.connection;

  let mongoPingMs = null;
  let mongoError = null;
  if (dbConn.readyState === 1 && dbConn.db) {
    const t0 = Date.now();
    try {
      await dbConn.db.admin().ping();
      mongoPingMs = Date.now() - t0;
    } catch (err) {
      mongoError = redactSensitive(err.message);
    }
  }

  let redisStatus = 'disconnected';
  let redisPingMs = null;
  try {
    const redisClient = require('../config/redis');
    if (redisClient?.isOpen && typeof redisClient.ping === 'function') {
      const t0 = Date.now();
      const pong = await Promise.race([
        redisClient.ping(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Redis ping timeout')), 1500)),
      ]);
      redisPingMs = Date.now() - t0;
      redisStatus = pong ? 'connected' : 'degraded';
    } else if (redisClient?.isDisabled) {
      redisStatus = 'disabled';
    }
  } catch (err) {
    redisStatus = 'error';
  }

  let socketMetrics = { active: false, clientsCount: 0, roomsCount: 0 };
  try {
    const io = app?.get('io') || global.io;
    if (io?.sockets) {
      socketMetrics = {
        active: true,
        clientsCount: io.engine?.clientsCount ?? io.sockets.sockets?.size ?? 0,
        roomsCount: io.sockets.adapter?.rooms?.size ?? 0,
      };
    }
  } catch (_) {}

  let mediasoupMetrics = { enabled: false, workers: 0, activeRooms: 0, activeProducers: 0 };
  try {
    const ms = require('./mediasoupService');
    if (ms && typeof ms.getStats === 'function') {
      mediasoupMetrics = ms.getStats();
    } else if (ms) {
      mediasoupMetrics = {
        enabled: true,
        workers: Array.isArray(ms.workers) ? ms.workers.length : 1,
        activeRooms: ms.rooms?.size || 0,
        activeProducers: ms.roomProducers?.size || 0,
      };
    }
  } catch (_) {}

  const readyStates = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };

  return {
    environment: process.env.NODE_ENV || 'development',
    nodeVersion: process.version,
    uptimeSeconds: Math.round(process.uptime()),
    memoryMb: {
      rss: Math.round(mem.rss / 1048576),
      heapUsed: Math.round(mem.heapUsed / 1048576),
      heapTotal: Math.round(mem.heapTotal / 1048576),
    },
    database: {
      status: readyStates[dbConn.readyState] || 'unknown',
      readyState: dbConn.readyState,
      name: dbConn.name || null,
      pingMs: mongoPingMs,
      error: mongoError,
    },
    redis: {
      status: redisStatus,
      pingMs: redisPingMs,
    },
    realtime: {
      socketio: socketMetrics,
      mediasoup: mediasoupMetrics,
    },
    integrations: {
      cloudinaryConfigured: Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET),
      resendConfigured: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
      googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
      webPushConfigured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
      aiConfigured: Boolean(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
      paymentWebhookConfigured: Boolean(process.env.PAYMENT_GATEWAY_SECRET || process.env.STRIPE_WEBHOOK_SECRET),
    },
    telemetry: getTelemetrySnapshot(),
  };
}

async function getDatabaseIndexes() {
  const dbConn = mongoose.connection;
  if (dbConn.readyState !== 1 || !dbConn.db) {
    return { connected: false, collections: [] };
  }
  const targetCollections = [
    'users',
    'posts',
    'comments',
    'transactions',
    'payouts',
    'followrequests',
    'pollvotes',
    'groups',
    'messages',
    'notifications',
    'reels',
    'stories',
    'saveds',
  ];

  const collections = await Promise.all(
    targetCollections.map(async (name) => {
      try {
        const exists = await dbConn.db.listCollections({ name }).hasNext();
        if (!exists) return { name, exists: false, indexes: [], count: 0 };
        const col = dbConn.collection(name);
        const [indexes, count] = await Promise.all([
          col.indexes(),
          col.estimatedDocumentCount(),
        ]);
        return {
          name,
          exists: true,
          count,
          indexes: indexes.map((idx) => ({
            name: idx.name,
            key: idx.key,
            unique: Boolean(idx.unique),
            sparse: Boolean(idx.sparse),
            ttlSeconds: idx.expireAfterSeconds ?? null,
          })),
        };
      } catch (err) {
        return { name, exists: false, error: redactSensitive(err.message), indexes: [] };
      }
    })
  );

  return { connected: true, collections };
}

async function runSafeEndpointProbes(app) {
  const checks = [];
  const timed = async (label, fn) => {
    const t0 = Date.now();
    try {
      const detail = await fn();
      checks.push({ label, ok: true, durationMs: Date.now() - t0, detail: detail || 'ok' });
    } catch (err) {
      checks.push({ label, ok: false, durationMs: Date.now() - t0, detail: redactSensitive(err.message) });
    }
  };

  await timed('MongoDB Admin Ping', async () => {
    await mongoose.connection.db.admin().ping();
    return 'pong';
  });

  await timed('Users Collection Query', async () => {
    const User = require('../models/User');
    const total = await User.estimatedDocumentCount();
    return `${total} users indexed`;
  });

  await timed('Posts Collection Query', async () => {
    const Post = require('../models/Post');
    const total = await Post.estimatedDocumentCount();
    return `${total} posts indexed`;
  });

  await timed('Payouts & Transactions Ledger', async () => {
    const Payout = require('../models/Payout');
    const Transaction = require('../models/Transaction');
    const [p, t] = await Promise.all([
      Payout.estimatedDocumentCount(),
      Transaction.estimatedDocumentCount(),
    ]);
    return `${p} payouts, ${t} transactions`;
  });

  await timed('Redis Connection', async () => {
    const redisClient = require('../config/redis');
    if (redisClient?.isOpen) {
      const pong = await redisClient.ping();
      return `ping=${pong}`;
    }
    throw new Error('Redis client not connected (rate-limit/blacklist using in-memory fallback)');
  });

  await timed('Maintenance Gate Query', async () => {
    const SystemSetting = require('../models/SystemSetting');
    const doc = await SystemSetting.findOne({ key: 'maintenance' }).lean();
    return `maintenanceMode=${Boolean(doc?.value)}`;
  });

  await timed('Socket.IO Realtime Gateway', async () => {
    const io = app?.get('io') || global.io;
    if (!io) throw new Error('Socket.IO instance not attached');
    return `${io.engine?.clientsCount ?? 0} active connections`;
  });

  return {
    checkedAt: new Date().toISOString(),
    passed: checks.filter((c) => c.ok).length,
    total: checks.length,
    checks,
  };
}

module.exports = {
  recordHttpRequest,
  recordError,
  recordCronRun,
  getTelemetrySnapshot,
  getSystemSummary,
  getDatabaseIndexes,
  runSafeEndpointProbes,
};
