// backend/models/Subscription.js
const mongoose = require('mongoose');

const SubscriptionSchema = new mongoose.Schema(
  {
    subscriber: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    tier: { type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionTier', required: true },
    priceCoins: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ['active', 'cancelled', 'expired'], default: 'active' },
    startedAt: { type: Date, default: Date.now },
    renewsAt: { type: Date, required: true },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

SubscriptionSchema.index(
  { subscriber: 1, creator: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);
SubscriptionSchema.index({ creator: 1, status: 1 });

module.exports = mongoose.model('Subscription', SubscriptionSchema);
