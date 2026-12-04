const User = require('../models/User');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { sendOtpEmail } = require('../utils/email');
const asyncHandler = require('../utils/asyncHandler');
const { OAuth2Client } = require('google-auth-library');
const config = require('../config/env');

const googleOAuthClient = process.env.GOOGLE_CLIENT_ID
  ? new OAuth2Client(process.env.GOOGLE_CLIENT_ID)
  : null;

const generateSecureOTP = () => crypto.randomInt(100000, 1000000).toString();

const normalizeEmail = (email) => String(email || '').trim().toLowerCase();

const hashText = (value) =>
  crypto.createHash('sha256').update(String(value)).digest('hex');

const getFingerprint = (req) => {
  const deviceId = String(req.headers['x-device-id'] || '').trim();
  const ua = String(req.headers['user-agent'] || '');
  // Avoid brittle full-UA version matching across minor browser auto-updates
  const uaFamily = /Mobile|Android|iPhone|iPad/i.test(ua) ? 'mobile' : 'desktop';
  return hashText(deviceId ? `dev:${deviceId}` : `ua:${uaFamily}`);
};

const getCookieSameSite = () => {
  if (config.NODE_ENV !== 'production') return 'lax';
  return process.env.COOKIE_SAMESITE || 'lax';
};

const clearAuthCookie = (res) => {
  res.clearCookie('jwt', {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: getCookieSameSite(),
    path: '/',
  });
};

const sanitizeUser = (user) => {
  const obj = user?.toObject ? user.toObject() : { ...(user || {}) };

  delete obj.password;
  delete obj.refreshToken;
  delete obj.refreshTokens;
  delete obj.previousRefreshTokens;
  delete obj.tempOtp;
  delete obj.resetOtp;
  delete obj.resetOtpExpires;
  delete obj.otpAttempts;
  delete obj.otpLockedUntil;
  delete obj.registrationIp;
  delete obj.__v;

  return obj;
};

const ensureWallet = (user) => {
  if (!user.wallet) {
    user.wallet = { balance: 0, totalReceived: 0, totalSent: 0 };
  }
  if (typeof user.wallet.balance !== 'number') user.wallet.balance = 0;
  if (typeof user.wallet.totalReceived !== 'number') user.wallet.totalReceived = 0;
  if (typeof user.wallet.totalSent !== 'number') user.wallet.totalSent = 0;
};

const generateUsername = (name) => {
  const base = String(name || 'user')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toLowerCase()
    .slice(0, 16);

  const suffix = crypto.randomInt(1000, 9999);
  return `${base || 'user'}${suffix}`;
};

const createTokensAndSetCookie = async (user, req, res, replacedHashedToken = null) => {
  const fingerprint = getFingerprint(req);

  const accessToken = jwt.sign(
    { id: user._id, fp: fingerprint },
    config.JWT_SECRET,
    { expiresIn: '15m' }
  );

  const refreshToken = jwt.sign(
    { id: user._id, fp: fingerprint, jti: crypto.randomBytes(8).toString('hex') },
    config.JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );

  const hashedNew = hashText(refreshToken);
  const existingTokens = Array.isArray(user.refreshTokens) ? user.refreshTokens : [];
  const filtered = replacedHashedToken
    ? existingTokens.filter((t) => t !== replacedHashedToken)
    : existingTokens;
  user.refreshTokens = [...filtered, hashedNew].slice(-10);
  user.refreshToken = hashedNew;

  const nowMs = Date.now();
  const prevEntries = (Array.isArray(user.previousRefreshTokens) ? user.previousRefreshTokens : [])
    .filter(
      (entry) =>
        entry?.hash &&
        entry.hash !== replacedHashedToken &&
        entry?.expiresAt &&
        new Date(entry.expiresAt).getTime() > nowMs
    )
    .slice(-5);
  if (replacedHashedToken) {
    prevEntries.push({ hash: replacedHashedToken, expiresAt: new Date(nowMs + 30 * 1000) });
  }
  user.previousRefreshTokens = prevEntries;
  await user.save({ validateBeforeSave: false });

  res.cookie('jwt', refreshToken, {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: getCookieSameSite(),
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return { accessToken, refreshToken };
};

// 1) REGISTER
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, referralCode } = req.body;

  const normalizedEmail = normalizeEmail(email);
  const safeName = String(name || '').trim();

  if (!safeName || !normalizedEmail || !password) {
    return res.status(400).json({
      success: false,
      message: 'Name, email, and password are required',
    });
  }

  const existingUser = await User.findOne({ email: normalizedEmail }).setOptions({
    includeDeleted: true,
  });

  if (existingUser) {
    if (existingUser.isDeleted) {
      return res.status(400).json({
        success: false,
        message: 'This email belongs to a deactivated account. Contact support to reactivate it.',
      });
    }

    return res.status(400).json({
      success: false,
      message: 'Email already registered',
    });
  }

  let referrer = null;
  if (referralCode) {
    referrer = await User.findOne({ referralCode, isDeleted: { $ne: true }, role: { $ne: 'banned' } }).select('+registrationIp');
  }

  const DISPOSABLE_DOMAINS = new Set([
    'mailinator.com', 'guerrillamail.com', 'temp-mail.org', '10minutemail.com',
    'yopmail.com', 'trashmail.com', 'throwawaymail.com', 'fakeinbox.com', 'sharklasers.com'
  ]);
  const emailDomain = normalizedEmail.split('@')[1] || '';
  if (DISPOSABLE_DOMAINS.has(emailDomain)) {
    return res.status(400).json({
      success: false,
      message: 'Please register with a valid personal or work email address.',
    });
  }

  const otp = generateSecureOTP();
  const otpHash = await bcrypt.hash(otp, 10);

  let chosenUsername = generateUsername(safeName);
  if (req.body.username) {
    const customUser = String(req.body.username).trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    if (customUser.length >= 3) {
      const isTaken = await User.exists({ username: customUser });
      if (!isTaken) chosenUsername = customUser;
    }
  }
  while (await User.exists({ username: chosenUsername })) {
    chosenUsername = generateUsername(safeName);
  }

  const user = await User.create({
    name: safeName,
    email: normalizedEmail,
    username: chosenUsername,
    password,
    isVerified: false,
    referredBy: referrer ? referrer._id : null,
    registrationIp: req.ip || '',
    wallet: { balance: 0, totalReceived: 0, totalSent: 0 },
    referralBonusGiven: false,
    tempOtp: otpHash,
    resetOtpExpires: Date.now() + 15 * 60 * 1000,
  });

  const emailSent = await sendOtpEmail(normalizedEmail, otp, 'Verify your account', 'verify');

  if (!emailSent && config.NODE_ENV === 'production') {
    await User.findByIdAndDelete(user._id);
    return res.status(500).json({
      success: false,
      message: 'Failed to send verification email. Please try again later.',
    });
  }

  if (config.NODE_ENV === 'development') {
    console.log(`[DEV] Register OTP for ${normalizedEmail}: ${otp}`);
  }

  return res.status(201).json({
    success: true,
    message: 'OTP sent to email.',
    data: { email: user.email },
  });
});

// 2) LOGIN
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = normalizeEmail(email);

  const user = await User.findOne({
    email: normalizedEmail,
    isDeleted: { $ne: true },
  }).select('+password +is2FAEnabled +tempOtp +resetOtpExpires +refreshToken +refreshTokens +wallet +referralBonusGiven +referredBy');

  if (!user || !user.password) {
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  const passwordOk = await bcrypt.compare(String(password || ''), user.password);
  if (!passwordOk) {
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }

  if (user.role === 'banned' || user.isBanned) {
    return res.status(403).json({ success: false, message: 'Account has been banned' });
  }

  if (!user.isVerified) {
    return res.status(403).json({
      success: false,
      message: 'Please verify your email before logging in.',
      data: { requiresVerification: true, email: user.email },
    });
  }

  if (user.is2FAEnabled) {
    const otp = generateSecureOTP();
    user.tempOtp = await bcrypt.hash(otp, 10);
    user.resetOtpExpires = Date.now() + 10 * 60 * 1000;
    await user.save({ validateBeforeSave: false });

    const emailSent = await sendOtpEmail(user.email, otp, '2FA Verification Code', '2fa');

    if (!emailSent && config.NODE_ENV === 'production') {
      return res.status(500).json({ success: false, message: 'Failed to send 2FA code' });
    }

    if (config.NODE_ENV === 'development') {
      console.log(`[DEV] 2FA OTP for ${normalizedEmail}: ${otp}`);
    }

    return res.json({
      success: true,
      message: 'OTP sent to email',
      data: { requires2FA: true, email: user.email },
    });
  }

  const { accessToken } = await createTokensAndSetCookie(user, req, res);

  return res.json({
    success: true,
    data: {
      token: accessToken,
      user: sanitizeUser(user),
    },
  });
});

// 3) VERIFY OTP
exports.verifyOtp = asyncHandler(async (req, res) => {
  const { email, otp } = req.body;
  const normalizedEmail = normalizeEmail(email);

  const user = await User.findOne({
    email: normalizedEmail,
    isDeleted: { $ne: true },
    role: { $ne: 'banned' },
  }).select('+tempOtp +resetOtpExpires +otpAttempts +otpLockedUntil +refreshTokens +wallet +referralBonusGiven +referredBy +registrationIp');

  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  if (user.otpLockedUntil && Number(user.otpLockedUntil) > Date.now()) {
    return res.status(429).json({
      success: false,
      message: 'Too many failed OTP attempts. Please try again in 15 minutes.',
    });
  }

  if (!user.tempOtp || !user.resetOtpExpires) {
    return res.status(400).json({ success: false, message: 'No pending OTP verification' });
  }

  if (Number(user.resetOtpExpires) < Date.now()) {
    return res.status(400).json({ success: false, message: 'OTP expired' });
  }

  const otpStr = String(otp || '').trim();
  if (!/^\d{6}$/.test(otpStr)) {
    return res.status(400).json({ success: false, message: 'Invalid OTP format' });
  }

  const isMatch = await bcrypt.compare(otpStr, user.tempOtp);
  if (!isMatch) {
    const attempts = (user.otpAttempts || 0) + 1;
    user.otpAttempts = attempts;
    if (attempts >= 5) {
      user.otpLockedUntil = new Date(Date.now() + 15 * 60 * 1000);
      user.otpAttempts = 0;
    }
    await user.save({ validateBeforeSave: false });
    return res.status(400).json({ success: false, message: 'Invalid OTP' });
  }

  user.isVerified = true;
  user.tempOtp = undefined;
  user.resetOtpExpires = undefined;
  user.otpAttempts = 0;
  user.otpLockedUntil = undefined;

  ensureWallet(user);

  if (!user.referralBonusGiven) {
    user.referralBonusGiven = true;
    const Transaction = require('../models/Transaction');

    if (user.referredBy) {
      const referrer = await User.findById(user.referredBy).select('+wallet +registrationIp');
      const sameIpFarm = Boolean(
        referrer?.registrationIp &&
        user.registrationIp &&
        referrer.registrationIp === user.registrationIp
      );
      if (referrer && !sameIpFarm) {
        ensureWallet(referrer);
        referrer.wallet.balance += 50;
        referrer.wallet.promoBalance += 50;
        referrer.wallet.totalReceived += 50;
        await referrer.save({ validateBeforeSave: false });

        user.wallet.balance += 50;
        user.wallet.promoBalance += 50;
        user.wallet.totalReceived += 50;

        await Transaction.create([
          {
            user: referrer._id,
            type: 'credit',
            amount: 50,
            description: `Referral bonus for inviting @${user.username}`,
            idempotencyKey: `referral:${user._id}:referrer`,
          },
          {
            user: user._id,
            type: 'credit',
            amount: 50,
            description: `Referral signup bonus via @${referrer.username}`,
            idempotencyKey: `referral:${user._id}:welcome`,
          }
        ]).catch(() => {});
      }
    } else {
      user.wallet.balance += 10;
      user.wallet.promoBalance += 10;
      user.wallet.totalReceived += 10;
      await Transaction.create({
        user: user._id,
        type: 'credit',
        amount: 10,
        description: 'Welcome verification bonus',
        idempotencyKey: `welcome:${user._id}`,
      }).catch(() => {});
    }
  }

  await user.save({ validateBeforeSave: false });

  const { accessToken } = await createTokensAndSetCookie(user, req, res);

  return res.json({
    success: true,
    data: {
      token: accessToken,
      user: sanitizeUser(user),
    },
  });
});

// 3b) RESEND VERIFICATION OTP
exports.resendOtp = asyncHandler(async (req, res) => {
  const normalizedEmail = normalizeEmail(req.body.email);
  const user = await User.findOne({ email: normalizedEmail, isDeleted: { $ne: true } })
    .select('+tempOtp +resetOtpExpires +otpAttempts +otpLockedUntil');

  if (!user) {
    return res.json({ success: true, message: 'If an unverified account exists, a new OTP has been sent.' });
  }
  if (user.isVerified) {
    return res.status(400).json({ success: false, message: 'Account is already verified. Please log in.' });
  }
  if (user.otpLockedUntil && Number(user.otpLockedUntil) > Date.now()) {
    return res.status(429).json({ success: false, message: 'Too many OTP attempts. Please try again later.' });
  }

  // Enforce 60-second cooldown between OTP resends (resetOtpExpires is issued for +15m)
  const expiresMs = user.resetOtpExpires ? Number(new Date(user.resetOtpExpires).getTime()) : 0;
  const issuedAtMs = expiresMs - 15 * 60 * 1000;
  if (issuedAtMs > 0 && Date.now() - issuedAtMs < 60 * 1000) {
    const waitSec = Math.ceil((60 * 1000 - (Date.now() - issuedAtMs)) / 1000);
    return res.status(429).json({ success: false, message: `Please wait ${waitSec}s before requesting another code.` });
  }

  const otp = generateSecureOTP();
  user.tempOtp = await bcrypt.hash(otp, 10);
  user.resetOtpExpires = Date.now() + 15 * 60 * 1000;
  user.otpAttempts = 0;
  await user.save({ validateBeforeSave: false });

  const emailSent = await sendOtpEmail(normalizedEmail, otp, 'Verify your account', 'verify');
  if (!emailSent && config.NODE_ENV === 'production') {
    return res.status(500).json({ success: false, message: 'Failed to resend verification email' });
  }
  if (config.NODE_ENV === 'development') {
    console.log(`[DEV] Resent OTP for ${normalizedEmail}: ${otp}`);
  }

  return res.json({ success: true, message: 'A new verification code has been sent to your email.' });
});

// 4) GOOGLE LOGIN
exports.googleLogin = asyncHandler(async (req, res) => {
  const { token } = req.body;

  if (!token || typeof token !== 'string') {
    return res.status(400).json({ success: false, message: 'No token provided' });
  }

  const expectedClientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || '';
  if (!expectedClientId) {
    return res.status(503).json({
      success: false,
      message: 'Google authentication is not configured on the server',
    });
  }

  let payload;
  try {
    if (token.split('.').length === 3 && googleOAuthClient) {
      // Verify signed Google ID Token (JWT) with strict audience validation
      const ticket = await googleOAuthClient.verifyIdToken({
        idToken: token,
        audience: expectedClientId,
      });
      payload = ticket.getPayload();
    } else {
      // Verify OAuth2 access token audience via Google tokeninfo before fetching profile
      const tokenInfoRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (!tokenInfoRes.ok) {
        return res.status(401).json({ success: false, message: 'Invalid or expired Google token' });
      }
      const tokenInfo = await tokenInfoRes.json();
      if (tokenInfo.aud !== expectedClientId && tokenInfo.azp !== expectedClientId) {
        return res.status(401).json({ success: false, message: 'Google token audience mismatch' });
      }

      const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) {
        return res.status(401).json({ success: false, message: 'Invalid or expired Google access token' });
      }
      payload = await response.json();
    }
  } catch (error) {
    return res.status(401).json({ success: false, message: 'Failed to verify Google token' });
  }

  if (!payload || payload.email_verified !== true) {
    return res.status(401).json({ success: false, message: 'Google email is not verified' });
  }

  const normalizedEmail = normalizeEmail(payload.email);
  const name = String(payload.name || '').trim();
  const picture = payload.picture || '';
  const googleId = payload.sub || '';

  if (!normalizedEmail || !name) {
    return res.status(401).json({ success: false, message: 'Google account data is incomplete' });
  }

  let user = await User.findOne({
    email: normalizedEmail,
    isDeleted: { $ne: true },
  }).select('+wallet +refreshToken +refreshTokens');

  if (!user) {
    user = await User.create({
      name,
      email: normalizedEmail,
      username: generateUsername(name),
      googleId,
      avatar: picture,
      isVerified: true,
      registrationIp: req.ip || '',
      wallet: { balance: 20, promoBalance: 20, earnedBalance: 0, totalReceived: 20, totalSent: 0 },
      referralBonusGiven: true,
    });
  } else {
    if (user.role === 'banned' || user.isBanned) {
      return res.status(403).json({ success: false, message: 'Account has been banned' });
    }

    // Security: if an attacker squatted this email unverified with a password, clear the unverified password
    if (!user.isVerified) {
      user.password = undefined;
      user.tempOtp = undefined;
      user.resetOtpExpires = undefined;
      user.isVerified = true;
    }

    if (user.googleId && googleId && user.googleId !== googleId) {
      return res.status(409).json({
        success: false,
        message: 'Google account mismatch for this email address',
      });
    }

    if (!user.googleId && googleId) {
      user.googleId = googleId;
    }

    if (!user.avatar && !user.avatarCleared && picture) {
      user.avatar = picture;
    }

    ensureWallet(user);
    await user.save({ validateBeforeSave: false });
  }

  if (user.role === 'banned' || user.isBanned) {
    return res.status(403).json({ success: false, message: 'Account has been banned' });
  }

  const { accessToken } = await createTokensAndSetCookie(user, req, res);

  return res.json({
    success: true,
    data: {
      token: accessToken,
      user: sanitizeUser(user),
    },
  });
});

// 5) REFRESH TOKEN
exports.refresh = asyncHandler(async (req, res) => {
  const origin = req.headers.origin;
  if (origin && config.NODE_ENV === 'production') {
    const allowed = [
      'https://ultimate-social-app.vercel.app',
      'https://ultimate-social-app.onrender.com',
      'https://social-app-backend-9m6k.onrender.com',
      ...(Array.isArray(config.ALLOWED_ORIGINS) ? config.ALLOWED_ORIGINS : []),
    ];
    const isVercelProject = /^https:\/\/ultimate-social-app(-[a-z0-9-]+)?\.vercel\.app$/i.test(origin);
    if (!allowed.includes(origin) && !isVercelProject) {
      return res.status(403).json({ success: false, message: 'Cross-origin refresh rejected' });
    }
  }

  const refreshToken = req.cookies?.refreshToken || req.cookies?.jwt || req.body?.refreshToken || req.headers['x-refresh-token'];

  if (!refreshToken) {
    return res.status(401).json({ success: false, message: 'No token provided' });
  }

  let decoded;
  try {
    decoded = jwt.verify(refreshToken, config.JWT_REFRESH_SECRET);
  } catch (error) {
    clearAuthCookie(res);
    return res.status(403).json({ success: false, message: 'Token expired or invalid signature' });
  }

  const reqFingerprint = getFingerprint(req);
  if (decoded.fp && reqFingerprint && decoded.fp !== reqFingerprint) {
    clearAuthCookie(res);
    return res.status(403).json({ success: false, message: 'Device fingerprint mismatch' });
  }

  const user = await User.findById(decoded.id).select('+refreshToken +refreshTokens +previousRefreshTokens +isDeleted +isBanned +wallet');

  if (!user || user.isDeleted || user.role === 'banned' || user.isBanned) {
    clearAuthCookie(res);
    return res.status(403).json({ success: false, message: 'User invalid' });
  }

  const hashedToken = hashText(refreshToken);
  const storedTokens = Array.isArray(user.refreshTokens) ? user.refreshTokens : [];
  const isTokenValid = (user.refreshToken === hashedToken) || storedTokens.includes(hashedToken);

  if (!isTokenValid) {
    // 30-second rotation grace window for concurrent tabs or burst 401 retries
    const nowMs = Date.now();
    const graceMatch = (Array.isArray(user.previousRefreshTokens) ? user.previousRefreshTokens : [])
      .some((entry) => entry?.hash === hashedToken && entry?.expiresAt && new Date(entry.expiresAt).getTime() > nowMs);

    if (graceMatch) {
      const graceAccessToken = jwt.sign(
        { id: user._id, fp: reqFingerprint },
        config.JWT_SECRET,
        { expiresIn: '15m' }
      );
      return res.json({
        success: true,
        data: { token: graceAccessToken },
      });
    }

    clearAuthCookie(res);
    return res.status(403).json({ success: false, message: 'Invalid or revoked refresh token' });
  }

  const { accessToken } = await createTokensAndSetCookie(user, req, res, hashedToken);

  return res.json({
    success: true,
    data: {
      token: accessToken,
    },
  });
});

// 6) LOGOUT
exports.logout = asyncHandler(async (req, res) => {
  clearAuthCookie(res);

  // Blacklist active access token in Redis so it cannot be reused until 15m expiry
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const activeToken = authHeader.split(' ')[1];
    if (activeToken) {
      try {
        const redisClient = require('../config/redis');
        await redisClient.setEx(`blacklist:${activeToken}`, '1', 900);
      } catch (_) {}
    }
  }

  const rawToken = req.cookies?.jwt || req.body?.refreshToken || req.headers['x-refresh-token'];
  const hashed = rawToken ? hashText(rawToken) : null;
  if (req.user?._id) {
    if (hashed) {
      await User.findByIdAndUpdate(req.user._id, {
        $pull: { refreshTokens: hashed },
      });
      await User.updateOne(
        { _id: req.user._id, refreshToken: hashed },
        { $set: { refreshToken: null } }
      );
    } else {
      await User.findByIdAndUpdate(req.user._id, { refreshToken: null, refreshTokens: [], previousRefreshTokens: [] });
    }
  } else if (hashed) {
    await User.updateMany(
      { refreshTokens: hashed },
      { $pull: { refreshTokens: hashed } }
    );
    await User.updateOne(
      { refreshToken: hashed },
      { $set: { refreshToken: null } }
    );
  }

  return res.json({ success: true, message: 'Logged out' });
});

// 7) REQUEST PASSWORD RESET
exports.requestPasswordReset = asyncHandler(async (req, res) => {
  const { email } = req.body;
  const normalizedEmail = normalizeEmail(email);

  const user = await User.findOne({
    email: normalizedEmail,
    isDeleted: { $ne: true },
  });

  if (!user) {
    // Anti-enumeration: identical response regardless of whether account exists
    return res.json({ success: true, message: 'If an account exists for that email, a reset code has been sent.' });
  }

  const otp = generateSecureOTP();
  user.resetOtp = await bcrypt.hash(otp, 10);
  user.resetOtpExpires = Date.now() + 10 * 60 * 1000;
  user.otpAttempts = 0;
  user.otpLockedUntil = undefined;
  await user.save({ validateBeforeSave: false });

  const emailSent = await sendOtpEmail(normalizedEmail, otp, 'Password Reset Code', 'reset');

  if (!emailSent && config.NODE_ENV === 'production') {
    return res.status(500).json({ success: false, message: 'Failed to send reset email' });
  }

  if (config.NODE_ENV === 'development') {
    console.log(`[DEV] Reset OTP for ${normalizedEmail}: ${otp}`);
  }

  return res.json({ success: true, message: 'If an account exists for that email, a reset code has been sent.' });
});

// 8) RESET PASSWORD
exports.resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword } = req.body;
  const normalizedEmail = normalizeEmail(email);

  const user = await User.findOne({
    email: normalizedEmail,
    isDeleted: { $ne: true },
    role: { $ne: 'banned' },
    resetOtpExpires: { $gt: Date.now() },
  }).select('+resetOtp +otpAttempts +otpLockedUntil +refreshToken +refreshTokens');

  if (!user || !user.resetOtp) {
    return res.status(400).json({ success: false, message: 'Invalid or expired code' });
  }

  if (user.otpLockedUntil && Number(user.otpLockedUntil) > Date.now()) {
    return res.status(429).json({
      success: false,
      message: 'Too many failed attempts. Please request a new reset code later.',
    });
  }

  const resetOtpStr = String(otp || '').trim();
  if (!/^\d{6}$/.test(resetOtpStr)) {
    return res.status(400).json({ success: false, message: 'Invalid code format' });
  }

  const isMatch = await bcrypt.compare(resetOtpStr, user.resetOtp);
  if (!isMatch) {
    const attempts = (user.otpAttempts || 0) + 1;
    user.otpAttempts = attempts;
    if (attempts >= 5) {
      user.otpLockedUntil = new Date(Date.now() + 15 * 60 * 1000);
      user.otpAttempts = 0;
    }
    await user.save({ validateBeforeSave: false });
    return res.status(400).json({ success: false, message: 'Invalid code' });
  }

  user.password = String(newPassword || '');
  user.resetOtp = undefined;
  user.resetOtpExpires = undefined;
  user.otpAttempts = 0;
  user.otpLockedUntil = undefined;
  user.refreshToken = null;
  user.refreshTokens = [];

  await user.save();
  clearAuthCookie(res);

  return res.json({ success: true, message: 'Password updated' });
});

// 9) LOGOUT ALL SESSIONS
exports.logoutAll = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (user) {
    user.refreshToken = null;
    user.refreshTokens = [];
    await user.save({ validateBeforeSave: false });
  }
  clearAuthCookie(res);
  return res.json({ success: true, message: 'All other sessions have been successfully revoked.' });
});

// 10) CHECK USERNAME AVAILABILITY
exports.checkUsername = asyncHandler(async (req, res) => {
  const raw = String(req.query.username || '').trim().toLowerCase();
  if (!raw || raw.length < 3) {
    return res.json({ success: true, available: false, message: 'Must be at least 3 characters' });
  }
  const clean = raw.replace(/[^a-z0-9_.]/g, '');
  const existing = await User.findOne({ username: clean });
  return res.json({ success: true, available: !existing, username: clean });
});