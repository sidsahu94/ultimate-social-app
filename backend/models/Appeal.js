// backend/models/Appeal.js
const mongoose = require('mongoose');

const AppealSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: {
      type: String,
      enum: ['account_ban', 'content_removal', 'strike', 'verification', 'other'],
      default: 'other',
    },
    targetId: { type: String, default: '' },
    reason: { type: String, required: true, trim: true, maxlength: 2000 },
    evidence: { type: String, default: '', trim: true, maxlength: 2000 },
    status: {
      type: String,
      enum: ['pending', 'under_review', 'approved', 'rejected'],
      default: 'pending',
    },
    moderatorNote: { type: String, default: '', maxlength: 1000 },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

AppealSchema.index({ user: 1, createdAt: -1 });
AppealSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Appeal', AppealSchema);
