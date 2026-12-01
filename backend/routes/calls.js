// backend/routes/calls.js
const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { createRoom, joinRoom, leaveRoom, getIceServers } = require('../controllers/callsController');

router.post('/room', protect, createRoom);
router.post('/create', protect, createRoom);
router.post('/room/:roomId/join', protect, joinRoom);
router.post('/join/:roomId', protect, joinRoom);
router.post('/room/:roomId/leave', protect, leaveRoom);
router.post('/:roomId/leave', protect, leaveRoom);
router.get('/credentials', protect, getIceServers);
router.get('/ice-servers', protect, getIceServers);

module.exports = router;
