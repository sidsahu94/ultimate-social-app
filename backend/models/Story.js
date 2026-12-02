const mongoose = require('mongoose');

const StorySchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    media: { type: String, required: true },
    type: { type: String, enum: ['image', 'video', 'text'], default: 'image' },
    privacy: { type: String, enum: ['public', 'close_friends'], default: 'public' },
    isArchived: { type: Boolean, default: false },
    highlightTitle: { type: String, trim: true, default: '' },
    caption: { type: String, default: '' },
    color: { type: String, default: '#ffffff' },
    viewers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    reactions: [{
        user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        emoji: { type: String, default: '❤️' },
        createdAt: { type: Date, default: Date.now }
    }],
    expiresAt: { type: Date, required: true }
}, { timestamps: true });

// --- INDEXES ---
StorySchema.index({ user: 1 });
StorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Story', StorySchema);
