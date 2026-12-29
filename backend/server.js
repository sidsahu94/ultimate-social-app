// backend/server.js

// --- CORE IMPORTS & INITIALIZATION ---
const express = require('express');
const http = require('http');
const fs = require('fs');
const logger = require('./utils/logger');
const mongoose = require('mongoose');

const app = express();
const server = http.createServer(app);

// --- GRACEFUL SHUTDOWN UTILITY ---
let isShuttingDown = false;

async function gracefulShutdown(exitCode = 1) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  const forceTimer = setTimeout(() => {
    logger.warn('Graceful shutdown timed out after 10s; forcing exit.');
    process.exit(exitCode);
  }, 10000);
  forceTimer.unref();

  try {
    if (global.io) {
      try {
        global.io.close();
      } catch (_) {}
    }

    server.close(async () => {
      try {
        if (mongoose.connection.readyState !== 0) {
          await mongoose.disconnect();
        }
        logger.info('Graceful shutdown completed');
        process.exit(exitCode);
      } catch (err) {
        logger.error(`Shutdown error: ${err?.message || err}`);
        process.exit(1);
      }
    });
  } catch (err) {
    logger.error(`Shutdown exception: ${err?.message || err}`);
    process.exit(1);
  }
}

// --- CRITICAL PROCESS ERROR HANDLERS ---
process.on('unhandledRejection', (reason) => {
  console.error('Unhandled Rejection detected within operational stack:', reason);
  logger.error('Unhandled Rejection detected within operational stack:', reason);
});

process.on('uncaughtException', async (error) => {
  console.error('Uncaught Exception thrown inside main thread:', error);
  logger.error('Uncaught Exception thrown inside main thread:', error);
  await gracefulShutdown(1);
});

// --- MODULE IMPORTS ---
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const hpp = require('hpp');
const xss = require('xss-clean');
const cookieParser = require('cookie-parser');

const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const { createClient } = require("redis");

const path = require('path');

const config = require('./config/env');
const { validateEnv } = require('./config/envValidator');

validateEnv(); 

const requestLogger = require('./middleware/requestLogger');
const errorHandler = require('./middleware/errorHandler');
const AppError = require('./utils/AppError');
const socketService = require('./services/socketService');

const trustProxyHops = parseInt(process.env.TRUST_PROXY_HOPS || '1', 10);
app.set('trust proxy', Number.isFinite(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1);
server.headersTimeout = 65000;
server.keepAliveTimeout = 61000;

// --- SECURITY & PERFORMANCE ---
const defaultOrigins = [
  'https://ultimate-social-app.vercel.app',
  'https://ultimate-social-app.onrender.com',
  'https://social-app-backend-9m6k.onrender.com'
];
const envOrigins = Array.isArray(config.ALLOWED_ORIGINS)
  ? config.ALLOWED_ORIGINS
  : (config.ALLOWED_ORIGINS ? String(config.ALLOWED_ORIGINS).split(',').map(s => s.trim()) : []);
const allowedOrigins = Array.from(new Set([...defaultOrigins, ...envOrigins])).filter((o) => o !== 'https://*.vercel.app');

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  // Permit only Vercel preview deployments belonging to ultimate-social-app, never arbitrary *.vercel.app apps
  if (/^https:\/\/ultimate-social-app(-[a-z0-9-]+)?\.vercel\.app$/i.test(origin)) {
    return true;
  }
  if (config.NODE_ENV !== 'production') {
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      return true;
    }
  }
  return false;
};

// Mount CORS BEFORE rate limiters so 429/403 responses always carry CORS headers
app.use(cors({
  origin: function (origin, callback) {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    return callback(new AppError('Not allowed by CORS', 403));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'X-Device-Id', 'Idempotency-Key'],
  exposedHeaders: ['X-Data-Source', 'X-Idempotent-Replay']
}));

app.use(compression());
app.use(helmet({
  crossOriginResourcePolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: [
        "'self'",
        "data:",
        "blob:",
        "https://res.cloudinary.com",
        "https://images.unsplash.com",
        "https://plus.unsplash.com",
        "https://lh3.googleusercontent.com",
        "https://avatars.githubusercontent.com",
        "https://fonts.googleapis.com",
        "https://fonts.gstatic.com"
      ],
      mediaSrc: ["'self'", "https://res.cloudinary.com", "blob:", "data:"],
      connectSrc: [
        "'self'",
        "https://ultimate-social-app.onrender.com",
        "wss://ultimate-social-app.onrender.com",
        "https://social-app-backend-9m6k.onrender.com",
        "wss://social-app-backend-9m6k.onrender.com",
        "https://ultimate-social-app.vercel.app",
        "https://newsdata.io",
        "https://www.googleapis.com",
        ...(config.NODE_ENV !== 'production' ? ["ws://localhost:5000", "ws://127.0.0.1:5000"] : []),
      ],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      frameAncestors: ["'none'"]
    }
  }
}));

const globalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  skip: (req) => req.path === '/health' || req.path === '/v1/health',
});
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });
const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50 });
const feedLimiter = rateLimit({ windowMs: 1 * 60 * 1000, max: 300 });

app.use('/api', globalApiLimiter);
app.use(['/api/auth/login', '/api/v1/auth/login', '/api/auth/register', '/api/v1/auth/register'], authLimiter);
app.use(['/api/posts/upload', '/api/v1/posts/upload'], uploadLimiter);
app.use(['/api/posts/feed', '/api/v1/posts/feed'], feedLimiter);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(mongoSanitize());
app.use(cookieParser());
app.use(hpp());
app.use(xss());

const { checkMaintenance } = require('./middleware/maintenanceMiddleware');

app.use(requestLogger);
app.use('/uploads', (req, res, next) => {
  res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
}, express.static(path.join(__dirname, 'uploads')));
app.get(['/health', '/api/health', '/api/v1/health'], (req, res) => {
  const mem = process.memoryUsage();
  const isDbConnected = mongoose.connection.readyState === 1;
  const dbStatusMap = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' };
  const dbStatus = dbStatusMap[mongoose.connection.readyState] || 'unknown';
  return res.status(isDbConnected ? 200 : 503).json({
    status: isDbConnected ? 'healthy' : 'degraded',
    platform: 'SocialVerse ∞ — Beyond Social',
    version: '2.0.0-PROD',
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      status: dbStatus,
      name: mongoose.connection.name || 'socialverse_db'
    },
    system: {
      nodeVersion: process.version,
      memoryHeapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
      memoryRssMB: Math.round(mem.rss / 1024 / 1024),
    }
  });
});

// DB readiness gate: return 503 instead of Mongoose buffer-timeout 401/500 while cold-starting
app.use(['/api', '/api/v1'], (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      message: 'Service warming up, please retry in a moment.',
    });
  }
  return next();
});

app.use(checkMaintenance);

// --- DATABASE ---
const connectDatabase = require('./config/db');
connectDatabase().catch((err) => {
  logger.error(`Database initialization failure: ${err?.message || err}`);
});

// --- HARDENED SOCKET.IO & REDIS ---
const io = new Server(server, {
  cors: {
    origin: function (origin, callback) {
      if (isOriginAllowed(origin)) return callback(null, true);
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  },
  path: '/socket.io',
  pingTimeout: 20000,
  pingInterval: 25000,
  maxHttpBufferSize: 1e6,
});

if (config.REDIS_URL) {
  (async () => {
    try {
      const formatRedisErr = (err) => {
        if (!err) return 'Unknown error';
        if (err.message) return err.message;
        if (Array.isArray(err.errors) && err.errors.length > 0) {
          return err.errors.map((e) => e?.message || e?.code || String(e)).join('; ');
        }
        return err.code || String(err);
      };
      const redisOptions = {
        url: config.REDIS_URL,
        socket: {
          reconnectStrategy: (retries) => Math.min(retries * 2000, 30000),
        },
      };
      const pubClient = createClient(redisOptions);
      const subClient = pubClient.duplicate();

      pubClient.on('error', (err) => logger.warn(`Redis Pub Error: ${formatRedisErr(err)}`));
      subClient.on('error', (err) => logger.warn(`Redis Sub Error: ${formatRedisErr(err)}`));

      await Promise.all([pubClient.connect(), subClient.connect()]);

      io.adapter(createAdapter(pubClient, subClient));
      logger.info('Redis Adapter Connected');
    } catch(err) {
      logger.warn(`Redis adapter disabled: ${err?.message || err?.code || String(err)}`);
    }
  })();
}

global.io = io;
app.set('io', io);
socketService(io);

// Mediasoup WebRTC Router initialization (graceful fallback if native binary unavailable)
const { initializeMediasoup } = require('./services/mediasoup');
initializeMediasoup().catch((err) => logger.warn(`Mediasoup initialization notice: ${err.message}`));

// --- BACKGROUND CRON WORKERS ---
require('./cron/storyCleanup');
require('./cron/publish');

// --- ROUTES MANAGEMENT ---
const apiRouter = express.Router();

// Individual Decoupled Sub-route Module Registration
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const appsRoutes = require('./routes/apps');
const callsRoutes = require('./routes/calls');
const chatRoutes = require('./routes/chat');
const commentsRoutes = require('./routes/comments');
const conversationsRoutes = require('./routes/conversations');
const extraRoutes = require('./routes/extra');
const followSuggestRoutes = require('./routes/followSuggest');
const integrationsRoutes = require('./routes/integrations');
const liveRoutes = require('./routes/live');
const marketplaceRoutes = require('./routes/marketplace');
const moderationRoutes = require('./routes/moderation');
const notificationsRoutes = require('./routes/notifications');
const payoutsRoutes = require('./routes/payouts');
const pollsRoutes = require('./routes/polls');
const postsRoutes = require('./routes/posts');
const proxyRoutes = require('./routes/proxy');
const reelsRoutes = require('./routes/reels');
const reportsRoutes = require('./routes/reports');
const searchRoutes = require('./routes/search'); 
const shopRoutes = require('./routes/shop');
const socialRoutes = require('./routes/social');
const storiesRoutes = require('./routes/stories'); 
const tagsRoutes = require('./routes/tags');
const translateRoutes = require('./routes/translate');
const usersRoutes = require('./routes/users'); 
const walletRoutes = require('./routes/wallet');
const spacesRoutes = require('./routes/spaces');
const eventsRoutes = require('./routes/events');
const gamesRoutes = require('./routes/games');
const groupsRoutes = require('./routes/groups');
const collectionsRoutes = require('./routes/collections');
const appealsRoutes = require('./routes/appeals');
const featuresRoutes = require('./routes/features');
const subscriptionsRoutes = require('./routes/subscriptions');
const idempotencyMiddleware = require('./middleware/idempotency');
const openApiSpec = require('./docs/openapi.json');

// Mount Sub-routers on top of the API root router topology
apiRouter.use(idempotencyMiddleware);
apiRouter.use('/collections', collectionsRoutes);
apiRouter.use('/appeals', appealsRoutes);
apiRouter.use('/features', featuresRoutes);
apiRouter.use('/subscriptions', subscriptionsRoutes);
apiRouter.get('/docs.json', (req, res) => res.json(openApiSpec));
apiRouter.get('/docs', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const endpoints = Object.entries(openApiSpec.paths || {})
    .map(([p, methods]) =>
      Object.entries(methods)
        .map(([m, meta]) => `<li><code>${m.toUpperCase()}</code> <strong>${p}</strong>: ${meta.summary || ''}</li>`)
        .join('')
    )
    .join('');
  res.send(`<!doctype html><html><head><meta charset="utf-8"><title>${openApiSpec.info.title} Docs</title><style>body{font-family:'Plus Jakarta Sans',system-ui,sans-serif;background:#0d0a0c;color:#efe7dc;max-width:920px;margin:2rem auto;padding:0 1rem}code{background:#1a1518;border:1px solid rgba(201,206,214,0.14);padding:2px 6px;border-radius:4px;color:#c9957a}li{margin:8px 0}a{color:#c9957a}</style></head><body><h1>${openApiSpec.info.title} v${openApiSpec.info.version}</h1><p>${openApiSpec.info.description} (<a href="./docs.json">Download OpenAPI JSON</a>)</p><ul>${endpoints}</ul></body></html>`);
});
apiRouter.use('/spaces', spacesRoutes);
apiRouter.use('/events', eventsRoutes);
apiRouter.use('/games', gamesRoutes);
apiRouter.use('/groups', groupsRoutes);
apiRouter.use('/auth', authRoutes);
apiRouter.use('/admin', adminRoutes);
apiRouter.use('/apps', appsRoutes);
apiRouter.use('/calls', callsRoutes);
apiRouter.use('/chat', chatRoutes);
apiRouter.use('/comments', commentsRoutes);
apiRouter.use('/conversations', conversationsRoutes);
apiRouter.use('/extra', extraRoutes);
apiRouter.use('/follow-suggest', followSuggestRoutes);
apiRouter.use('/integrations', integrationsRoutes);
apiRouter.use('/live', liveRoutes);
apiRouter.use('/market', marketplaceRoutes);
apiRouter.use('/marketplace', marketplaceRoutes);
apiRouter.use('/moderation', moderationRoutes);
apiRouter.use('/notifications', notificationsRoutes);
apiRouter.use('/payouts', payoutsRoutes);
apiRouter.use('/polls', pollsRoutes);
apiRouter.use('/posts', postsRoutes);
apiRouter.use('/proxy', proxyRoutes);
apiRouter.use('/reels', reelsRoutes);
apiRouter.use('/report', reportsRoutes);
apiRouter.use('/reports', reportsRoutes);
apiRouter.use('/search', searchRoutes);
apiRouter.use('/shop', shopRoutes);
apiRouter.use('/social', socialRoutes);
apiRouter.use('/stories', storiesRoutes);
apiRouter.use('/tags', tagsRoutes);
apiRouter.use('/translate', translateRoutes);
apiRouter.use('/users', usersRoutes);
apiRouter.use('/wallet', walletRoutes);

// Mount the integrated route cluster onto both /api/v1 and /api for seamless backwards compatibility
app.use('/api/v1', apiRouter);
app.use('/api', apiRouter);

// --- DYNAMIC SSR OPENGRAPH PREVIEWS FOR SOCIAL CRAWLERS ---
const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

app.get(['/post/:id', '/reels/:id'], async (req, res, next) => {
  const userAgent = req.headers['user-agent'] || '';
  const isBot = /facebookexternalhit|Twitterbot|WhatsApp|TelegramBot|Slackbot|LinkedInBot|Discordbot/i.test(userAgent);
  if (!isBot) return next();

  try {
    const Post = require('./models/Post');
    const post = await Post.findById(req.params.id).populate('user', 'name avatar username privateProfile');
    if (
      post &&
      !post.isDraft &&
      !post.isArchived &&
      !post.isFlagged &&
      post.visibility === 'public' &&
      !post.user?.privateProfile &&
      !post.isPaywalled
    ) {
      const title = escapeHtml(`${post.user?.name || 'Creator'} on SocialVerse ∞`);
      const desc = escapeHtml((post.content || post.caption || 'Beyond Social Networking').slice(0, 160));
      const rawImg = post.mediaUrl || post.images?.[0] || post.thumbnail || 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=1200';
      const img = escapeHtml(rawImg);
      return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${desc}" />
  <meta property="og:image" content="${img}" />
  <meta property="og:type" content="article" />
  <meta property="og:site_name" content="SocialVerse ∞" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${desc}" />
  <meta name="twitter:image" content="${img}" />
</head>
<body style="background:#04070D;color:#FFF;font-family:sans-serif;padding:40px;text-align:center;">
  <h2>${title}</h2>
  <p>${desc}</p>
  <img src="${img}" style="max-width:90%;border-radius:16px;margin-top:20px;" />
</body>
</html>`);
    }
  } catch (_) {}
  next();
});

// --- FRONTEND STATIC ASSETS & SPA ROUTING ---
const frontendDistPath = path.resolve(__dirname, '../frontend/dist');
const altFrontendDistPath = path.resolve(__dirname, 'frontend/dist');
const effectiveDistPath = fs.existsSync(frontendDistPath)
  ? frontendDistPath
  : (fs.existsSync(altFrontendDistPath) ? altFrontendDistPath : null);

if (effectiveDistPath) {
  app.use(express.static(effectiveDistPath));
  app.get('*', (req, res, next) => {
    if (req.originalUrl.startsWith('/api') || req.originalUrl.startsWith('/socket.io') || req.originalUrl.startsWith('/uploads')) {
      return next(new AppError(`Can't find ${req.originalUrl} on this backend topography!`, 404));
    }
    res.sendFile(path.join(effectiveDistPath, 'index.html'));
  });
} else {
  // Fallback for unhandled endpoints / Global 404 handler within route pathing
  app.all('*', (req, res, next) => {
    next(new AppError(`Can't find ${req.originalUrl} on this backend topography!`, 404));
  });
}

// --- GLOBAL RUNTIME ERROR HANDLING TRAP ---
app.use(errorHandler);

// --- START SERVER ---
const PORT = config.PORT;

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    logger.error(`Port ${PORT} is already in use. Please terminate the conflicting process or change PORT in .env.`);
  } else {
    logger.error(`Server error: ${err.message}`);
  }
  process.exit(1);
});

server.listen(PORT, () => {
  logger.info(`SERVER RUNNING ON PORT ${PORT} | MODE: ${config.NODE_ENV}`);
});

// --- GRACEFUL SHUTDOWN SIGNAL HANDLERS ---
process.on('SIGTERM', async () => {
  logger.warn('SIGTERM RECEIVED');
  await gracefulShutdown(0);
});

process.on('SIGINT', async () => {
  logger.warn('SIGINT RECEIVED');
  await gracefulShutdown(0);
});