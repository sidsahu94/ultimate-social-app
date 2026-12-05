// backend/models/SubscriptionTier.js
const mongoose = require('mongoose');

const SubscriptionTierSchema = new mongoose.Schema(
  {
    creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, default: '', trim: true, maxlength: 400 },
    priceCoins: { type: Number, required: true, min: 1, max: 100000 },
    perks: [{ type: String, trim: true, maxlength: 140 }],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

SubscriptionTierSchema.index({ creator: 1, isActive: 1 });

module.exports = mongoose.model('SubscriptionTier', SubscriptionTierSchema);
