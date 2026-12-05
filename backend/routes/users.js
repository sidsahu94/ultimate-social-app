// backend/routes/users.js
const express = require('express');
const router = express.Router();
const userController = require('../controllers/usersController');
const { protect, optionalAuth } = require('../middleware/authMiddleware');
const upload = require('../utils/multer');

// ==========================================
// 1. Current User Operations (No ID required)
// ==========================================

// Get own profile & GDPR export
router.get('/me', protect, userController.getMe);
router.get('/me/export', protect, userController.exportMyData);
router.get('/quests', protect, userController.getDailyQuests);
router.post('/quests/:id/claim', protect, userController.claimDailyQuest);
router.get('/passkey/register-options', protect, userController.passkeyRegisterOptions);
router.post('/passkey/register-verify', protect, userController.passkeyRegisterVerify);

// Sessions & Login History
router.get('/sessions', protect, userController.getSessions);
router.delete('/sessions/:sessionId', protect, userController.revokeSession);
router.get('/login-history', protect, userController.getLoginHistory);

// Deactivate / Delete own account
router.post('/deactivate', protect, userController.deactivateAccount);
router.delete('/me', protect, userController.deleteAccount);

// Security
router.put('/password', protect, userController.changePassword);

// Settings & Preferences
router.put('/status', protect, userController.updateStatus); 
router.put('/note', protect, userController.updateDailyNote);
router.get('/notes', protect, userController.getFeedNotes);
router.put('/settings/notifications', protect, userController.updateSettings);
router.put('/settings/privacy', protect, userController.updatePrivacySettings);
router.put('/close-friends', protect, userController.updateCloseFriends);
router.get('/social-lists', protect, userController.getSocialLists);
router.get('/blocked', protect, userController.getBlockedUsers);

// ==========================================
// 2. Search & Discovery
// ==========================================

router.get('/search', optionalAuth, userController.searchUsers);
router.get('/top-creators', optionalAuth, userController.getTopCreators);
router.get('/suggested', optionalAuth, (req, res, next) => {
  const followSuggestController = require('../controllers/followSuggestController');
  return followSuggestController.suggest(req, res, next);
});
router.get('/suggestions', optionalAuth, (req, res, next) => {
  const followSuggestController = require('../controllers/followSuggestController');
  return followSuggestController.suggest(req, res, next);
});
router.get('/follow-requests', protect, userController.getFollowRequests);

// ==========================================
// 3. Specific Actions on Other Users
// ==========================================

// Follow / Unfollow
router.post('/:id/follow', protect, userController.followToggle);

// Block / Mute / Restrict / Favorite User
router.post('/:id/block', protect, userController.blockUser);
router.post('/:id/mute', protect, userController.muteToggle);
router.post('/:id/restrict', protect, userController.restrictToggle);
router.post('/:id/favorite', protect, userController.favoriteToggle);

// Manage Requests
router.post('/requests/:id/approve', protect, userController.acceptFollowRequest);
router.post('/requests/:id/reject', protect, userController.declineFollowRequest);
// (Legacy aliases for request management)
router.post('/accept-request/:id', protect, userController.acceptFollowRequest);
router.post('/decline-request/:id', protect, userController.declineFollowRequest);

// Get Lists
router.get('/:id/followers', optionalAuth, userController.getFollowers);
router.get('/:id/following', optionalAuth, userController.getFollowing);
router.get('/:id/supporters', optionalAuth, userController.getTopSupporters);
router.put('/pin', protect, userController.pinPost); 

// ==========================================
// 4. Dynamic ID Routes (MUST BE LAST)
// ==========================================

// Update Profile (Multipart: Avatar & Cover)
router.put('/:id', protect, upload.fields([
    { name: 'avatar', maxCount: 1 }, 
    { name: 'coverPhoto', maxCount: 1 }
]), userController.updateProfile);

// Get Public User Profile
router.get('/:id', optionalAuth, userController.getUserById);

module.exports = router;