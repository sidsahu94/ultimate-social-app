// backend/models/LoginHistory.js
const mongoose = require('mongoose');

const loginHistorySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    email: {
      type: String,
      default: '',
    },
    method: {
      type: String,
      enum: ['password', 'google', 'otp', 'totp', 'backup_code', 'refresh'],
      default: 'password',
    },
    status: {
      type: String,
      enum: ['success', 'failed', '2fa_challenge', 'locked'],
      default: 'success',
    },
    ip: {
      type: String,
      default: '',
    },
    deviceId: {
      type: String,
      default: '',
    },
    deviceLabel: {
      type: String,
      default: 'Unknown Device',
    },
    userAgent: {
      type: String,
      default: '',
    },
    reason: {
      type: String,
      default: '',
    },
    isSuspicious: {
      type: Boolean,
      default: false,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

loginHistorySchema.index({ user: 1, createdAt: -1 });
loginHistorySchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

module.exports = mongoose.model('LoginHistory', loginHistorySchema);
