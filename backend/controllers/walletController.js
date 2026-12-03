// backend/controllers/walletController.js
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

// Helper for consistent error responses
const fail = (res, message, status = 400) => res.status(status).json({ success: false, message });

// --- 1. GET MY WALLET ---
exports.me = async (req, res) => {
  try {
    let me = await User.findById(req.user._id)
      .select('wallet lastAirdrop referralCode walletPin username')
      .lean();

    if (me && !me.referralCode) {
      const crypto = require('crypto');
      const prefix = String(me.username || 'SV').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'SV';
      const generated = `${prefix}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      await User.updateOne({ _id: me._id, referralCode: { $in: [null, undefined, ''] } }, { $set: { referralCode: generated } });
      me.referralCode = generated;
    }

    res.json({
      ...me.wallet,
      lastAirdrop: me.lastAirdrop,
      referralCode: me.referralCode,
      hasPin: !!me.walletPin 
    });
  } catch (e) {
    console.error("Wallet Fetch Error:", e);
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

exports.setPin = async (req, res) => {
  try {
    const { pin, oldPin } = req.body;
    const pinStr = String(pin || '');
    if (!/^\d{6}$/.test(pinStr)) {
      return fail(res, 'PIN must be exactly 6 numeric digits');
    }
    if (/^(\d)\1{5}$/.test(pinStr) || WEAK_PINS.has(pinStr)) {
      return fail(res, 'PIN is too predictable. Please choose a stronger 6-digit PIN.');
    }

    if (await checkPinRateLimit(req.user._id)) {
      return fail(res, 'Too many incorrect PIN attempts. Try again in 15 minutes.', 429);
    }

    const user = await User.findById(req.user._id).select('+walletPin');
    if (!user) return fail(res, 'User not found', 404);

    // Verify old PIN if it exists to prevent unauthorized overwrite
    if (user.walletPin) {
      if (!oldPin) return fail(res, 'Please enter your current PIN to change it.', 403);
      
      const isMatch = await bcrypt.compare(String(oldPin), user.walletPin);
      if (!isMatch) {
        await recordPinFailure(req.user._id);
        return fail(res, 'Current PIN is incorrect.', 401);
      }
      await clearPinFailure(req.user._id);
    }

    const hashed = await bcrypt.hash(pinStr, 10);
    user.walletPin = hashed;
    await user.save();
    
    res.json({ success: true, message: 'Wallet PIN updated successfully' });
  } catch (e) {
    res.status(500).json({ message: 'Error setting PIN' });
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

// --- 4. DAILY AIRDROP (Atomic 24-Hour Rate Guard) ---
exports.airdrop = async (req, res) => {
  try {
    const now = new Date();
    const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const AMOUNT = 200;

    // Atomic check-and-update prevents concurrent race conditions from paying multiple airdrops
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        isDeleted: { $ne: true },
        role: { $ne: 'banned' },
        $or: [
          { lastAirdrop: null },
          { lastAirdrop: { $exists: false } },
          { lastAirdrop: { $lte: twentyFourHoursAgo } }
        ]
      },
      {
        $inc: { 'wallet.balance': AMOUNT, 'wallet.totalReceived': AMOUNT },
        $set: { lastAirdrop: now }
      },
      { new: true }
    );

    if (!updatedUser) {
      const me = await User.findById(req.user._id).select('lastAirdrop').lean();
      const diff = me?.lastAirdrop ? now - new Date(me.lastAirdrop) : 0;
      const hours = diff / (1000 * 60 * 60);
      const timeLeft = Math.max(1, Math.ceil(24 - hours));
      return fail(res, `Come back in ${timeLeft} hours!`);
    }

    // Log transaction (rolling 23h bucket prevents E11000 collision across identical UTC dates)
    const epochBucket = Math.floor(now.getTime() / (23 * 3600 * 1000));
    Transaction.create({
      user: updatedUser._id,
      type: 'credit',
      amount: AMOUNT,
      description: 'Daily Airdrop Reward',
      idempotencyKey: `airdrop:${updatedUser._id}:${epochBucket}`
    }).catch(err => console.warn('Airdrop transaction log error:', err.message));

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(updatedUser._id)).emit('wallet:update', { balance: updatedUser.wallet.balance });
    }

    res.json({ success: true, message: `Received ${AMOUNT} coins!`, balance: updatedUser.wallet.balance });
  } catch (e) {
    console.error("Airdrop error:", e);
    res.status(500).json({ message: 'Server error processing airdrop' });
  }
};

// --- 5. SECURE TRANSFER (TIP) - ACID Transaction with Standalone Mongo Fallback ---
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

    // 1. Fetch Sender & Verify PIN (Read Operation + Brute-Force Protection)
    if (await checkPinRateLimit(req.user._id)) {
      return fail(res, 'Too many incorrect PIN attempts. Try again in 15 minutes.', 429);
    }

    const sender = await User.findById(req.user._id).select('+walletPin wallet');
    if (!sender.walletPin) {
      return fail(res, 'Please configure your 6-digit Wallet PIN via Settings before sending tips', 403);
    }
    const isPinValid = await bcrypt.compare(String(pin || ''), sender.walletPin);
    if (!isPinValid) {
      await recordPinFailure(req.user._id);
      return fail(res, 'Incorrect PIN', 401);
    }
    await clearPinFailure(req.user._id);

    if (sender.wallet.balance < numAmount) return fail(res, 'Insufficient balance');

    // 2. Resolve Recipient
    if (!to || !mongoose.Types.ObjectId.isValid(String(to))) return fail(res, 'Valid Recipient ID is required', 400);
    const recipient = await User.findById(to).select('name wallet isDeleted role');
    if (!recipient || recipient.isDeleted || recipient.role === 'banned') {
      return fail(res, 'Recipient account unavailable', 404);
    }
    if (sender._id.equals(recipient._id)) return fail(res, 'Cannot tip yourself');

    // 3. START SESSION IF SUPPORTED (Replica set environments)
    try {
      session = await mongoose.startSession();
      session.startTransaction();
    } catch (_) {
      session = null;
    }
    const sessionOpts = session ? { session } : {};

    // Scope idempotency keys strictly per sender so one user's key can never block another user
    const rawKey = idempotencyKey ? String(idempotencyKey).trim() : String(Date.now());
    const safeIdempotencyKey = `tip:${sender._id}:${rawKey}`;

    // 4. Deduct from Sender FIRST (Atomic decrement with balance guard)
    const updatedSender = await User.findOneAndUpdate(
      { _id: sender._id, "wallet.balance": { $gte: numAmount } },
      { $inc: { "wallet.balance": -numAmount, "wallet.totalSent": numAmount } },
      { ...sessionOpts, new: true }
    );

    if (!updatedSender) {
      throw new Error("Balance check failed during atomic update");
    }

    try {
      // 5. Log Debit Transaction (Idempotency Guard)
      await Transaction.create([{
        user: sender._id,
        type: 'debit',
        amount: numAmount,
        description: `Tip to ${recipient.name}`,
        idempotencyKey: safeIdempotencyKey
      }], sessionOpts);

      // 6. Add to Recipient
      await User.findByIdAndUpdate(
        recipient._id,
        { $inc: { "wallet.balance": numAmount, "wallet.totalReceived": numAmount } },
        sessionOpts
      );

      // 7. Log Recipient Credit Side
      await Transaction.create([{
        user: recipient._id,
        type: 'credit',
        amount: numAmount,
        description: `Tip from ${sender.name}`,
        idempotencyKey: `${safeIdempotencyKey}:credit`
      }], sessionOpts);
    } catch (innerErr) {
      // If running without replica-set transactions, compensate sender deduction before rethrowing
      if (!session) {
        await User.findByIdAndUpdate(
          sender._id,
          { $inc: { "wallet.balance": numAmount, "wallet.totalSent": -numAmount } }
        ).catch(() => {});
      }
      throw innerErr;
    }

    // 8. Commit if session is active
    if (session) {
      await session.commitTransaction();
      session.endSession();
    }

    // 9. Real-time Updates (Best Effort)
    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(sender._id)).emit('wallet:update', { balance: updatedSender.wallet.balance });
      io.to(String(recipient._id)).emit('wallet:update', { balance: recipient.wallet.balance + numAmount });
      io.to(String(recipient._id)).emit('notification', {
        type: 'wallet',
        message: `You received ${numAmount} coins from ${sender.name}!`
      });
    }

    res.json({ success: true, message: `Sent ${numAmount} to ${recipient.name}` });

  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
      session.endSession();
    }
    
    // Handle Duplicate Key Error (Idempotency Success)
    if (err.code === 11000) {
      return res.json({ success: true, message: 'Transaction already processed (Cached)', cached: true });
    }
    
    console.error("Tip Transaction Failed:", err);
    
    if (err.message === "Balance check failed during atomic update") {
        return fail(res, 'Insufficient balance (Concurrent transaction)');
    }

    res.status(500).json({ success: false, message: "Transaction failed" });
  }
};