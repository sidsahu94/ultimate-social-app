// utils/multer.js
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const uploadsDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// Strict canonical MIME -> safe extension map (excludes HTML, SVG, JS, and active scripts)
const MIME_EXT_MAP = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
  'video/mp4': '.mp4',
  'video/quicktime': '.mov',
  'video/webm': '.webm',
  'audio/webm': '.webm',
  'audio/mpeg': '.mp3',
  'audio/mp3': '.mp3',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/mp4': '.m4a',
};

const ALLOWED_EXTENSIONS = new Set(Object.values(MIME_EXT_MAP).concat(['.jpeg']));

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const mime = String(file.mimetype || '').toLowerCase().split(';')[0].trim();
    const mappedExt = MIME_EXT_MAP[mime];
    const origExt = path.extname(file.originalname || '').toLowerCase();
    const safeExt = mappedExt || (ALLOWED_EXTENSIONS.has(origExt) ? origExt : '.bin');
    cb(null, unique + safeExt);
  },
});

const fileFilter = (req, file, cb) => {
  const mime = String(file.mimetype || '').toLowerCase().split(';')[0].trim();
  const origExt = path.extname(file.originalname || '').toLowerCase();

  // Require BOTH an allowed safe MIME type AND non-executable/safe extension (blocks .html/.svg/.js XSS)
  if (MIME_EXT_MAP[mime] && (!origExt || ALLOWED_EXTENSIONS.has(origExt))) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only safe image, video, and audio formats are allowed.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 },
});

// Defense-in-depth magic-byte verification for common image formats
upload.verifyImageMagicBytes = (filePath) => {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(12);
    fs.readSync(fd, buf, 0, 12, 0);
    fs.closeSync(fd);
    const hex = buf.toString('hex').toLowerCase();
    const isJpeg = hex.startsWith('ffd8ff');
    const isPng = hex.startsWith('89504e470d0a1a0a');
    const isGif = hex.startsWith('47494638');
    const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
    const isAvif = buf.slice(4, 8).toString('ascii') === 'ftyp';
    return isJpeg || isPng || isGif || isWebp || isAvif;
  } catch {
    return false;
  }
};

module.exports = upload;