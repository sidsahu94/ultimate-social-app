// backend/controllers/usersController.js
const User = require('../models/User');
const Post = require('../models/Post');
const FollowRequest = require('../models/FollowRequest');
const Notification = require('../models/Notification');
const cloudinaryUtil = require('../utils/cloudinary');
const createNotification = require('../utils/notify');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const mongoose = require('mongoose');
const Session = require('../models/Session');
const LoginHistory = require('../models/LoginHistory');

const calculateCompletion = (user) => {
    let score = 20;
    if (user.avatar) score += 20;
    if (user.bio) score += 20;
    if (user.location) score += 10;
    if (user.website) score += 10;
    if (user.coverPhoto) score += 20;
    return Math.min(score, 100);
};

const handleUpload = async (files, fieldName) => {
  if (files && files[fieldName] && files[fieldName][0]) {
    const file = files[fieldName][0];
    try {
      const res = await cloudinaryUtil.uploads(file.path);
      try { fs.unlinkSync(file.path); } catch (e) {}
      return res.secure_url;
    } catch (e) {
      return `/uploads/${path.basename(file.path)}`;
    }
  }
  return null;
};

exports.getMe = async (req, res) => {
  try {
    const me = await User.findById(req.user._id).select('-password');
    res.json({ success: true, data: me });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.getUserById = async (req, res) => {
  try {
    const targetId = req.params.id;
    let user;
    if (targetId === "me" && req.user) {
      user = await User.findById(req.user._id).select("-password").lean();
    } else if (mongoose.Types.ObjectId.isValid(targetId)) {
      user = await User.findById(targetId).select("-password").lean();
    }
    if (!user) {
      user = await User.findOne({ username: String(targetId).toLowerCase() }).select("-password").lean();
    }
    if (!user || user.isDeleted || user.role === 'banned' || user.isBanned) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (req.user) {
        const me = await User.findById(req.user._id).select('blockedUsers mutedUsers restrictedUsers favorites closeFriends following role');
        const targetUserDoc = await User.findById(user._id).select('blockedUsers');
        
        if (targetUserDoc?.blockedUsers?.map(String).includes(String(req.user._id))) {
            return res.status(404).json({ success: false, message: 'User not found' }); 
        }

        if (me?.blockedUsers?.map(String).includes(String(user._id))) {
            user.isBlockedByMe = true;
        }
        user.isMutedByMe = me?.mutedUsers?.map(String).includes(String(user._id)) || false;
        user.isRestrictedByMe = me?.restrictedUsers?.map(String).includes(String(user._id)) || false;
        user.isFavoriteByMe = me?.favorites?.map(String).includes(String(user._id)) || false;
        user.isCloseFriend = me?.closeFriends?.map(String).includes(String(user._id)) || false;

        user.isFollowing = me?.following?.map(String).includes(String(user._id)) || false;
        user.isMe = String(req.user._id) === String(user._id);
    } else {
        if (user.privateProfile && Array.isArray(user.blockedUsers) && user.blockedUsers.length > 0) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }
        user.isFollowing = false;
        user.isMe = false;
    }

    if (user.isDeactivated && !user.isMe && req.user?.role !== 'admin') {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (user.privateProfile && !user.isFollowing && !user.isMe && req.user?.role !== 'admin') {
         return res.json({
             success: true,
             data: {
                 _id: user._id,
                 name: user.name,
                 username: user.username,
                 avatar: user.avatar,
                 isVerified: user.isVerified,
                 isPrivateRestricted: true,
                 privateProfile: true,
                 followersCount: (user.followers || []).length,
                 followingCount: (user.following || []).length,
                 isFollowing: false,
                 isMe: false
             }
         });
    }

    user.followersCount = (user.followers || []).length;
    user.followingCount = (user.following || []).length;

    // Sanitize sensitive personal data if viewing someone else's profile
    if (!user.isMe && req.user?.role !== 'admin') {
      delete user.email;
      delete user.wallet;
      delete user.walletPin;
      delete user.geo;
      delete user.pushSubscriptions;
      delete user.blockedUsers;
      delete user.mutedUsers;
      delete user.restrictedUsers;
      delete user.favorites;
      delete user.mutedKeywords;
      delete user.recentSearches;
      delete user.closeFriends;
      delete user.notificationSettings;
      delete user.passkeyCredentials;
      delete user.twoFactorAuth;
      delete user.refreshToken;
      delete user.refreshTokens;
      delete user.previousRefreshTokens;
      delete user.otpAttempts;
      delete user.otpLockedUntil;
      delete user.googleId;
      delete user.dateOfBirth;
      delete user.followers;
      delete user.following;
      if (user.privacySettings?.showActivityStatus === false) {
        delete user.userStatus;
      }
    }

    res.json({ success: true, data: user });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.searchUsers = async (req, res) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.json({ success: true, data: { users: [] } });

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');

    let blockedIds = [];
    if (req.user) {
      const [me, blockers] = await Promise.all([
        User.findById(req.user._id).select('blockedUsers').lean(),
        User.find({ blockedUsers: req.user._id }).select('_id').lean(),
      ]);
      blockedIds = [...(me?.blockedUsers || []), ...(blockers || []).map((b) => b._id)];
    }

    const users = await User.find({
      $or: [
        { name: { $regex: regex } },
        { username: { $regex: regex } }
      ],
      isDeleted: { $ne: true },
      role: { $ne: 'banned' },
      ...(blockedIds.length ? { _id: { $nin: blockedIds } } : {}),
    })
      .select('_id name username avatar isVerified privateProfile')
      .limit(30)
      .lean();

    res.json({ success: true, data: { users } });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Search error' });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    let targetParam = req.params.id;
    if (targetParam === "me" && req.user) {
      targetParam = String(req.user._id);
    }
    let currentUser;
    if (mongoose.Types.ObjectId.isValid(targetParam)) {
      currentUser = await User.findById(targetParam);
    } else {
      currentUser = await User.findOne({ username: targetParam });
    }
    if (!currentUser) return res.status(404).json({ success: false, message: "User not found" });

    // Hardware Enclave Lockdown: If target account is Founder/Admin, ONLY that exact authenticated user can modify it
    if (currentUser.role === 'admin' || currentUser.email === 'teamuniversal49@gmail.com' || currentUser.email === 'admin@socialapp.com') {
      if (req.user._id.toString() !== currentUser._id.toString()) {
        return res.status(403).json({
          success: false,
          message: 'Access Denied: Founder & Admin profile is hardware-locked. Unauthorized modifications are prohibited.',
        });
      }
    } else if (req.user._id.toString() !== currentUser._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const sanitizeUrl = (u) => {
      const s = String(u || '').trim();
      if (!s) return '';
      if (/^https?:\/\//i.test(s)) return s.slice(0, 300);
      if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(s) && !s.includes(':')) return `https://${s}`.slice(0, 300);
      return null;
    };

    const updates = {};
    if (req.body.name !== undefined) {
      const cleanName = String(req.body.name || '').trim().slice(0, 60);
      if (cleanName) updates.name = cleanName;
    }
    if (req.body.bio !== undefined) updates.bio = String(req.body.bio || '').trim().slice(0, 300);
    if (req.body.website !== undefined) {
      const cleanSite = sanitizeUrl(req.body.website);
      if (cleanSite === null) {
        return res.status(400).json({ success: false, message: 'Website must be a valid HTTP or HTTPS URL' });
      }
      updates.website = cleanSite;
    }
    if (req.body.location !== undefined) updates.location = String(req.body.location || '').trim().slice(0, 80);

    if (
      req.body['socialLinks[twitter]'] !== undefined ||
      req.body['socialLinks[instagram]'] !== undefined ||
      req.body['socialLinks[linkedin]'] !== undefined
    ) {
      const existingLinks = currentUser.socialLinks?.toObject?.() || currentUser.socialLinks || {};
      const nextTwitter = req.body['socialLinks[twitter]'] !== undefined ? sanitizeUrl(req.body['socialLinks[twitter]']) : existingLinks.twitter;
      const nextInsta = req.body['socialLinks[instagram]'] !== undefined ? sanitizeUrl(req.body['socialLinks[instagram]']) : existingLinks.instagram;
      const nextLinkedin = req.body['socialLinks[linkedin]'] !== undefined ? sanitizeUrl(req.body['socialLinks[linkedin]']) : existingLinks.linkedin;
      if (nextTwitter === null || nextInsta === null || nextLinkedin === null) {
        return res.status(400).json({ success: false, message: 'Social links must use HTTP or HTTPS URLs' });
      }
      updates.socialLinks = {
        ...existingLinks,
        ...(req.body['socialLinks[twitter]'] !== undefined ? { twitter: nextTwitter } : {}),
        ...(req.body['socialLinks[instagram]'] !== undefined ? { instagram: nextInsta } : {}),
        ...(req.body['socialLinks[linkedin]'] !== undefined ? { linkedin: nextLinkedin } : {}),
      };
    }

    if (req.body.isPrivate !== undefined) {
      updates.privateProfile = (req.body.isPrivate === 'true' || req.body.isPrivate === true);
    }

    if (req.files) {
      const avatarUrl = await handleUpload(req.files, 'avatar');
      if (avatarUrl) {
        if (currentUser.avatar) cloudinaryUtil.deleteFile(currentUser.avatar).catch(() => {});
        updates.avatar = avatarUrl;
        updates.avatarCleared = false;
      }

      const coverUrl = await handleUpload(req.files, 'coverPhoto');
      if (coverUrl) {
        if (currentUser.coverPhoto) cloudinaryUtil.deleteFile(currentUser.coverPhoto).catch(() => {});
        updates.coverPhoto = coverUrl;
      }
    }

    if (req.body.deleteAvatar === 'true') {
        if (currentUser.avatar) cloudinaryUtil.deleteFile(currentUser.avatar).catch(() => {});
        updates.avatar = '';
        updates.avatarCleared = true;
    }

    // If switching from private to public, clear stale pending follow requests automatically
    if (currentUser.privateProfile === true && updates.privateProfile === false) {
      const pendingReqs = await FollowRequest.find({ to: currentUser._id, status: 'pending' }).lean();
      if (pendingReqs.length > 0) {
        const followerIds = pendingReqs.map((r) => r.from);
        await Promise.all([
          User.updateOne({ _id: currentUser._id }, { $addToSet: { followers: { $each: followerIds } } }),
          User.updateMany({ _id: { $in: followerIds } }, { $addToSet: { following: currentUser._id } }),
          FollowRequest.updateMany({ to: currentUser._id, status: 'pending' }, { $set: { status: 'accepted' } }),
        ]);
      }
    }

    // User already loaded
    const baseUser = currentUser;
    const merged = { ...(currentUser.toObject ? currentUser.toObject() : currentUser), ...updates };
    updates.profileCompletion = calculateCompletion(merged);

    const user = await User.findByIdAndUpdate(currentUser._id, updates, { new: true }).select('-password');
    res.json({ success: true, data: user });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Update failed' });
  }
};

exports.updateStatus = async (req, res) => {
    try {
        const ALLOWED_STATUSES = ['Online', 'Busy', 'Away', 'Offline', 'Focus'];
        const raw = String(req.body.status || '').trim().slice(0, 32);
        if (!raw) return res.status(400).json({ success: false, message: 'Status required' });
        const normalized = ALLOWED_STATUSES.find((s) => s.toLowerCase() === raw.toLowerCase()) || raw;
        
        const user = await User.findByIdAndUpdate(req.user._id, { userStatus: normalized }, { new: true }).select('userStatus');
        res.json({ success: true, data: user });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Error updating status' });
    }
};

exports.updateSettings = async (req, res) => {
    try {
        const settings = req.body;
        const user = await User.findById(req.user._id);
        
        if (
          settings.likes !== undefined ||
          settings.comments !== undefined ||
          settings.follows !== undefined ||
          settings.messages !== undefined ||
          settings.mentions !== undefined ||
          settings.groups !== undefined ||
          settings.quietHours !== undefined
        ) {
             const existingNotif = user.notificationSettings?.toObject?.() || user.notificationSettings || {};
             const nextQh = settings.quietHours && typeof settings.quietHours === 'object'
               ? {
                   enabled: Boolean(settings.quietHours.enabled),
                   startHour: Math.min(23, Math.max(0, Number(settings.quietHours.startHour ?? existingNotif.quietHours?.startHour ?? 22))),
                   endHour: Math.min(23, Math.max(0, Number(settings.quietHours.endHour ?? existingNotif.quietHours?.endHour ?? 7))),
                   tzOffset: Math.min(840, Math.max(-840, Number(settings.quietHours.tzOffset ?? existingNotif.quietHours?.tzOffset ?? -330))),
                 }
               : existingNotif.quietHours;
             user.notificationSettings = {
               ...existingNotif,
               ...(settings.likes !== undefined ? { likes: Boolean(settings.likes) } : {}),
               ...(settings.comments !== undefined ? { comments: Boolean(settings.comments) } : {}),
               ...(settings.follows !== undefined ? { follows: Boolean(settings.follows) } : {}),
               ...(settings.messages !== undefined ? { messages: Boolean(settings.messages) } : {}),
               ...(settings.mentions !== undefined ? { mentions: Boolean(settings.mentions) } : {}),
               ...(settings.groups !== undefined ? { groups: Boolean(settings.groups) } : {}),
               ...(nextQh ? { quietHours: nextQh } : {}),
             };
        }

        if (req.body.is2FAEnabled !== undefined) {
            const want2FA = Boolean(req.body.is2FAEnabled);
            // Require password re-authentication before disabling 2FA on password-protected accounts
            if (!want2FA && user.is2FAEnabled) {
                const userWithPass = await User.findById(req.user._id).select('+password');
                if (userWithPass?.password) {
                    const providedPassword = req.body.password || req.body.currentPassword || '';
                    if (!providedPassword) {
                        return res.status(403).json({ success: false, message: 'Password confirmation is required to disable 2FA' });
                    }
                    const ok = await bcrypt.compare(String(providedPassword), userWithPass.password);
                    if (!ok) {
                        return res.status(401).json({ success: false, message: 'Incorrect password' });
                    }
                }
            }
            user.is2FAEnabled = want2FA;
        }

        await user.save();
        res.json({
            success: true,
            data: { notificationSettings: user.notificationSettings, is2FAEnabled: user.is2FAEnabled }
        });
    } catch (e) {
        res.status(500).json({ success: false, message: 'Error updating settings' });
    }
};

exports.pinPost = async (req, res) => {
    try {
        const { postId } = req.body;
        if (!postId || !mongoose.Types.ObjectId.isValid(String(postId))) {
            return res.status(400).json({ success: false, message: "Invalid post ID" });
        }

        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });

        if (user.pinnedPost && String(user.pinnedPost) === String(postId)) {
            user.pinnedPost = null;
        } else {
            const ownsPost = await Post.exists({
              _id: postId,
              user: req.user._id,
              isDraft: { $ne: true },
              isArchived: { $ne: true },
              isFlagged: { $ne: true },
            });
            if (!ownsPost) {
                return res.status(403).json({ success: false, message: "Post not found or cannot be pinned" });
            }
            user.pinnedPost = postId;
        }
        
        await user.save();
        res.json({ success: true, data: { pinnedPost: user.pinnedPost } });
    } catch (e) {
        res.status(500).json({ success: false, message: "Failed to pin post" });
    }
};

exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password +refreshToken +refreshTokens');

    if (user.password) {
        if (!currentPassword) return res.status(400).json({ success: false, message: 'Current password required' });
        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) return res.status(400).json({ success: false, message: 'Incorrect current password' });
    }

    if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({ success: false, message: 'New password must be 6+ chars' });
    }

    user.password = newPassword;
    // Revoke all active sessions on password change
    user.refreshToken = null;
    user.refreshTokens = [];
    await user.save();

    try {
      const redisClient = require('../config/redis');
      const authHeader = req.headers.authorization;
      const bearerToken = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;
      if (bearerToken) {
        await redisClient.setEx(`blacklist:${bearerToken}`, '1', 900).catch(() => {});
      }
    } catch (_) {}

    const io = req.app.get('io') || global.io;
    if (io) io.to(String(user._id)).emit('auth:force_logout');

    res.clearCookie('jwt', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? (process.env.COOKIE_SAMESITE || 'lax') : 'lax',
      path: '/',
    });

    res.json({ success: true, message: 'Password updated and other sessions revoked' });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.updatePassword = exports.changePassword;

exports.followToggle = async (req, res) => {
  try {
    const targetId = req.params.id;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(String(targetId))) {
      return res.status(400).json({ message: "Invalid user ID" });
    }
    if (String(targetId) === String(myId)) {
      return res.status(400).json({ message: "You cannot follow yourself" });
    }

    const [targetUser, me] = await Promise.all([
      User.findById(targetId),
      User.findById(myId),
    ]);

    if (!targetUser || !me || targetUser.isDeleted || targetUser.role === 'banned') {
      return res.status(404).json({ message: "User not found" });
    }

    const targetBlockedMe = (targetUser.blockedUsers || []).map(String).includes(String(myId));
    const iBlockedTarget = (me.blockedUsers || []).map(String).includes(String(targetId));
    if (targetBlockedMe || iBlockedTarget) {
      return res.status(403).json({ message: "Action unavailable for blocked user" });
    }

    const isFollowing = (me.following || []).map(String).includes(String(targetId));

    if (isFollowing) {
      await User.findByIdAndUpdate(myId, { $pull: { following: targetId } });
      await User.findByIdAndUpdate(targetId, { $pull: { followers: myId } });
      return res.json({ message: "Unfollowed successfully", isFollowing: false });
    } else {
      if (targetUser.privateProfile) {
        const upsertedReq = await FollowRequest.findOneAndUpdate(
          { from: myId, to: targetId, status: 'pending' },
          { $setOnInsert: { from: myId, to: targetId, status: 'pending' } },
          { upsert: true, new: false }
        );
        if (upsertedReq) {
          return res.status(400).json({ message: "Follow request already sent" });
        }

        await createNotification(req, {
          toUser: targetId,
          type: 'follow_request',
          message: `${me.name} requested to follow you.`,
          data: { link: '/follow-requests', fromUserId: myId }
        }).catch(() => {});
        return res.json({ message: "Follow request sent", isRequested: true });
      }

      await User.findByIdAndUpdate(myId, { $addToSet: { following: targetId } });
      await User.findByIdAndUpdate(targetId, { $addToSet: { followers: myId } });
      await createNotification(req, {
        toUser: targetId,
        type: 'follow',
        message: `${me.name} started following you.`,
        data: { link: `/profile/${myId}`, fromUserId: myId }
      }).catch(() => {});
      return res.json({ message: "Followed successfully", isFollowing: true });
    }
  } catch (error) {
    res.status(500).json({ message: "Server error processing follow request" });
  }
};

exports.blockUser = async (req, res) => {
  try {
    const targetId = req.params.id;
    const myId = req.user._id;

    const me = await User.findById(myId);
    if (!me) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const isBlocked = (me.blockedUsers || []).map(String).includes(String(targetId));

    if (isBlocked) {
      await User.findByIdAndUpdate(myId, { $pull: { blockedUsers: targetId } });
    } else {
      await User.findByIdAndUpdate(myId, {
        $addToSet: { blockedUsers: targetId },
        $pull: { following: targetId, followers: targetId }
      });
      await User.findByIdAndUpdate(targetId, {
        $pull: { followers: myId, following: myId }
      });
      await FollowRequest.deleteMany({
        $or: [{ from: myId, to: targetId }, { from: targetId, to: myId }]
      });
    }
    res.json({ success: true, data: { blocked: !isBlocked } });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error blocking user' });
  }
};

exports.updateCloseFriends = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const rawIds = Array.isArray(req.body.userIds) ? req.body.userIds : [];
    const validUniqueIds = [...new Set(rawIds.map(String).filter((id) => mongoose.Types.ObjectId.isValid(id)))].slice(0, 100);
    user.closeFriends = validUniqueIds;
    await user.save();

    const populated = await User.findById(user._id).select('closeFriends').populate('closeFriends', 'name avatar');
    res.json({ success: true, data: { closeFriends: populated.closeFriends || [] } });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error updating close friends' });
  }
};

exports.getFollowers = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 0;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);

    const user = await User.findById(req.params.id);
    if (!user || user.isDeleted || user.role === 'banned') return res.status(404).json({ success: false, message: 'User not found' });

    const requesterId = req.user ? String(req.user._id) : null;
    const isOwner = requesterId === String(user._id);
    const isAdmin = req.user?.role === 'admin';
    const isFollower = requesterId && Array.isArray(user.followers) && user.followers.map(String).includes(requesterId);

    if (user.privateProfile && !isOwner && !isAdmin && !isFollower) {
      return res.status(403).json({ success: false, message: 'This account is private. Follow this user to see their followers.' });
    }

    const me = requesterId ? await User.findById(requesterId).select('blockedUsers').lean() : null;
    const blockedSet = new Set((me?.blockedUsers || []).map(String));

    const total = (user.followers || []).length;
    await user.populate({
      path: 'followers',
      match: { isDeleted: { $ne: true }, role: { $ne: 'banned' } },
      select: 'name username avatar role isVerified',
      options: { skip: page * limit, limit: limit }
    });
    const list = (user.followers || []).filter((f) => f && !blockedSet.has(String(f._id)));

    res.json({ success: true, data: list, total, hasMore: (page + 1) * limit < total });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error fetching followers' });
  }
};

exports.getFollowing = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 0;
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);

    const user = await User.findById(req.params.id);
    if (!user || user.isDeleted || user.role === 'banned') return res.status(404).json({ success: false, message: 'User not found' });

    const requesterId = req.user ? String(req.user._id) : null;
    const isOwner = requesterId === String(user._id);
    const isAdmin = req.user?.role === 'admin';
    const isFollower = requesterId && Array.isArray(user.followers) && user.followers.map(String).includes(requesterId);

    if (user.privateProfile && !isOwner && !isAdmin && !isFollower) {
      return res.status(403).json({ success: false, message: 'This account is private. Follow this user to see who they follow.' });
    }

    const me = requesterId ? await User.findById(requesterId).select('blockedUsers').lean() : null;
    const blockedSet = new Set((me?.blockedUsers || []).map(String));

    const total = (user.following || []).length;
    await user.populate({
      path: 'following',
      match: { isDeleted: { $ne: true }, role: { $ne: 'banned' } },
      select: 'name username avatar role isVerified',
      options: { skip: page * limit, limit: limit }
    });
    const list = (user.following || []).filter((f) => f && !blockedSet.has(String(f._id)));

    res.json({ success: true, data: list, total, hasMore: (page + 1) * limit < total });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error fetching following' });
  }
};

exports.getBlockedUsers = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate('blockedUsers', 'name username avatar');
    res.json({ success: true, data: user.blockedUsers || [] });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error fetching blocked users' });
  }
};

exports.getFollowRequests = async (req, res) => {
  try {
    const reqs = await FollowRequest.find({ to: req.user._id, status: 'pending' })
      .populate('from', 'name username avatar')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: reqs });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error fetching requests' });
  }
};

exports.acceptFollowRequest = async (req, res) => {
  try {
    const fr = await FollowRequest.findOneAndUpdate(
      { _id: req.params.id, to: req.user._id, status: 'pending' },
      { $set: { status: 'accepted' } },
      { new: false }
    );
    if (!fr) {
      const existing = await FollowRequest.findById(req.params.id).select('to status').lean();
      if (!existing) return res.status(404).json({ success: false, message: 'Request not found' });
      if (String(existing.to) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to accept this request' });
      }
      return res.json({ success: true, message: 'Request already processed' });
    }

    const [me, them] = await Promise.all([
      User.findById(req.user._id).select('name').lean(),
      User.findById(fr.from).select('_id').lean(),
    ]);
    if (!them) return res.status(404).json({ success: false, message: 'Requester no longer exists' });

    await Promise.all([
      User.updateOne({ _id: req.user._id }, { $addToSet: { followers: them._id } }),
      User.updateOne({ _id: them._id }, { $addToSet: { following: req.user._id } }),
    ]);
    
    await createNotification(req, {
        toUser: them._id,
        type: 'system',
        message: `${me?.name || 'User'} accepted your follow request.`,
        data: { link: `/profile/${req.user._id}` }
    });

    res.json({ success: true, message: 'Request approved' });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error accepting request' });
  }
};

exports.declineFollowRequest = async (req, res) => {
  try {
    const fr = await FollowRequest.findById(req.params.id);
    if (!fr) return res.status(404).json({ success: false, message: 'Request not found' });
    if (String(fr.to) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized to decline this request' });
    }
    fr.status = 'declined';
    await fr.save();
    res.json({ success: true, message: 'Request declined' });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error declining request' });
  }
};

exports.approveRequest = exports.acceptFollowRequest;
exports.rejectRequest = exports.declineFollowRequest;

exports.deleteAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const { password, confirmText } = req.body || {};
    const existing = await User.findById(userId).select('+password');
    if (!existing) return res.status(404).json({ success: false, message: 'User not found' });

    if (existing.password) {
      if (!password) {
        return res.status(400).json({ success: false, message: 'Password confirmation is required to delete your account' });
      }
      const ok = await bcrypt.compare(String(password), existing.password);
      if (!ok) return res.status(401).json({ success: false, message: 'Incorrect password confirmation' });
    } else if (confirmText !== 'DELETE') {
      return res.status(400).json({ success: false, message: 'Type DELETE confirmation required' });
    }

    const scrubSuffix = `${userId}_${Date.now()}`;
    await User.findByIdAndUpdate(userId, {
      isDeleted: true,
      deletedAt: new Date(),
      name: 'Deleted User',
      username: `deleted_${scrubSuffix}`,
      bio: '',
      location: '',
      website: '',
      avatar: '',
      coverPhoto: '',
      googleId: null,
      registrationIp: '',
      dailyNote: { text: '', emoji: '', expiresAt: null },
      email: `deleted_${scrubSuffix}@deleted.com`,
      wallet: { balance: 0, promoBalance: 0, earnedBalance: 0, totalSent: 0, totalReceived: 0 },
      walletPin: undefined,
      passkeyCredentials: [],
      refreshToken: null,
      refreshTokens: [],
      previousRefreshTokens: [],
      is2FAEnabled: false,
      pushSubscriptions: []
    });

    const Reel = require('../models/Reel');
    const Story = require('../models/Story');
    const ShopItem = require('../models/ShopItem');
    const Group = require('../models/Group');
    await Promise.all([
      Post.deleteMany({ user: userId, isDraft: true }),
      Post.updateMany({ user: userId }, { $set: { isArchived: true } }),
      Post.updateMany(
        { $or: [{ collaborators: userId }, { pendingCollaborators: userId }] },
        { $pull: { collaborators: userId, pendingCollaborators: userId } }
      ),
      Reel.deleteMany({ user: userId }),
      Story.deleteMany({ user: userId }),
      ShopItem.updateMany({ createdBy: userId }, { $set: { stock: 0 } }),
      FollowRequest.deleteMany({ $or: [{ from: userId }, { to: userId }] }),
      Group.updateMany(
        { $or: [{ members: userId }, { admins: userId }] },
        { $pull: { members: userId, admins: userId } }
      ),
      User.updateMany(
        { $or: [{ followers: userId }, { following: userId }] },
        { $pull: { followers: userId, following: userId } }
      ),
    ]);

    const io = req.app.get('io');
    if (io) io.to(userId.toString()).emit('auth:force_logout');

    res.json({ success: true, message: 'Account deactivated, personal profile scrubbed, and social links removed.' });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.deleteMe = exports.deleteAccount;

// ==========================================
// DAILY QUESTS & PRESTIGE STREAKS
// ==========================================
const DEFAULT_QUESTS = [
  { id: 'daily_checkin', title: 'Daily Platform Check-In', reward: 15, target: 1 },
  { id: 'drop_story', title: 'Drop a 24h Story to Friends', reward: 25, target: 1 },
  { id: 'tip_creator', title: 'Send a Creator Tip on Reels', reward: 15, target: 1 },
  { id: 'send_dm', title: 'Send a Direct Message', reward: 10, target: 1 }
];

exports.getDailyQuests = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const rawTz = Number(req.query.tzOffset);
    const tzOffsetMin = Number.isFinite(rawTz) ? Math.min(Math.max(rawTz, -840), 840) : -330; // Default IST (UTC+5:30)
    const now = new Date();
    const localNow = new Date(now.getTime() - tzOffsetMin * 60000);
    const localMidnight = new Date(Date.UTC(localNow.getUTCFullYear(), localNow.getUTCMonth(), localNow.getUTCDate()));
    const todayStart = new Date(localMidnight.getTime() + tzOffsetMin * 60000);
    const lastDate = user.streak?.lastActiveDate ? new Date(user.streak.lastActiveDate) : null;
    const isNewDay = !lastDate || lastDate < todayStart;

    let streakCount = user.streak?.count || 1;
    if (lastDate) {
      const diffHours = (now - lastDate) / (1000 * 60 * 60);
      if (diffHours >= 24 && diffHours < 48) {
        streakCount += 1;
      } else if (diffHours >= 48) {
        streakCount = 1;
      }
    }

    const bestStreak = Math.max(streakCount, user.streak?.bestStreak || 1);
    user.streak = { count: streakCount, lastActiveDate: now, bestStreak };

    // Reset daily quests at midnight on a new calendar day (never pre-complete unpaid action quests)
    if (!user.dailyQuests || user.dailyQuests.length === 0 || isNewDay) {
      user.dailyQuests = DEFAULT_QUESTS.map(q => ({
        ...q,
        completed: q.id === 'daily_checkin',
        claimed: false,
        progress: q.id === 'daily_checkin' ? 1 : 0
      }));
    }

    // Evaluate real server-side progress for today's activity
    const Story = require('../models/Story');
    const Transaction = require('../models/Transaction');
    const Message = require('../models/Message');
    const Chat = require('../models/Chat');

    // Require direct message to a distinct peer (prevents self-DM / solo chat quest farming)
    const peerChats = await Chat.find({
      participants: { $elemMatch: { $eq: user._id } },
      'participants.1': { $exists: true },
    })
      .select('_id participants')
      .lean();
    const validPeerChatIds = peerChats
      .filter((c) => (c.participants || []).some((p) => String(p) !== String(user._id)))
      .map((c) => c._id);

    const [hasStory, hasTip, hasMessage] = await Promise.all([
      Story.exists({ user: user._id, createdAt: { $gte: todayStart } }),
      Transaction.exists({ user: user._id, type: 'debit', description: { $regex: /^(Tip to |Tipped |Superchat to |Unlocked exclusive media)/i }, createdAt: { $gte: todayStart } }),
      validPeerChatIds.length > 0
        ? Message.exists({ sender: user._id, chat: { $in: validPeerChatIds }, createdAt: { $gte: todayStart } })
        : Promise.resolve(false),
    ]);

    const completionMap = {
      daily_checkin: true,
      drop_story: Boolean(hasStory),
      tip_creator: Boolean(hasTip),
      send_dm: Boolean(hasMessage),
    };

    user.dailyQuests = user.dailyQuests.map((q) => {
      const qObj = q.toObject ? q.toObject() : { ...q };
      const isDone = completionMap[qObj.id] ?? qObj.completed;
      return {
        ...qObj,
        completed: Boolean(isDone),
        progress: isDone ? (qObj.target || 1) : (qObj.progress || 0),
      };
    });

    await user.save();
    return res.json({
      success: true,
      streak: user.streak,
      quests: user.dailyQuests
    });
  } catch (err) {
    console.error('getDailyQuests err:', err);
    return res.status(500).json({ success: false, message: 'Failed to fetch quests' });
  }
};

exports.claimDailyQuest = async (req, res) => {
  try {
    const { id } = req.params;
    const questMeta = DEFAULT_QUESTS.find((q) => q.id === id);
    const fallbackReward = questMeta?.reward || 15;

    // Inspect quest status first
    const existingUser = await User.findById(req.user._id).select('dailyQuests');
    if (!existingUser) return res.status(404).json({ success: false, message: 'User not found' });

    const quest = (existingUser.dailyQuests || []).find((q) => q.id === id);
    if (!quest) return res.status(404).json({ success: false, message: 'Quest not found' });
    if (!quest.completed) return res.status(400).json({ success: false, message: 'Complete the quest action first' });
    if (quest.claimed) return res.status(400).json({ success: false, message: 'Reward already claimed' });

    const reward = quest.reward || fallbackReward;
    const todayKey = new Date().toISOString().split('T')[0];

    // Atomic conditional update prevents concurrent double-claim races (promo-only non-withdrawable reward)
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        dailyQuests: { $elemMatch: { id, completed: true, claimed: false } }
      },
      {
        $set: { 'dailyQuests.$.claimed': true },
        $inc: {
          'wallet.balance': reward,
          'wallet.promoBalance': reward,
          'wallet.totalReceived': reward
        }
      },
      { new: true }
    );

    if (!updatedUser) {
      return res.status(400).json({ success: false, message: 'Reward already claimed or quest incomplete' });
    }

    const Transaction = require('../models/Transaction');
    await Transaction.create({
      user: updatedUser._id,
      amount: reward,
      type: 'credit',
      description: 'Daily Quest Reward: ' + quest.title,
      idempotencyKey: `quest:${updatedUser._id}:${id}:${todayKey}`
    }).catch(() => {});

    const io = req.app.get('io');
    if (io) io.to(updatedUser._id.toString()).emit('wallet:update', { balance: updatedUser.wallet.balance });

    return res.json({
      success: true,
      message: 'Claimed ' + reward + ' coins!',
      newBalance: updatedUser.wallet.balance,
      quests: updatedUser.dailyQuests
    });
  } catch (err) {
    console.error('claimDailyQuest err:', err);
    return res.status(500).json({ success: false, message: 'Failed to claim reward' });
  }
};

exports.passkeyRegisterOptions = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    const challenge = Buffer.from(Date.now().toString() + Math.random().toString()).toString('base64');
    let rpId = process.env.WEBAUTHN_RP_ID || 'localhost';
    if (!process.env.WEBAUTHN_RP_ID && process.env.FRONTEND_URL) {
      try {
        rpId = new URL(process.env.FRONTEND_URL).hostname;
      } catch (_) {}
    }
    return res.json({
      success: true,
      rp: { name: 'SocialVerse Hardware Enclave', id: rpId },
      user: { id: user._id, name: user.email, displayName: user.name },
      challenge,
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { userVerification: 'preferred', residentKey: 'preferred' }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Passkey options failed' });
  }
};

exports.passkeyRegisterVerify = async (req, res) => {
  try {
    const { id, rawId } = req.body;
    const credId = String(id || rawId || '').trim();
    if (!credId) return res.status(400).json({ success: false, message: 'Credential ID required' });

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    if (!user.passkeyCredentials) user.passkeyCredentials = [];
    if (!user.passkeyCredentials.some((c) => c.credentialId === credId)) {
      user.passkeyCredentials.push({
        credentialId: credId,
        publicKey: 'ENCLAVE_PUBKEY_' + Date.now(),
        counter: 1,
        transports: ['internal']
      });
      if (user.passkeyCredentials.length > 5) {
        user.passkeyCredentials = user.passkeyCredentials.slice(-5);
      }
      await user.save();
    }

    return res.json({ success: true, message: 'Device Passkey bound successfully!' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Verification failed' });
  }
};

exports.getTopSupporters = async (req, res) => {
  try {
    const targetId = req.params.id;
    if (!mongoose.Types.ObjectId.isValid(targetId)) {
      return res.json({ success: true, data: [] });
    }
    const Transaction = require('../models/Transaction');
    const credits = await Transaction.find({
      user: targetId,
      type: 'credit',
      description: { $regex: /^(Tip from |Reel tip from |Superchat from )/i },
    })
      .select('amount description createdAt')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const totals = new Map();
    for (const tx of credits) {
      const m = String(tx.description || '').match(/from @?(.+)$/i);
      const handle = m ? m[1].trim() : 'Supporter';
      totals.set(handle, (totals.get(handle) || 0) + (tx.amount || 0));
    }

    const ranked = Array.from(totals.entries())
      .map(([name, totalCoins]) => ({
        name,
        totalCoins,
        tier: totalCoins >= 500 ? 'Diamond Patron' : totalCoins >= 100 ? 'Gold Backer' : 'Spark Supporter',
      }))
      .sort((a, b) => b.totalCoins - a.totalCoins)
      .slice(0, 5);

    return res.json({ success: true, data: ranked });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load supporters' });
  }
};

exports.getTopCreators = async (req, res) => {
  try {
    const creators = await User.aggregate([
      { $match: { isDeleted: { $ne: true }, role: { $ne: 'banned' } } },
      {
        $addFields: {
          followerCount: { $size: { $ifNull: ['$followers', []] } },
        },
      },
      { $sort: { followerCount: -1, createdAt: 1 } },
      { $limit: 5 },
      {
        $project: {
          _id: 1,
          name: 1,
          avatar: 1,
          followerCount: 1,
          score: { $add: [{ $multiply: [{ $size: { $ifNull: ['$followers', []] } }, 15] }, 120] },
        },
      },
    ]);
    return res.json({ success: true, data: creators });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to fetch top creators' });
  }
};

exports.updateDailyNote = async (req, res) => {
  try {
    const { text, emoji } = req.body;
    const cleanText = String(text || '').trim().slice(0, 80);
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    
    user.dailyNote = {
      text: cleanText,
      emoji: emoji || '💭',
      createdAt: new Date(),
      expiresAt: cleanText ? new Date(Date.now() + 24 * 60 * 60 * 1000) : null
    };
    await user.save();
    return res.json({ success: true, data: user.dailyNote });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update note' });
  }
};

exports.getFeedNotes = async (req, res) => {
  try {
    const now = new Date();
    const [me, blockers] = await Promise.all([
      User.findById(req.user._id).select('following blockedUsers dailyNote').lean(),
      User.find({ blockedUsers: req.user._id }).select('_id').lean(),
    ]);
    const blockedSet = new Set([
      ...(me?.blockedUsers || []).map(String),
      ...(blockers || []).map((b) => String(b._id)),
    ]);
    const following = (me?.following || [])
      .filter((id) => !blockedSet.has(String(id)))
      .map((id) => new mongoose.Types.ObjectId(id));

    const usersWithNotes = await User.find({
      $or: [
        { _id: req.user._id },
        { _id: { $in: following } }
      ],
      isDeleted: { $ne: true },
      role: { $ne: 'banned' },
      'dailyNote.text': { $exists: true, $ne: '' },
      'dailyNote.expiresAt': { $gt: now }
    })
      .select('name username avatar dailyNote')
      .limit(20)
      .lean();

    return res.json({ success: true, data: usersWithNotes });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to fetch notes' });
  }
};

// ==========================================
// MUTE / RESTRICT / FAVORITES / PRIVACY / SESSIONS / DEACTIVATE / EXPORT
// ==========================================

const toggleUserRelationList = async (req, res, fieldName, responseKey) => {
  try {
    const targetId = req.params.id;
    const myId = req.user._id;
    if (!mongoose.Types.ObjectId.isValid(String(targetId))) {
      return res.status(400).json({ success: false, message: 'Invalid user ID' });
    }
    if (String(targetId) === String(myId)) {
      return res.status(400).json({ success: false, message: 'Cannot apply this action to yourself' });
    }
    const [me, targetExists] = await Promise.all([
      User.findById(myId).select(fieldName),
      User.exists({ _id: targetId, isDeleted: { $ne: true } }),
    ]);
    if (!me || !targetExists) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const currentList = (me[fieldName] || []).map(String);
    const active = currentList.includes(String(targetId));
    await User.findByIdAndUpdate(myId, active
      ? { $pull: { [fieldName]: targetId } }
      : { $addToSet: { [fieldName]: targetId } }
    );
    return res.json({ success: true, data: { [responseKey]: !active } });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update preference' });
  }
};

exports.muteToggle = (req, res) => toggleUserRelationList(req, res, 'mutedUsers', 'muted');
exports.restrictToggle = (req, res) => toggleUserRelationList(req, res, 'restrictedUsers', 'restricted');
exports.favoriteToggle = (req, res) => toggleUserRelationList(req, res, 'favorites', 'favorite');

exports.getSocialLists = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .select('mutedUsers restrictedUsers favorites closeFriends mutedKeywords privacySettings privateProfile profession accountCategory interests')
      .populate('mutedUsers', 'name username avatar')
      .populate('restrictedUsers', 'name username avatar')
      .populate('favorites', 'name username avatar')
      .populate('closeFriends', 'name username avatar')
      .lean();
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    return res.json({ success: true, data: user });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to fetch safety and privacy lists' });
  }
};

exports.updatePrivacySettings = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    const body = req.body || {};
    if (body.privateProfile !== undefined) {
      user.privateProfile = Boolean(body.privateProfile);
    }
    if (body.privacySettings && typeof body.privacySettings === 'object') {
      const existing = user.privacySettings?.toObject?.() || user.privacySettings || {};
      const ps = body.privacySettings;
      const validAudience = (v, prev) => (['everyone', 'followers', 'none'].includes(v) ? v : prev);
      user.privacySettings = {
        showActivityStatus: ps.showActivityStatus !== undefined ? Boolean(ps.showActivityStatus) : existing.showActivityStatus !== false,
        showReadReceipts: ps.showReadReceipts !== undefined ? Boolean(ps.showReadReceipts) : existing.showReadReceipts !== false,
        allowMessagesFrom: validAudience(ps.allowMessagesFrom, existing.allowMessagesFrom || 'everyone'),
        allowMentionsFrom: validAudience(ps.allowMentionsFrom, existing.allowMentionsFrom || 'everyone'),
        allowTagging: ps.allowTagging !== undefined ? Boolean(ps.allowTagging) : existing.allowTagging !== false,
        searchEngineIndexing: ps.searchEngineIndexing !== undefined ? Boolean(ps.searchEngineIndexing) : existing.searchEngineIndexing !== false,
      };
    }
    if (Array.isArray(body.mutedKeywords)) {
      user.mutedKeywords = [...new Set(body.mutedKeywords.map((k) => String(k).trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 50);
    }
    if (body.profession !== undefined) {
      user.profession = String(body.profession || '').trim().slice(0, 80);
    }
    if (['personal', 'creator', 'business'].includes(body.accountCategory)) {
      user.accountCategory = body.accountCategory;
    }
    if (Array.isArray(body.interests)) {
      user.interests = [...new Set(body.interests.map((t) => String(t).trim().slice(0, 32)).filter(Boolean))].slice(0, 20);
    }

    await user.save();
    return res.json({
      success: true,
      data: {
        privateProfile: user.privateProfile,
        privacySettings: user.privacySettings,
        mutedKeywords: user.mutedKeywords,
        profession: user.profession,
        accountCategory: user.accountCategory,
        interests: user.interests,
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update privacy settings' });
  }
};

exports.getSessions = async (req, res) => {
  try {
    const rawCookie = req.cookies?.jwt || req.headers['x-refresh-token'];
    const currentHash = rawCookie
      ? crypto.createHash('sha256').update(String(rawCookie)).digest('hex')
      : null;

    const sessions = await Session.find({
      user: req.user._id,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    })
      .select('-tokenHash')
      .sort({ lastActiveAt: -1 })
      .limit(20)
      .lean();

    const currentDeviceId = String(req.headers['x-device-id'] || '').trim();
    const enriched = sessions.map((s) => ({
      ...s,
      isCurrent: Boolean(currentDeviceId && s.deviceId && s.deviceId === currentDeviceId),
    }));

    // Check matching token hash without exposing hashes
    if (currentHash) {
      const currentDoc = await Session.findOne({ user: req.user._id, tokenHash: currentHash, revokedAt: null }).select('_id').lean();
      if (currentDoc) {
        enriched.forEach((s) => {
          if (String(s._id) === String(currentDoc._id)) s.isCurrent = true;
        });
      }
    }

    return res.json({ success: true, data: enriched });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load active sessions' });
  }
};

exports.revokeSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(sessionId))) {
      return res.status(400).json({ success: false, message: 'Invalid session ID' });
    }
    const session = await Session.findOne({ _id: sessionId, user: req.user._id, revokedAt: null });
    if (!session) return res.status(404).json({ success: false, message: 'Session not found' });

    session.revokedAt = new Date();
    await session.save();

    await Promise.all([
      User.updateOne({ _id: req.user._id }, { $pull: { refreshTokens: session.tokenHash } }),
      User.updateOne({ _id: req.user._id, refreshToken: session.tokenHash }, { $set: { refreshToken: null } }),
    ]);

    return res.json({ success: true, message: 'Session revoked' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to revoke session' });
  }
};

exports.getLoginHistory = async (req, res) => {
  try {
    const history = await LoginHistory.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    return res.json({ success: true, data: history });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load login history' });
  }
};

exports.deactivateAccount = async (req, res) => {
  try {
    const { password, confirmText } = req.body || {};
    const existing = await User.findById(req.user._id).select('+password');
    if (!existing) return res.status(404).json({ success: false, message: 'User not found' });

    if (existing.password) {
      if (!password) {
        return res.status(400).json({ success: false, message: 'Password confirmation is required to deactivate' });
      }
      const ok = await bcrypt.compare(String(password), existing.password);
      if (!ok) return res.status(401).json({ success: false, message: 'Incorrect password' });
    } else if (confirmText !== 'DEACTIVATE') {
      return res.status(400).json({ success: false, message: 'Type DEACTIVATE to confirm' });
    }

    await Promise.all([
      User.findByIdAndUpdate(req.user._id, {
        isDeactivated: true,
        deactivatedAt: new Date(),
        refreshToken: null,
        refreshTokens: [],
        previousRefreshTokens: [],
      }),
      Session.updateMany({ user: req.user._id, revokedAt: null }, { $set: { revokedAt: new Date() } }),
    ]);

    const io = req.app.get('io');
    if (io) io.to(String(req.user._id)).emit('auth:force_logout');
    res.clearCookie('jwt', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: process.env.NODE_ENV === 'production' ? (process.env.COOKIE_SAMESITE || 'lax') : 'lax',
      path: '/',
    });

    return res.json({ success: true, message: 'Account temporarily deactivated. Log back in anytime to reactivate.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to deactivate account' });
  }
};

exports.exportMyData = async (req, res) => {
  try {
    const userId = req.user._id;
    const Comment = require('../models/Comment');
    const Saved = require('../models/Saved');
    const Story = require('../models/Story');
    const Transaction = require('../models/Transaction');
    const Payout = require('../models/Payout');

    const [profile, posts, comments, saved, stories, transactions, payouts, notifications, loginHistory] =
      await Promise.all([
        User.findById(userId)
          .select('-password -refreshToken -refreshTokens -previousRefreshTokens -tempOtp -resetOtp -resetOtpExpires -otpAttempts -otpLockedUntil -walletPin -twoFactorAuth.secret -twoFactorAuth.pendingSecret -twoFactorAuth.backupCodes -registrationIp')
          .lean(),
        Post.find({ user: userId }).sort({ createdAt: -1 }).limit(500).lean(),
        Comment.find({ user: userId }).sort({ createdAt: -1 }).limit(500).lean(),
        Saved.findOne({ user: userId }).lean(),
        Story.find({ user: userId }).sort({ createdAt: -1 }).limit(200).lean(),
        Transaction.find({ user: userId }).sort({ createdAt: -1 }).limit(500).lean(),
        Payout.find({ creator: userId }).sort({ createdAt: -1 }).limit(200).lean(),
        Notification.find({ user: userId }).sort({ createdAt: -1 }).limit(200).lean(),
        LoginHistory.find({ user: userId }).sort({ createdAt: -1 }).limit(100).lean(),
      ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      platform: 'SocialVerse ∞',
      profile,
      posts,
      comments,
      savedBookmarks: saved?.posts || [],
      stories,
      transactions,
      payouts,
      notifications,
      loginHistory,
    };

    res.setHeader('Content-Disposition', `attachment; filename="socialverse-data-export-${userId}.json"`);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.json({ success: true, data: payload });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to export user data' });
  }
};
