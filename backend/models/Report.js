const mongoose = require('mongoose');

const { Schema } = mongoose;

const ReportSchema = new Schema({

  reporter: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: false
  },

  contactEmail: {
    type: String,
    trim: true,
    lowercase: true
  },

  isPublicGrievance: {
    type: Boolean,
    default: false
  },

  targetUser: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  },

  targetPost: {
    type: Schema.Types.ObjectId,
    ref: 'Post'
  },

  reason: {
    type: String,
    required: true
  },

  details: {
    type: String
  },

  status: {
    type: String,
    enum: [
      'open',
      'investigating',
      'resolved',
      'dismissed'
    ],
    default: 'open'
  },

  handledBy: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  }

}, {
  timestamps: true
});

// --- INDEXES ---

ReportSchema.index({
  status: 1,
  createdAt: -1
});

module.exports =
  mongoose.model(
    'Report',
    ReportSchema
  );