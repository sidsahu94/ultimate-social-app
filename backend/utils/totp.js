// backend/utils/totp.js
const crypto = require('crypto');

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

const base32Encode = (buffer) => {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
};

const base32Decode = (input) => {
  const clean = String(input || '')
    .toUpperCase()
    .replace(/=+$/, '')
    .replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
};

exports.generateBase32Secret = (byteLength = 20) => {
  return base32Encode(crypto.randomBytes(byteLength));
};

const generateHotp = (secret, counter) => {
  const key = base32Decode(secret);
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
};

exports.generateTotpToken = (secret, stepOffset = 0, stepSeconds = 30) => {
  const counter = Math.floor(Date.now() / 1000 / stepSeconds) + stepOffset;
  return generateHotp(secret, counter);
};

exports.verifyTotpToken = (secret, token, window = 1) => {
  const clean = String(token || '').trim().replace(/\s+/g, '');
  if (!secret || !/^\d{6}$/.test(clean)) return false;

  const targetBuf = Buffer.from(clean);
  for (let offset = -window; offset <= window; offset += 1) {
    const candidate = exports.generateTotpToken(secret, offset);
    const candBuf = Buffer.from(candidate);
    if (candBuf.length === targetBuf.length && crypto.timingSafeEqual(candBuf, targetBuf)) {
      return true;
    }
  }
  return false;
};

exports.buildOtpAuthUri = (secret, email, issuer = 'SocialVerse') => {
  const label = encodeURIComponent(`${issuer}:${String(email || 'user')}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secret)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
};

exports.hashBackupCode = (code) => {
  const normalized = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return crypto.createHash('sha256').update(normalized).digest('hex');
};

exports.generateBackupCodes = (count = 8) => {
  const plainCodes = [];
  const hashedCodes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(4).toString('hex').toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    plainCodes.push(formatted);
    hashedCodes.push(exports.hashBackupCode(formatted));
  }
  return { plainCodes, hashedCodes };
};
