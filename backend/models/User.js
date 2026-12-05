// backend/models/User.js

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    username: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true // Critically indexed for high-volume username lookups
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true // Critically indexed for high-volume email lookups
    },

    password: {
      type: String,
      required: function() { 
        // Dynamic condition: password property is required only if the profile isn't authenticating via Google OAuth
        return !this.googleId; 
      }
    },

    avatar: {
      type: String,
      default: ''
    },
    avatarCleared: {
      type: Boolean,
      default: false
    },

    coverPhoto: {
      type: String,
      default: ''
    },

    bio: {
      type: String,
      default: ''
    },

    location: {
      type: String,
      trim: true,
      default: ''
    },

    website: {
      type: String,
      default: ''
    },

    followers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],

    following: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],

    blockedUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
      }
    ],

    role: {
      type: String,
      enum: ['user', 'admin', 'moderator', 'banned'],
      default: 'user'
    },

    isBanned: {
      type: Boolean,
      default: false
    },

    isFounder: {
      type: Boolean,
      default: false
    },

    isVerified: {
      type: Boolean,
      default: false
    },

    // ==========================================
    // EXTRA FUNCTIONAL SYSTEMS
    // ==========================================

    // --- Wallet & Economy System ---
    wallet: {
      balance: { type: Number, default: 0 },
      promoBalance: { type: Number, default: 0 },
      earnedBalance: { type: Number, default: 0 },
      totalSent: { type: Number, default: 0 },
      totalReceived: { type: Number, default: 0 }
    },
    walletPin: { type: String, select: false }, // Hashed PIN for transactions
    lastAirdrop: { type: Date },
    lastDailyBonus: { type: Date },
    referralCode: { type: String, unique: true, sparse: true },
    referredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    referralBonusGiven: { type: Boolean, default: false },
    purchasedItems: [
      {
        item: { type: mongoose.Schema.Types.ObjectId },
        title: String,
        price: Number,
        image: String,
        purchasedAt: { type: Date, default: Date.now }
      }
    ],

    // --- Gamification & Social ---
    streak: {
      count: { type: Number, default: 1 },
      lastActiveDate: { type: Date, default: Date.now },
      bestStreak: { type: Number, default: 1 }
    },
    dailyQuests: [
      {
        id: String,
        title: String,
        reward: Number,
        completed: { type: Boolean, default: false },
        claimed: { type: Boolean, default: false },
        progress: { type: Number, default: 0 },
        target: { type: Number, default: 1 }
      }
    ],
    passkeyCredentials: [
      {
        credentialId: String,
        publicKey: String,
        counter: Number,
        transports: [String],
        createdAt: { type: Date, default: Date.now }
      }
    ],
    xp: { type: Number, default: 0 },
    level: { type: Number, default: 1 },
    badges: [{ type: String }],
    nftPfpUrl: { type: String },
    profileCompletion: { type: Number, default: 20 },
    profession: { type: String, maxlength: 80, default: '' },
    interests: [{ type: String }],
    accountCategory: { type: String, enum: ['personal', 'creator', 'business'], default: 'personal' },
    dateOfBirth: { type: Date },
    socialLinks: {
      twitter: { type: String, default: '' },
      instagram: { type: String, default: '' },
      linkedin: { type: String, default: '' }
    },

    // --- Profile Visibility & Status ---
    privateProfile: { type: Boolean, default: false },
    userStatus: { type: String, default: 'online' },
    dailyNote: {
      text: { type: String, maxlength: 80, default: '' },
      emoji: { type: String, default: '💭' },
      createdAt: { type: Date, default: Date.now },
      expiresAt: { type: Date }
    },
    pinnedPost: { type: mongoose.Schema.Types.ObjectId, ref: 'Post' },
    closeFriends: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    mutedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    restrictedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    favorites: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    mutedKeywords: [{ type: String }],
    recentSearches: [
      {
        query: { type: String, maxlength: 100 },
        type: { type: String, default: 'all' },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    privacySettings: {
      showActivityStatus: { type: Boolean, default: true },
      showReadReceipts: { type: Boolean, default: true },
      allowMessagesFrom: { type: String, enum: ['everyone', 'followers', 'none'], default: 'everyone' },
      allowMentionsFrom: { type: String, enum: ['everyone', 'followers', 'none'], default: 'everyone' },
      allowTagging: { type: Boolean, default: true },
      searchEngineIndexing: { type: Boolean, default: true }
    },

    // --- Location & Geo-queries ---
    geo: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: [0, 0] } // [longitude, latitude]
    },

    // --- Security & Auth (2FA / Sessions / Push) ---
    is2FAEnabled: { type: Boolean, default: false },
    twoFactorAuth: {
      enabled: { type: Boolean, default: false },
      method: { type: String, enum: ['email', 'totp'], default: 'email' },
      secret: { type: String, select: false },
      pendingSecret: { type: String, select: false },
      backupCodes: { type: [String], default: [], select: false }
    },
    refreshToken: { type: String, select: false },
    refreshTokens: { type: [String], default: [], select: false },
    previousRefreshTokens: {
      type: [{ hash: String, expiresAt: Date }],
      default: [],
      select: false,
    },
    registrationIp: { type: String, select: false },
    tempOtp: { type: String, select: false },
    resetOtp: { type: String, select: false },
    resetOtpExpires: { type: Date, select: false },
    otpAttempts: { type: Number, default: 0, select: false },
    otpLockedUntil: { type: Date, select: false },
    googleId: { type: String, unique: true, sparse: true }, // Added sparse flag configuration for partial validation indexing on federated signups
    notificationSettings: {
      likes: { type: Boolean, default: true },
      comments: { type: Boolean, default: true },
      follows: { type: Boolean, default: true },
      messages: { type: Boolean, default: true },
      mentions: { type: Boolean, default: true },
      groups: { type: Boolean, default: true },
      quietHours: {
        enabled: { type: Boolean, default: false },
        startHour: { type: Number, default: 22, min: 0, max: 23 },
        endHour: { type: Number, default: 7, min: 0, max: 23 },
        tzOffset: { type: Number, default: -330 }
      }
    },
    consent: {
      termsAcceptedAt: { type: Date },
      privacyAcceptedAt: { type: Date },
      cookiesAcceptedAt: { type: Date },
      marketingOptIn: { type: Boolean, default: false }
    },
    pushSubscriptions: [{
      endpoint: String,
      keys: {
        p256dh: String,
        auth: String
      }
    }],

    // --- Account Deletion & Deactivation State ---
    isDeactivated: { type: Boolean, default: false },
    deactivatedAt: { type: Date },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date }
  },
  {
    timestamps: true
  }
);

// ==========================================
// DB INDEXES
// ==========================================

// Critical index required for $near and geo-spatial queries
userSchema.index({ geo: '2dsphere' });

// Optimized Compound/Standard Time-Series Query Indexing
userSchema.index({ createdAt: -1 });

// ==========================================
// PASSWORD HASH
// ==========================================

userSchema.pre(
  'save',
  async function (next) {
    if (!this.referralCode) {
      const crypto = require('crypto');
      const prefix = String(this.username || 'SV').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 4) || 'SV';
      this.referralCode = `${prefix}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    }

    if (!this.isModified('password') || !this.password) {
      return next();
    }

    try {
      const salt = await bcrypt.genSalt(10);
      this.password = await bcrypt.hash(this.password, salt);
      next();
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// PASSWORD COMPARE
// ==========================================

userSchema.methods.matchPassword =
  async function (enteredPassword) {
    if (!this.password) return false; // Prevent comparison if user is an exclusive OAuth signup without a password
    return bcrypt.compare(
      enteredPassword,
      this.password
    );
  };

// ==========================================

module.exports =
  mongoose.models.User ||
  mongoose.model(
    'User',
    userSchema
  );