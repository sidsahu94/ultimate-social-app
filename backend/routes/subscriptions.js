// backend/routes/subscriptions.js
const express = require('express');
const router = express.Router();
const SubscriptionTier = require('../models/SubscriptionTier');
const Subscription = require('../models/Subscription');
const Transaction = require('../models/Transaction');
const Notification = require('../models/Notification');
const { protect } = require('../middleware/authMiddleware');
const { startOptionalTransaction, debitSpendCoins, creditEarnedCoins } = require('../utils/walletHelper');
const { trackAnalyticsEvent } = require('../utils/auditLog');

const optionalAuth = (req, res, next) => {
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    return protect(req, res, next);
  }
  return next();
};

// Get tiers for a creator (plus caller's active subscription if signed in)
router.get('/creator/:creatorId', optionalAuth, async (req, res) => {
  try {
    const { creatorId } = req.params;
    const tiers = await SubscriptionTier.find({ creator: creatorId, isActive: true })
      .sort({ priceCoins: 1 })
      .lean();
    let activeSubscription = null;
    if (req.user?._id) {
      activeSubscription = await Subscription.findOne({
        subscriber: req.user._id,
        creator: creatorId,
        status: 'active',
        renewsAt: { $gt: new Date() },
      }).lean();
    }
    return res.json({ success: true, tiers, activeSubscription });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load creator tiers' });
  }
});

// List caller's own subscriptions & subscriber count
router.get('/mine', protect, async (req, res) => {
  try {
    const [subscriptions, myTiers, activeSubscribersCount] = await Promise.all([
      Subscription.find({ subscriber: req.user._id })
        .populate('creator', 'name username avatar isVerified')
        .populate('tier', 'name priceCoins perks')
        .sort({ createdAt: -1 })
        .lean(),
      SubscriptionTier.find({ creator: req.user._id, isActive: true }).sort({ priceCoins: 1 }).lean(),
      Subscription.countDocuments({ creator: req.user._id, status: 'active', renewsAt: { $gt: new Date() } }),
    ]);
    return res.json({ success: true, subscriptions, myTiers, activeSubscribersCount });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load subscriptions' });
  }
});

// Create a creator membership tier
router.post('/tiers', protect, async (req, res) => {
  try {
    const { name, description = '', priceCoins, perks = [] } = req.body || {};
    const cleanName = String(name || '').trim().slice(0, 80);
    const coins = Math.floor(Number(priceCoins));
    if (!cleanName || !Number.isFinite(coins) || coins < 1 || coins > 100000) {
      return res.status(400).json({ success: false, message: 'Valid tier name and priceCoins (1-100000) required' });
    }
    const cleanPerks = Array.isArray(perks)
      ? perks.map((p) => String(p).trim().slice(0, 140)).filter(Boolean).slice(0, 8)
      : String(perks || '')
          .split(',')
          .map((p) => p.trim().slice(0, 140))
          .filter(Boolean)
          .slice(0, 8);

    const tier = await SubscriptionTier.create({
      creator: req.user._id,
      name: cleanName,
      description: String(description || '').trim().slice(0, 400),
      priceCoins: coins,
      perks: cleanPerks,
    });
    return res.status(201).json({ success: true, tier });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to create tier' });
  }
});

// Deactivate own tier
router.delete('/tiers/:id', protect, async (req, res) => {
  try {
    const tier = await SubscriptionTier.findOneAndUpdate(
      { _id: req.params.id, creator: req.user._id },
      { $set: { isActive: false } },
      { new: true }
    );
    if (!tier) return res.status(404).json({ success: false, message: 'Tier not found' });
    return res.json({ success: true, message: 'Tier deactivated' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to remove tier' });
  }
});

// Subscribe to a creator tier using SocialVerse Coins
router.post('/subscribe/:tierId', protect, async (req, res) => {
  let session = null;
  try {
    const tier = await SubscriptionTier.findById(req.params.tierId).lean();
    if (!tier || !tier.isActive) {
      return res.status(404).json({ success: false, message: 'Subscription tier not found' });
    }
    if (String(tier.creator) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'Cannot subscribe to your own tier' });
    }

    const existing = await Subscription.findOne({
      subscriber: req.user._id,
      creator: tier.creator,
      status: 'active',
      renewsAt: { $gt: new Date() },
    });
    if (existing) {
      return res.status(409).json({ success: false, message: 'Already actively subscribed to this creator' });
    }

    session = await startOptionalTransaction();
    const opts = session ? { session } : {};

    const debitedUser = await debitSpendCoins(req.user._id, tier.priceCoins, {}, opts);
    if (!debitedUser) {
      if (session) {
        await session.abortTransaction().catch(() => {});
        session.endSession();
      }
      return res.status(400).json({ success: false, message: 'Insufficient coin balance' });
    }

    await creditEarnedCoins(tier.creator, tier.priceCoins, opts);

    const txSuffix = `${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
    await Transaction.create(
      [
        {
          user: req.user._id,
          type: 'debit',
          amount: tier.priceCoins,
          description: `Creator subscription: ${tier.name}`,
          idempotencyKey: `sub_debit:${req.user._id}:${tier._id}:${txSuffix}`,
        },
        {
          user: tier.creator,
          type: 'credit',
          amount: tier.priceCoins,
          description: `New patron subscriber (${tier.name})`,
          idempotencyKey: `sub_credit:${tier.creator}:${tier._id}:${txSuffix}`,
        },
      ],
      opts
    );

    const renewsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const createdSubs = await Subscription.create(
      [
        {
          subscriber: req.user._id,
          creator: tier.creator,
          tier: tier._id,
          priceCoins: tier.priceCoins,
          status: 'active',
          renewsAt,
        },
      ],
      opts
    );
    const sub = createdSubs[0];

    if (session) {
      await session.commitTransaction();
      session.endSession();
      session = null;
    }

    await Notification.create({
      user: tier.creator,
      actor: req.user._id,
      type: 'coin',
      message: `${req.user.name || 'Someone'} subscribed to your "${tier.name}" tier (+${tier.priceCoins} Coins)!`,
      data: { link: '/creator-studio', subscriptionId: sub._id },
    }).catch(() => {});

    trackAnalyticsEvent({
      userId: req.user._id,
      eventType: 'subscription_start',
      entityId: tier.creator,
      metadata: { tierId: String(tier._id), priceCoins: tier.priceCoins },
    });

    return res.status(201).json({
      success: true,
      subscription: sub,
      newBalance: debitedUser.wallet?.balance ?? 0,
    });
  } catch (err) {
    if (session) {
      await session.abortTransaction().catch(() => {});
      session.endSession();
    }
    return res.status(500).json({ success: false, message: 'Subscription payment failed' });
  }
});

// Cancel active subscription
router.post('/:subscriptionId/cancel', protect, async (req, res) => {
  try {
    const sub = await Subscription.findOneAndUpdate(
      { _id: req.params.subscriptionId, subscriber: req.user._id, status: 'active' },
      { $set: { status: 'cancelled', cancelledAt: new Date() } },
      { new: true }
    );
    if (!sub) return res.status(404).json({ success: false, message: 'Active subscription not found' });
    return res.json({ success: true, subscription: sub });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to cancel subscription' });
  }
});

module.exports = router;
