// backend/routes/diagnostics.js
const express = require('express');
const router = express.Router();
const diagnosticsController = require('../controllers/diagnosticsController');

// Protected upstream by admin.js (protect + restrictTo('admin') + founderEnclaveGuard)
router.get('/summary', diagnosticsController.getSummary);
router.get('/indexes', diagnosticsController.getIndexes);
router.get('/errors', diagnosticsController.getErrors);
router.post('/test-endpoints', diagnosticsController.testEndpoints);
router.get('/export', diagnosticsController.exportReport);

module.exports = router;
