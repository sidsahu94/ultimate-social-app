// backend/routes/subscriptions.js
const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const SubscriptionTier = require('../models/SubscriptionTier');
const Subscription = require('../models/Subscription');
const Transaction = require('../models/Transaction');
const Notification = require('../models/Notification');
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const { startOptionalTransaction, debitSpendCoins, creditEarnedCoins } = require('../utils/walletHelper');
const { trackAnalyticsEvent } = require('../utils/auditLog');

// Get tiers for a creator (plus caller's active subscription if signed in)
router.get('/creator/:creatorId', optionalAuth, async (req, res) => {
  try {
    const { creatorId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(creatorId))) {
      return res.status(400).json({ success: false, message: 'Invalid creatorId' });
    }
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
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(400).json({ success: false, message: 'Invalid tier ID' });
    }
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
  let claimedSubId = null;
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.tierId))) {
      return res.status(400).json({ success: false, message: 'Invalid tierId' });
    }
    const tier = await SubscriptionTier.findById(req.params.tierId).lean();
    if (!tier || !tier.isActive) {
      return res.status(404).json({ success: false, message: 'Subscription tier not found' });
    }
    if (String(tier.creator) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: 'Cannot subscribe to your own tier' });
    }

    const now = new Date();
    // Mark any past-due active subscription expired so legitimate renewals can proceed
    await Subscription.updateMany(
      { subscriber: req.user._id, creator: tier.creator, status: 'active', renewsAt: { $lte: now } },
      { $set: { status: 'expired' } }
    );

    const renewsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    session = await startOptionalTransaction();
    const opts = session ? { session } : {};

    // Acquire unique active-subscription lock FIRST via partial unique index to stop TOCTOU double-charges
    let sub;
    try {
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
      sub = createdSubs[0];
      claimedSubId = sub._id;
    } catch (dupErr) {
      if (dupErr && dupErr.code === 11000) {
        if (session) {
          await session.abortTransaction().catch(() => {});
          session.endSession();
        }
        return res.status(409).json({ success: false, message: 'Already actively subscribed to this creator' });
      }
      throw dupErr;
    }

    const debitedUser = await debitSpendCoins(req.user._id, tier.priceCoins, {}, opts);
    if (!debitedUser) {
      if (session) {
        await session.abortTransaction().catch(() => {});
        session.endSession();
      } else if (claimedSubId) {
        await Subscription.deleteOne({ _id: claimedSubId }).catch(() => {});
      }
      claimedSubId = null;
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

    if (session) {
      await session.commitTransaction();
      session.endSession();
      session = null;
    }
    claimedSubId = null;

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
    } else if (claimedSubId) {
      await Subscription.deleteOne({ _id: claimedSubId }).catch(() => {});
    }
    return res.status(500).json({ success: false, message: 'Subscription payment failed' });
  }
});

// Cancel active subscription
router.post('/:subscriptionId/cancel', protect, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.subscriptionId))) {
      return res.status(400).json({ success: false, message: 'Invalid subscriptionId' });
    }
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
