// backend/routes/tags.js
const express = require('express');
const router = express.Router();
const { suggest } = require('../controllers/tagSuggestionController');
const { protect } = require('../middleware/authMiddleware');
const Post = require('../models/Post');
 router.post('/suggest', protect, suggest);

// Get popular hashtags matching query
router.get('/search', async (req, res) => {
    try {
        const rawQ = String(req.query.q || '').trim().replace(/^#/, '');
        if (!rawQ) return res.json([]);
        const safeQ = rawQ.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 64);
        const tagRegex = new RegExp(`^${safeQ}`, 'i');

        // Filter candidate posts before unwinding hashtags for index usage & safety
        const tags = await Post.aggregate([
            {
                $match: {
                    hashtags: tagRegex,
                    visibility: 'public',
                    isArchived: { $ne: true },
                    isFlagged: { $ne: true },
                    isDraft: { $ne: true },
                    status: { $ne: 'scheduled' }
                }
            },
            { $unwind: "$hashtags" },
            { $match: { hashtags: tagRegex } },
            { $group: { _id: "$hashtags", count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 5 }
        ]);

        res.json(tags.map(t => t._id));
    } catch(e) {
        console.error(e);
        res.status(500).json([]);
    }
});

module.exports = router;