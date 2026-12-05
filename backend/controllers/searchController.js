// backend/controllers/searchController.js
const User = require('../models/User');
const Post = require('../models/Post');
const { redactPaywalledPost } = require('./postsController');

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
        .populate('user', 'name username avatar isVerified privateProfile followers')
        .sort({ createdAt: -1 })
        .limit(20)
    ]);

    const viewerId = req.user ? String(req.user._id) : null;
    const filteredPosts = posts
      .filter((p) => {
        if (!p.user?.privateProfile) return true;
        if (!viewerId) return false;
        if (String(p.user._id) === viewerId) return true;
        return (p.user.followers || []).some((f) => String(f) === viewerId);
      })
      .slice(0, 10)
      .map((p) => {
        const redacted = redactPaywalledPost(p, req.user?._id || null);
        if (redacted?.user) {
          delete redacted.user.followers;
        }
        return redacted;
      });

    // 3. Extract Hashtags (Simple aggregation from visible posts)
    const hashtags = [...new Set(filteredPosts.flatMap(p => p.hashtags || []))]
        .filter(tag => tag.includes(safeQuery.toLowerCase()))
        .slice(0, 5);

    if (req.user && req.query.save === 'true' && q.length >= 2) {
      await User.updateOne(
        { _id: req.user._id },
        {
          $pull: { recentSearches: { query: q.slice(0, 100) } },
        }
      ).catch(() => {});
      await User.updateOne(
        { _id: req.user._id },
        {
          $push: {
            recentSearches: {
              $each: [{ query: q.slice(0, 100), type: 'all', createdAt: new Date() }],
              $position: 0,
              $slice: 15,
            },
          },
        }
      ).catch(() => {});
    }

    res.json({
        success: true,
        data: {
            users,
            posts: filteredPosts,
            hashtags
        }
    });

  } catch (err) {
    console.error("Global Search Error:", err);
    res.status(500).json({ success: false, message: 'Search failed' });
  }
};

exports.autocomplete = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.json({ success: true, data: { users: [], hashtags: [], groups: [] } });
    }
    const clean = q.startsWith('@') || q.startsWith('#') ? q.slice(1) : q;
    const prefixRegex = new RegExp(`^${escapeRegex(clean)}`, 'i');
    const containsRegex = new RegExp(escapeRegex(clean), 'i');

    const Group = require('../models/Group');
    const [users, tagAgg, groups] = await Promise.all([
      User.find({
        $or: [{ username: prefixRegex }, { name: containsRegex }],
        isDeleted: { $ne: true },
        isDeactivated: { $ne: true },
        role: { $ne: 'banned' },
      })
        .select('_id name username avatar isVerified')
        .limit(6)
        .lean(),
      Post.aggregate([
        { $match: { hashtags: prefixRegex, visibility: 'public', isArchived: { $ne: true }, isDraft: { $ne: true } } },
        { $unwind: '$hashtags' },
        { $match: { hashtags: prefixRegex } },
        { $group: { _id: '$hashtags', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 6 },
      ]),
      Group.find({ name: containsRegex, privacy: 'public' })
        .select('_id name handle avatar')
        .limit(4)
        .lean(),
    ]);

    return res.json({
      success: true,
      data: {
        users,
        hashtags: tagAgg.map((t) => ({ tag: t._id, count: t.count })),
        groups,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Autocomplete failed' });
  }
};

exports.getHistory = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('recentSearches').lean();
    const list = Array.isArray(user?.recentSearches) ? user.recentSearches : [];
    return res.json({ success: true, data: list });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load search history' });
  }
};

exports.saveHistory = async (req, res) => {
  try {
    const cleanQuery = String(req.body?.query || '').trim().slice(0, 100);
    const type = String(req.body?.type || 'all').slice(0, 20);
    if (!cleanQuery) return res.status(400).json({ success: false, message: 'Search query required' });

    await User.updateOne({ _id: req.user._id }, { $pull: { recentSearches: { query: cleanQuery } } });
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      {
        $push: {
          recentSearches: {
            $each: [{ query: cleanQuery, type, createdAt: new Date() }],
            $position: 0,
            $slice: 15,
          },
        },
      },
      { new: true }
    ).select('recentSearches').lean();

    return res.json({ success: true, data: updated?.recentSearches || [] });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to save search history' });
  }
};

exports.clearHistory = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q) {
      await User.updateOne({ _id: req.user._id }, { $pull: { recentSearches: { query: q } } });
    } else {
      await User.updateOne({ _id: req.user._id }, { $set: { recentSearches: [] } });
    }
    return res.json({ success: true, message: 'Search history cleared' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to clear search history' });
  }
};