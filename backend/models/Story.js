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
    stickers: [{
        type: { type: String, enum: ['poll', 'question', 'mention', 'location', 'countdown', 'link'], required: true },
        label: { type: String, trim: true, maxlength: 140 },
        payload: { type: mongoose.Schema.Types.Mixed, default: {} },
        responses: [{
            user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            value: { type: String, trim: true, maxlength: 240 },
            createdAt: { type: Date, default: Date.now }
        }]
    }],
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
