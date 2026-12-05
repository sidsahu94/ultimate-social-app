// backend/routes/collections.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const collectionsController = require('../controllers/collectionsController');

router.get('/', protect, collectionsController.listMyCollections);
router.post('/', protect, collectionsController.createCollection);
router.post('/:id/posts/:postId', protect, collectionsController.togglePostInCollection);
router.delete('/:id', protect, collectionsController.deleteCollection);

module.exports = router;
