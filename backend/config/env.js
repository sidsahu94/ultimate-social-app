require('dotenv').config();

const csvToArray = (value, fallback = []) => {
  if (!value || typeof value !== 'string') return fallback;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

const crypto = require('crypto');
const isProd = process.env.NODE_ENV === 'production';

if (!isProd) {
  if (!process.env.JWT_SECRET) {
    console.warn('⚠️ DEV NOTICE: JWT_SECRET missing; generating ephemeral dev secret (sessions will reset on restart).');
    process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  }
  if (!process.env.JWT_REFRESH_SECRET && !process.env.REFRESH_SECRET) {
    console.warn('⚠️ DEV NOTICE: JWT_REFRESH_SECRET missing; generating ephemeral dev secret.');
    process.env.JWT_REFRESH_SECRET = crypto.randomBytes(32).toString('hex');
  }
}

const resolvedMongoUri = process.env.MONGO_URI || '';

const config = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: Number.parseInt(process.env.PORT || '5000', 10),

  MONGO_URI: resolvedMongoUri,
  JWT_SECRET: process.env.JWT_SECRET || '',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || process.env.REFRESH_SECRET || '',

  REDIS_URL: process.env.REDIS_URL || '',
  ALLOWED_ORIGINS: csvToArray(process.env.ALLOWED_ORIGINS, ['http://localhost:5173', 'https://ultimate-social-app.vercel.app']),

  CLOUDINARY: {
    CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
    API_KEY: process.env.CLOUDINARY_API_KEY || '',
    API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
  },

  EMAIL: {
    SERVICE: process.env.EMAIL_SERVICE || 'gmail',
    USER: process.env.EMAIL_USER || '',
    PASS: process.env.EMAIL_PASS || '',
    FROM: process.env.EMAIL_FROM || 'admin@socialapp.com',
  },

  VAPID: {
    PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY || '',
    PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY || '',
    EMAIL: process.env.VAPID_EMAIL || '',
  },
};

module.exports = config;
