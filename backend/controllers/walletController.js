// backend/controllers/walletController.js
const crypto = require('crypto');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { sendOtpEmail } = require('../utils/email');
const { debitSpendCoins, refundSpendDebit, creditEarnedCoins, startOptionalTransaction } = require('../utils/walletHelper');

const fail = (res, message, status = 400) => res.status(status).json({ success: false, message });

// In-memory fallback map if Redis is disconnected (for PIN reset OTPs)
const pinResetMemoryStore = new Map();

// --- 1. GET MY WALLET ---
exports.me = async (req, res) => {
  try {
    let me = await User.findById(req.user._id)
      .select('wallet lastAirdrop lastDailyBonus referralCode walletPin username')
      .lean();

    if (me && !me.referralCode) {
      const prefix = String(me.username || 'SV').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'SV';
      const generated = `${prefix}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      await User.updateOne({ _id: me._id, referralCode: { $in: [null, undefined, ''] } }, { $set: { referralCode: generated } });
      me.referralCode = generated;
    }

    const w = me?.wallet || {};
    const balance = Math.max(0, Number(w.balance || 0));
    const earnedBalance = Math.max(0, Math.min(balance, Number(w.earnedBalance || 0)));
    const promoBalance = Math.max(0, Number(w.promoBalance ?? (balance - earnedBalance)));

    res.json({
      ...w,
      balance,
      promoBalance,
      earnedBalance,
      withdrawableBalance: earnedBalance,
      lastAirdrop: me.lastAirdrop,
      lastDailyBonus: me.lastDailyBonus,
      referralCode: me.referralCode,
      hasPin: !!me.walletPin,
    });
  } catch (e) {
    console.error('Wallet Fetch Error:', e);
    res.status(500).json({ message: 'Server error fetching wallet' });
  }
};

// --- 2. SET WALLET PIN ---
const WEAK_PINS = new Set(['123456', '654321', '012345', '543210', '112233', '000000']);

const checkPinRateLimit = async (userId) => {
  try {
    const redisClient = require('../config/redis');
    const fails = Number(await redisClient.get(`pin_fail:${userId}`)) || 0;
    return fails >= 5;
  } catch (_) {
    return false;
  }
};

const recordPinFailure = async (userId) => {
  try {
    const redisClient = require('../config/redis');
    const cur = Number(await redisClient.get(`pin_fail:${userId}`)) || 0;
    await redisClient.setEx(`pin_fail:${userId}`, String(cur + 1), 900);
  } catch (_) {}
};

const clearPinFailure = async (userId) => {
  try {
    const redisClient = require('../config/redis');
    await redisClient.del(`pin_fail:${userId}`);
  } catch (_) {}
};

const isValidStrongPin = (pinStr) => {
  if (!/^\d{6}$/.test(pinStr)) return { ok: false, message: 'PIN must be exactly 6 numeric digits' };
  if (/^(\d)\1{5}$/.test(pinStr) || WEAK_PINS.has(pinStr)) {
    return { ok: false, message: 'PIN is too predictable. Please choose a stronger 6-digit PIN.' };
  }
  return { ok: true };
};

exports.setPin = async (req, res) => {
  try {
    const { pin, oldPin } = req.body;
    const pinStr = String(pin || '');
    const check = isValidStrongPin(pinStr);
    if (!check.ok) return fail(res, check.message);

    if (await checkPinRateLimit(req.user._id)) {
      return fail(res, 'Too many incorrect PIN attempts. Try again in 15 minutes.', 429);
    }

    const user = await User.findById(req.user._id).select('+walletPin');
    if (!user) return fail(res, 'User not found', 404);

    if (user.walletPin) {
      if (!oldPin) return fail(res, 'Please enter your current PIN to change it.', 403);
      const isMatch = await bcrypt.compare(String(oldPin), user.walletPin);
      if (!isMatch) {
        await recordPinFailure(req.user._id);
        return fail(res, 'Current PIN is incorrect.', 401);
      }
      await clearPinFailure(req.user._id);
    }

    user.walletPin = await bcrypt.hash(pinStr, 10);
    await user.save();

    res.json({ success: true, message: 'Wallet PIN updated successfully' });
  } catch (e) {
    res.status(500).json({ message: 'Error setting PIN' });
  }
};

// --- 2b. WALLET PIN RESET VIA EMAIL OTP ---
exports.requestPinReset = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('email name');
    if (!user || !user.email) return fail(res, 'User email not found', 404);

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = crypto.createHash('sha256').update(otp).digest('hex');
    const payload = JSON.stringify({ otpHash, expiresAt: Date.now() + 10 * 60 * 1000, attempts: 0 });

    let storedInRedis = false;
    try {
      const redisClient = require('../config/redis');
      if (redisClient?.isOpen) {
        await redisClient.setEx(`pin_reset:${user._id}`, payload, 600);
        storedInRedis = true;
      }
    } catch (_) {}

    if (!storedInRedis) {
      pinResetMemoryStore.set(String(user._id), { otpHash, expiresAt: Date.now() + 10 * 60 * 1000, attempts: 0 });
    }

    const sent = await sendOtpEmail(user.email, otp, 'Reset your Wallet PIN', 'reset');
    if (!sent && process.env.NODE_ENV === 'production') {
      return fail(res, 'Unable to send PIN reset email. Please try again later.', 500);
    }

    res.json({ success: true, message: 'Verification code sent to your email.' });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error requesting PIN reset' });
  }
};

exports.confirmPinReset = async (req, res) => {
  try {
    const { otp, newPin, pin } = req.body || {};
    const targetPin = String(newPin || pin || '');
    const otpStr = String(otp || '').trim();
    if (!/^\d{6}$/.test(otpStr)) return fail(res, 'Enter the 6-digit verification code');

    const pinCheck = isValidStrongPin(targetPin);
    if (!pinCheck.ok) return fail(res, pinCheck.message);

    const uid = String(req.user._id);
    let record = null;
    let fromRedis = false;
    try {
      const redisClient = require('../config/redis');
      if (redisClient?.isOpen) {
        const raw = await redisClient.get(`pin_reset:${uid}`);
        if (raw) {
          record = JSON.parse(raw);
          fromRedis = true;
        }
      }
    } catch (_) {}

    if (!record) {
      record = pinResetMemoryStore.get(uid) || null;
    }

    if (!record || record.expiresAt < Date.now()) {
      pinResetMemoryStore.delete(uid);
      return fail(res, 'PIN reset code expired or missing. Request a new code.', 400);
    }

    if (record.attempts >= 5) {
      return fail(res, 'Too many invalid attempts. Request a new PIN reset code.', 429);
    }

    const hashedInput = crypto.createHash('sha256').update(otpStr).digest('hex');
    if (hashedInput !== record.otpHash) {
      record.attempts += 1;
      if (fromRedis) {
        try {
          const redisClient = require('../config/redis');
          await redisClient.setEx(`pin_reset:${uid}`, JSON.stringify(record), 600);
        } catch (_) {}
      } else {
        pinResetMemoryStore.set(uid, record);
      }
      return fail(res, 'Invalid verification code', 401);
    }

    const user = await User.findById(uid).select('+walletPin');
    if (!user) return fail(res, 'User not found', 404);

    user.walletPin = await bcrypt.hash(targetPin, 10);
    await user.save();

    pinResetMemoryStore.delete(uid);
    try {
      const redisClient = require('../config/redis');
      if (redisClient?.isOpen) await redisClient.del(`pin_reset:${uid}`);
    } catch (_) {}
    await clearPinFailure(uid);

    res.json({ success: true, message: 'Wallet PIN reset successfully' });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error resetting Wallet PIN' });
  }
};

// --- 3. CHECK PIN STATUS ---
exports.checkPinStatus = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('walletPin').lean();
    res.json({ hasPin: !!user.walletPin });
  } catch (e) {
    res.status(500).json({ message: 'Server error' });
  }
};

// --- 4. LEGACY AIRDROP REMOVED FROM ROUTES (kept disabled for safety) ---
exports.airdrop = async (req, res) => {
  return res.status(410).json({
    success: false,
    message: 'Unbounded coin airdrop has been retired. Earn promo coins via Daily Check-In and Quests.',
  });
};

// --- 5. SECURE TRANSFER (TIP) ---
exports.tip = async (req, res) => {
  let session = null;
  try {
    const to = req.body.to || req.body.recipientId || req.body.targetUserId;
    const pin = req.body.pin || req.body.newPin;
    const idempotencyKey = req.body.idempotencyKey;
    const rawAmount = Number(req.body.amount);
    const numAmount = Math.floor(rawAmount);

    if (!Number.isFinite(rawAmount) || !Number.isInteger(rawAmount) || numAmount < 1) {
      return fail(res, 'Tip amount must be a whole integer of at least 1 coin');
    }

    if (await checkPinRateLimit(req.user._id)) {
      return fail(res, 'Too many incorrect PIN attempts. Try again in 15 minutes.', 429);
    }

    const sender = await User.findById(req.user._id).select('+walletPin wallet name');
    if (!sender.walletPin) {
      return fail(res, 'Please configure your 6-digit Wallet PIN via Settings before sending tips', 403);
    }
    const isPinValid = await bcrypt.compare(String(pin || ''), sender.walletPin);
    if (!isPinValid) {
      await recordPinFailure(req.user._id);
      return fail(res, 'Incorrect PIN', 401);
    }
    await clearPinFailure(req.user._id);

    if ((sender.wallet?.balance || 0) < numAmount) return fail(res, 'Insufficient balance');

    if (!to || !mongoose.Types.ObjectId.isValid(String(to))) return fail(res, 'Valid Recipient ID is required', 400);
    const recipient = await User.findById(to).select('name wallet isDeleted role');
    if (!recipient || recipient.isDeleted || recipient.role === 'banned') {
      return fail(res, 'Recipient account unavailable', 404);
    }
    if (sender._id.equals(recipient._id)) return fail(res, 'Cannot tip yourself');

    session = await startOptionalTransaction();
    const sessionOpts = session ? { session } : {};

    const rawKey = idempotencyKey ? String(idempotencyKey).trim() : String(Date.now());
    const safeIdempotencyKey = `tip:${sender._id}:${rawKey}`;

    const { updated: updatedSender, deductPromo, deductEarned } = await debitSpendCoins(
      sender._id,
      numAmount,
      {},
      sessionOpts
    );

    if (!updatedSender) {
      throw new Error('Balance check failed during atomic update');
    }

    try {
      await Transaction.create([{
        user: sender._id,
        type: 'debit',
        amount: numAmount,
        description: `Tip to ${recipient.name}`,
        idempotencyKey: safeIdempotencyKey,
      }], sessionOpts);

      await creditEarnedCoins(recipient._id, numAmount, sessionOpts);

      await Transaction.create([{
        user: recipient._id,
        type: 'credit',
        amount: numAmount,
        description: `Tip from ${sender.name}`,
        idempotencyKey: `${safeIdempotencyKey}:credit`,
      }], sessionOpts);
    } catch (innerErr) {
      if (!session) {
        await refundSpendDebit(sender._id, numAmount, deductPromo, deductEarned);
      }
      throw innerErr;
    }

    if (session) {
      await session.commitTransaction();
      session.endSession();
    }

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(sender._id)).emit('wallet:update', { balance: updatedSender.wallet.balance });
      io.to(String(recipient._id)).emit('wallet:update', { balance: (recipient.wallet?.balance || 0) + numAmount });
      io.to(String(recipient._id)).emit('notification', {
        type: 'wallet',
        message: `You received ${numAmount} coins from ${sender.name}!`,
      });
    }

    res.json({ success: true, message: `Sent ${numAmount} to ${recipient.name}` });
  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
      session.endSession();
    }
    if (err.code === 11000) {
      return res.json({ success: true, message: 'Transaction already processed (Cached)', cached: true });
    }
    console.error('Tip Transaction Failed:', err);
    if (err.message === 'Balance check failed during atomic update') {
      return fail(res, 'Insufficient balance (Concurrent transaction)');
    }
    res.status(500).json({ success: false, message: 'Transaction failed' });
  }
};
