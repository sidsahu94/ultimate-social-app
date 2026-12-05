// backend/routes/search.js
const router = require("express").Router();
const { protect, optionalAuth } = require("../middleware/authMiddleware");
const searchController = require('../controllers/searchController');
const Post = require("../models/Post");
const User = require("../models/User");

// --- NEW GLOBAL SEARCH ---
// This will handle: GET /api/search/global?q=...
router.get("/global", optionalAuth, searchController.global);
router.get("/autocomplete", optionalAuth, searchController.autocomplete);
router.get("/history", protect, searchController.getHistory);
router.post("/history", protect, searchController.saveHistory);
router.delete("/history", protect, searchController.clearHistory);

// --- ORIGINAL BASIC SEARCH (fallback) ---
// This will handle: GET /api/search?q=...
router.get("/", optionalAuth, async (req, res) => {
  const q = (req.query.q || "").trim();
  if (!q) return res.json({ users: [], posts: [] }); // Return object as expected

  const cleanTerm = q.startsWith("@") ? q.slice(1) : q;
  const regex = new RegExp(cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  try {
    let blockedIds = [];
    if (req.user) {
      const [me, blockers] = await Promise.all([
        User.findById(req.user._id).select("blockedUsers").lean(),
        User.find({ blockedUsers: req.user._id }).select("_id").lean(),
      ]);
      blockedIds = [...(me?.blockedUsers || []), ...(blockers || []).map((b) => b._id)];
    }

    const { redactPaywalledPost } = require("../controllers/postsController");
    const [users, rawPosts] = await Promise.all([
      User.find({
        $or: [{ name: regex }, { username: regex }],
        isDeleted: { $ne: true },
        role: { $ne: "banned" },
        ...(blockedIds.length ? { _id: { $nin: blockedIds } } : {}),
      })
        .select("name username avatar bio isVerified privateProfile")
        .limit(20)
        .lean(),
      Post.find({
        content: regex,
        visibility: "public",
        isArchived: { $ne: true },
        isFlagged: { $ne: true },
        isDraft: { $ne: true },
        status: { $ne: "scheduled" },
        ...(blockedIds.length ? { user: { $nin: blockedIds } } : {}),
      })
        .populate("user", "name username avatar isVerified privateProfile")
        .sort({ createdAt: -1 })
        .limit(20),
    ]);

    const viewerId = req.user ? req.user._id : null;
    const posts = rawPosts
      .filter((p) => !p.user?.privateProfile || (viewerId && String(p.user._id) === String(viewerId)))
      .map((p) => redactPaywalledPost(p, viewerId));

    res.json({ users, posts });
  } catch (err) {
    console.error("Basic search error:", err);
    res.status(500).json({ message: "Search failed" });
  }
});

module.exports = router;