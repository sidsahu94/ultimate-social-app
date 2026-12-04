// backend/models/Payout.js
const mongoose = require('mongoose');

const PayoutSchema = new mongoose.Schema({
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true, min: 1 },
  method: { type: String, enum: ['upi', 'bank', 'manual', 'scheduled', 'auto'], default: 'upi' },
  payoutDetails: { type: mongoose.Schema.Types.Mixed, default: '' },
  status: { type: String, enum: ['pending', 'paid', 'failed', 'rejected'], default: 'pending' },
  note: String,
  createdAt: { type: Date, default: Date.now },
  paidAt: Date,
});

PayoutSchema.index({ creator: 1, createdAt: -1 });

module.exports = mongoose.model('Payout', PayoutSchema);
