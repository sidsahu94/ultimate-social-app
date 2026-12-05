// backend/routes/auth.js

const express = require('express');
const router = express.Router();

// Middleware
const validate = require('../middleware/validate');
const { authLimiter, refreshLimiter, usernameCheckLimiter, otpLimiter, passwordResetLimiter } = require('../middleware/rateLimit');
const { protect } = require('../middleware/authMiddleware');

// Validators
const {
  registerSchema,
  loginSchema,
  verifyOtpSchema,
  resendOtpSchema,
  requestResetSchema,
  resetPasswordSchema,
  googleLoginSchema,
} = require('../validators/authValidator');

// Controller
const authController = require('../controllers/authController');

// ==========================================
// PUBLIC ROUTES
// ==========================================

// Check username availability
router.get('/check-username', usernameCheckLimiter, authController.checkUsername);

// Register
router.post(
  '/register',
  authLimiter,
  validate(registerSchema),
  authController.register
);

// Verify OTP
router.post(
  '/verify-otp',
  otpLimiter,
  validate(verifyOtpSchema),
  authController.verifyOtp
);

// Resend Verification OTP
router.post(
  '/resend-otp',
  otpLimiter,
  validate(resendOtpSchema),
  authController.resendOtp
);

// Login
router.post(
  '/login',
  authLimiter,
  validate(loginSchema),
  authController.login
);

// Google Login
router.post(
  '/google-login',
  authLimiter,
  validate(googleLoginSchema),
  authController.googleLogin
);

// Refresh Token
router.post(
  '/refresh',
  refreshLimiter,
  authController.refresh
);

// Request Password Reset
router.post(
  '/request-reset',
  passwordResetLimiter,
  validate(requestResetSchema),
  authController.requestPasswordReset
);

// Reset Password
router.post(
  '/reset-password',
  passwordResetLimiter,
  validate(resetPasswordSchema),
  authController.resetPassword
);

// TOTP Authenticator 2FA Challenge (during login)
router.post(
  '/2fa/totp/challenge',
  otpLimiter,
  authController.verifyTotpLogin
);

// ==========================================
// PROTECTED ROUTES
// ==========================================

// Logout
router.post(
  '/logout',
  protect,
  authController.logout
);

// Logout All Other Sessions
router.post(
  '/logout-all',
  protect,
  authController.logoutAll
);

// TOTP Authenticator 2FA Management
router.post('/2fa/totp/setup', protect, authController.setupTotp);
router.post('/2fa/totp/verify', protect, authController.verifyTotpSetup);
router.post('/2fa/totp/disable', protect, authController.disableTotp);

module.exports = router;