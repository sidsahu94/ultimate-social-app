// backend/routes/spaces.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const spacesController = require('../controllers/spacesController');

router.get('/', protect, spacesController.getActiveSpaces);
router.post('/', protect, spacesController.createSpace);
router.get('/:id', protect, spacesController.getSpaceById);
router.post('/:id/join', protect, spacesController.joinSpace);
router.post('/:id/leave', protect, spacesController.leaveSpace);
router.post('/:id/hand', protect, spacesController.raiseHand);
router.post('/:id/promote/:userId', protect, spacesController.promoteSpeaker);
router.post('/:id/demote/:userId', protect, spacesController.demoteSpeaker);
router.post('/:id/end', protect, spacesController.endSpace);

module.exports = router;
