// backend/routes/reels.js
const express = require('express');
const router = express.Router();
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const upload = require('../utils/multer');
const reels = require('../controllers/reelsController');
const comments = require('../controllers/commentsController');

// Upload reel
router.post('/upload', protect, upload.any(), reels.uploadReel);

// Reels feed & audio track discovery
router.get('/feed', optionalAuth, reels.feed);
router.get('/audio/:track', optionalAuth, reels.getByAudio);

// Like / unlike reel
router.put('/like/:id', protect, reels.likeReel);

// Reel comments
router.get('/:postId/comments', optionalAuth, comments.listAll);
router.post('/:postId/comments', protect, comments.create);
router.delete('/comments/:commentId', protect, comments.remove);

// Tip creator on reel
router.post('/:id/tip', protect, reels.tipReel);

// View reel analytics (supports both /:id/view and legacy /view/:id)
router.post('/:id/view', protect, reels.viewReel);
router.post('/view/:id', protect, reels.viewReel);

// Delete reel
router.delete('/:id', protect, reels.deleteReel);

module.exports = router;
