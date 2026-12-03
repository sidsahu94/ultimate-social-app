// backend/controllers/searchController.js
const User = require('../models/User');
const Post = require('../models/Post');

// --- Helper: Sanitize Regex Input to prevent ReDoS Attacks ---
function escapeRegex(text) {
    return text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
}

exports.global = async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    
    // Return empty structure if query is empty
    if (!q) {
        return res.json({ 
            success: true, 
            data: { users: [], posts: [], hashtags: [] } 
        });
    }

    const cleanTerm = q.startsWith('@') ? q.slice(1) : q;
    const safeQuery = escapeRegex(cleanTerm);
    const regex = new RegExp(safeQuery, 'i');

    let blockedIds = [];
    if (req.user) {
      const [me, blockers] = await Promise.all([
        User.findById(req.user._id).select('blockedUsers').lean(),
        User.find({ blockedUsers: req.user._id }).select('_id').lean(),
      ]);
      blockedIds = [...(me?.blockedUsers || []), ...(blockers || []).map((b) => b._id)];
    }

    // Run queries in parallel for performance
    const [users, posts] = await Promise.all([
        // 1. Search Users (Name or @username only — never match private email)
        User.find({
            $or: [
                { name: { $regex: regex } },
                { username: { $regex: regex } }
            ],
            isDeleted: { $ne: true },
            role: { $ne: 'banned' },
            ...(blockedIds.length ? { _id: { $nin: blockedIds } } : {}),
        })
        .select('name username avatar isVerified bio followers privateProfile')
        .limit(10),

        // 2. Search Posts (Content or Hashtags)
        Post.find({
            $or: [
                { content: { $regex: regex } },
                { hashtags: cleanTerm.replace('#', '').toLowerCase() }
            ],
            visibility: 'public',
            isArchived: { $ne: true },
            isFlagged: { $ne: true },
            isDraft: { $ne: true },
            status: { $ne: 'scheduled' },
            ...(blockedIds.length ? { user: { $nin: blockedIds } } : {}),
        })
        .populate('user', 'name username avatar isVerified')
        .sort({ createdAt: -1 })
        .limit(10)
    ]);

    // 3. Extract Hashtags (Simple aggregation from posts or separate collection)
    // This is a simplified extraction from the found posts
    const hashtags = [...new Set(posts.flatMap(p => p.hashtags || []))]
        .filter(tag => tag.includes(safeQuery.toLowerCase()))
        .slice(0, 5);

    res.json({
        success: true,
        data: {
            users,
            posts,
            hashtags
        }
    });

  } catch (err) {
    console.error("Global Search Error:", err);
    res.status(500).json({ success: false, message: 'Search failed' });
  }
};