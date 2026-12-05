// backend/models/FeatureFlag.js
const mongoose = require('mongoose');

const FeatureFlagSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 80 },
    description: { type: String, default: '', maxlength: 300 },
    enabled: { type: Boolean, default: false },
    rolloutPercentage: { type: Number, default: 100, min: 0, max: 100 },
    allowedRoles: [{ type: String, enum: ['user', 'moderator', 'admin'] }],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FeatureFlag', FeatureFlagSchema);
