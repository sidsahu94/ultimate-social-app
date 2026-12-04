// backend/routes/wallet.js
const router = require('express').Router();
const { protect } = require('../middleware/authMiddleware');
const wallet = require('../controllers/walletController');
const { authLimiter, financialLimiter } = require('../middleware/rateLimit'); // 🔥 Import stricter limiter
const User = require('../models/User'); // Added to support daily bonus logic

router.get('/me', protect, wallet.me);
router.get('/balance', protect, wallet.me);
router.get('/', protect, wallet.me);

// 🔥 Apply financial limiter to critical endpoints
router.post('/tip', protect, financialLimiter, wallet.tip);
router.post('/pin', protect, financialLimiter, wallet.setPin);
router.get('/pin/status', protect, wallet.checkPinStatus);
router.post('/pin/reset-request', protect, authLimiter, wallet.requestPinReset);
router.post('/pin/reset-confirm', protect, financialLimiter, wallet.confirmPinReset);

// Daily Bonus Route (UTC Midnight + Transactional Ledger; promo-only non-withdrawable reward)
router.post('/claim-daily-bonus', protect, async (req, res) => {
  try {
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const BONUS_AMOUNT = 50;

    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        $or: [
          { lastDailyBonus: null },
          { lastDailyBonus: { $exists: false } },
          { lastDailyBonus: { $lt: todayStart } }
        ]
      },
      {
        $inc: {
          'wallet.balance': BONUS_AMOUNT,
          'wallet.promoBalance': BONUS_AMOUNT,
          'wallet.totalReceived': BONUS_AMOUNT
        },
        $set: { lastDailyBonus: now }
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(200).json({
        success: false,
        alreadyClaimed: true,
        message: 'Bonus already claimed today.'
      });
    }

    const user = updatedUser;
    const newBal = updatedUser.wallet?.balance || 0;

    const Transaction = require('../models/Transaction');
    try {
      await Transaction.create({
        user: user._id,
        type: 'credit',
        amount: BONUS_AMOUNT,
        description: 'Daily Bonus Reward',
        idempotencyKey: `dailybonus:${user._id}:${now.toISOString().split('T')[0]}`
      });
    } catch (txErr) {
      if (txErr.code !== 11000) {
        console.warn('Daily bonus tx log error:', txErr.message);
      }
    }

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(user._id)).emit('wallet:update', { balance: newBal });
    }

    res.json({ success: true, newBalance: newBal });
  } catch (error) {
    console.error('Daily bonus claim error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});


// Coin Pack Purchasing Endpoint (Cryptographically Verified + Replay Protected)
router.post('/purchase', protect, financialLimiter, async (req, res) => {
  try {
    const { packageId, paymentToken, orderId } = req.body;
    const crypto = require('crypto');

    if (!paymentToken || typeof paymentToken !== 'string' || paymentToken.trim().length < 16) {
      return res.status(403).json({
        success: false,
        error: 'Valid cryptographic payment verification token required.'
      });
    }

    const coinPacks = {
      starter: { coins: 100, price: 1.99 },
      creator: { coins: 500, price: 7.99 },
      vip: { coins: 1200, price: 14.99 },
      mogul: { coins: 3000, price: 29.99 },
    };

    if (!packageId || !coinPacks[packageId]) {
      return res.status(400).json({
        success: false,
        error: 'Invalid packageId. Must be one of: starter, creator, vip, mogul'
      });
    }

    const gatewaySecret = process.env.PAYMENT_GATEWAY_SECRET || process.env.STRIPE_WEBHOOK_SECRET || '';
    if (!gatewaySecret) {
      return res.status(501).json({
        success: false,
        error: 'Payment verification gateway is not configured. Direct coin minting is disabled.'
      });
    }

    // Verify HMAC-SHA256 payment receipt signature: payload = `${userId}:${packageId}:${orderId || ''}`
    const safeOrderId = String(orderId || '').trim();
    if (!safeOrderId) {
      return res.status(400).json({ success: false, error: 'orderId is required for receipt verification' });
    }
    const expectedSig = crypto
      .createHmac('sha256', gatewaySecret)
      .update(`${String(req.user._id)}:${packageId}:${safeOrderId}`)
      .digest('hex');

    const receivedBuf = Buffer.from(paymentToken.trim(), 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (receivedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(receivedBuf, expectedBuf)) {
      return res.status(403).json({
        success: false,
        error: 'Payment token signature verification failed.'
      });
    }

    const selectedPack = coinPacks[packageId];
    const coinsToAdd = selectedPack.coins;
    const tokenHash = crypto.createHash('sha256').update(paymentToken.trim()).digest('hex');
    const idempotencyKey = `purchase_token:${tokenHash}`;

    // Atomic replay protection BEFORE crediting balance: unique index on idempotencyKey blocks duplicates/races
    const Transaction = require('../models/Transaction');
    try {
      await Transaction.create({
        user: req.user._id,
        type: 'credit',
        amount: coinsToAdd,
        description: `Purchased ${selectedPack.coins} SocialVerse Coins (${packageId}) [${safeOrderId}]`,
        idempotencyKey,
      });
    } catch (txErr) {
      if (txErr.code === 11000) {
        return res.status(409).json({
          success: false,
          error: 'Payment token has already been redeemed.'
        });
      }
      throw txErr;
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        $inc: {
          'wallet.balance': coinsToAdd,
          'wallet.earnedBalance': coinsToAdd,
          'wallet.totalReceived': coinsToAdd
        }
      },
      { new: true }
    );
    if (!user) return res.status(404).json({ error: 'User not found' });

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(user._id)).emit('wallet:update', { balance: user.wallet?.balance || 0 });
    }

    return res.status(200).json({
      success: true,
      message: `Successfully purchased ${coinsToAdd} coins!`,
      balance: user.wallet?.balance || 0,
      wallet: user.wallet,
    });
  } catch (err) {
    return res.status(500).json({ error: 'Transaction failed' });
  }
});

module.exports = router;