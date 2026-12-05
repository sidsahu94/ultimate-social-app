// backend/controllers/groupsController.js
const mongoose = require('mongoose');
const Group = require('../models/Group');
const Post = require('../models/Post');
const User = require('../models/User');

exports.listGroups = async (req, res) => {
  try {
    let groups = await Group.find()
      .populate('admins', 'name avatar username')
      .populate('members', 'name avatar username')
      .sort({ createdAt: -1 })
      .limit(50);

    // Provide default community hubs if database has no groups yet
    if (!groups || groups.length === 0) {
      const defaultGroups = [
        {
          name: 'AI Architects & Engineers',
          handle: 'ai-architects',
          description: 'Global community exploring frontier LLMs, neural networks, and agentic workflows.',
          privacy: 'public',
        },
        {
          name: 'Web3 & Financial Freedom',
          handle: 'web3-creators',
          description: 'Autonomous finance, tokenomics, DeFi, and digital creator economies.',
          privacy: 'public',
        },
        {
          name: 'Luxury Design & Cinematic UI',
          handle: 'luxury-ui',
          description: 'Designers shaping OLED dark aesthetics, motion graphics, and luxury digital products.',
          privacy: 'public',
        },
        {
          name: 'Founders & Visionaries Matrix',
          handle: 'founders-enclave',
          description: 'Builders, bootstrappers, and visionary entrepreneurs scaling disruptive tech.',
          privacy: 'public',
        }
      ];

      try {
        const adminUser = await User.findOne({ role: 'admin' });
        const creatorId = adminUser?._id || req.user?._id;
        if (creatorId) {
          groups = await Group.create(
            defaultGroups.map((g) => ({
              ...g,
              admins: [creatorId],
              members: [creatorId],
            }))
          );
        }
      } catch (_) {}
    }

    res.json({ success: true, data: groups || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createGroup = async (req, res) => {
  try {
    const { name, handle, description, privacy } = req.body;
    const cleanName = String(name || '').trim().slice(0, 80);
    const cleanHandle = String(handle || '').trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');
    if (!cleanName || cleanHandle.length < 3) {
      return res.status(400).json({ message: 'Valid group name and handle (min 3 alphanumeric characters) required' });
    }
    const exists = await Group.findOne({ handle: cleanHandle });
    if (exists) return res.status(400).json({ message: 'Handle already taken' });

    const g = new Group({
      name: cleanName,
      handle: cleanHandle,
      description: String(description || '').trim().slice(0, 500),
      privacy: privacy === 'private' ? 'private' : 'public',
      members: [req.user._id],
      admins: [req.user._id]
    });
    await g.save();
    res.status(201).json({ success: true, data: g });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.joinGroup = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid group ID' });
    }
    const g = await Group.findById(req.params.id);
    if (!g) return res.status(404).json({ message: 'Group not found' });
    if ((g.bannedUsers || []).map(String).includes(String(req.user._id))) {
      return res.status(403).json({ success: false, message: 'You are banned from this community group' });
    }
    if (g.members.map(String).includes(String(req.user._id))) {
      return res.json({ success: true, joined: true });
    }
    if (g.privacy === 'private') {
      await Group.updateOne({ _id: g._id }, { $addToSet: { joinRequests: req.user._id } });
      return res.json({ success: true, requested: true, message: 'Join request sent to group admins' });
    }
    if ((g.members || []).length >= 5000) {
      return res.status(400).json({ message: 'Community group has reached capacity' });
    }
    await Group.updateOne({ _id: g._id }, { $addToSet: { members: req.user._id } });
    res.json({ success: true, joined: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.leaveGroup = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid group ID' });
    }
    const g = await Group.findById(req.params.id);
    if (!g) return res.status(404).json({ message: 'Group not found' });
    g.members = g.members.filter(m => String(m) !== String(req.user._id));
    g.admins = g.admins.filter(a => String(a) !== String(req.user._id));
    await g.save();
    res.json({ success: true, left: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getGroup = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid group ID' });
    }
    const g = await Group.findById(req.params.id)
      .populate('members', 'name avatar username')
      .populate('admins', 'name avatar username');
    if (!g) return res.status(404).json({ message: 'Group not found' });
    if (g.privacy === 'private' && req.user?.role !== 'admin') {
      const isMember = (g.members || []).some((m) => String(m?._id || m) === String(req.user?._id));
      if (!isMember) {
        return res.status(403).json({ success: false, message: 'This community group is private.' });
      }
    }
    res.json({ success: true, data: g });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getGroupPosts = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid group ID' });
    }
    const group = await Group.findById(req.params.id).select('privacy members').lean();
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (group.privacy === 'private' && req.user?.role !== 'admin') {
      const isMember = (group.members || []).map(String).includes(String(req.user?._id));
      if (!isMember) {
        return res.status(403).json({ success: false, message: 'This community group is private.' });
      }
    }
    const rawPosts = await Post.find({
      group: req.params.id,
      isArchived: { $ne: true },
      isFlagged: { $ne: true },
      isDraft: { $ne: true },
    })
      .populate('user', 'name avatar username isVerified')
      .sort({ createdAt: -1 })
      .limit(50);
    const { redactPaywalledPost } = require('./postsController');
    const viewerId = req.user ? req.user._id : null;
    const posts = rawPosts.map((p) => redactPaywalledPost(p, viewerId));
    res.json({ success: true, data: posts || [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.postToGroup = async (req, res) => {
  try {
    const { text, content, images } = req.body;
    const postContent = content || text || '';
    const groupId = req.params.groupId || req.body.groupId;
    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      return res.status(400).json({ message: 'Invalid group ID' });
    }

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: "Group not found" });
    if ((group.bannedUsers || []).map(String).includes(String(req.user._id))) {
      return res.status(403).json({ success: false, message: 'You are banned from posting in this group' });
    }

    // Require group membership before posting
    const isMember = (group.members || []).map(String).includes(String(req.user._id));
    if (!isMember && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Join this community hub before posting.' });
    }

    if (Array.isArray(group.bannedWords) && group.bannedWords.length > 0 && postContent) {
      const lower = String(postContent).toLowerCase();
      const matched = group.bannedWords.find((w) => w && lower.includes(String(w).toLowerCase()));
      if (matched) {
        return res.status(400).json({ success: false, message: 'Post contains a word restricted by this community.' });
      }
    }

    const newPost = await Post.create({
      user: req.user._id,
      group: groupId,
      content: postContent,
      images: images || []
    });

    await newPost.populate('user', 'name avatar username isVerified');

    res.status(201).json({ success: true, data: newPost });
  } catch (error) {
    console.error(error);
    res.status(500).json({ success: false, message: error.message || "Server Error" });
  }
};

const isGroupStaff = (group, user) => {
  const uid = String(user?._id || '');
  return (
    user?.role === 'admin' ||
    (group.admins || []).map(String).includes(uid) ||
    (group.moderators || []).map(String).includes(uid)
  );
};

exports.updateGroup = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id);
    if (!group) return res.status(404).json({ success: false, message: 'Group not found' });
    const isAdmin = req.user.role === 'admin' || (group.admins || []).map(String).includes(String(req.user._id));
    if (!isAdmin) return res.status(403).json({ success: false, message: 'Only group admins can update settings' });

    const { description, privacy, bannedWords, rules } = req.body || {};
    if (description !== undefined) group.description = String(description).trim().slice(0, 500);
    if (privacy === 'public' || privacy === 'private') group.privacy = privacy;
    if (Array.isArray(bannedWords)) {
      group.bannedWords = [...new Set(bannedWords.map((w) => String(w).trim().toLowerCase().slice(0, 40)).filter(Boolean))].slice(0, 100);
    }
    if (Array.isArray(rules)) {
      group.rules = rules.map((r) => String(r).trim().slice(0, 200)).filter(Boolean).slice(0, 15);
    }
    await group.save();
    return res.json({ success: true, data: group });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update group' });
  }
};

exports.reviewJoinRequest = async (req, res) => {
  try {
    const { id, userId } = req.params;
    const action = req.body?.action === 'reject' ? 'reject' : 'approve';
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ success: false, message: 'Group not found' });
    if (!isGroupStaff(group, req.user)) {
      return res.status(403).json({ success: false, message: 'Group moderator/admin access required' });
    }
    const update = action === 'approve'
      ? { $pull: { joinRequests: userId }, $addToSet: { members: userId } }
      : { $pull: { joinRequests: userId } };
    const updated = await Group.findByIdAndUpdate(id, update, { new: true })
      .populate('members', 'name username avatar')
      .populate('joinRequests', 'name username avatar');
    return res.json({ success: true, data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to review join request' });
  }
};

exports.manageGroupMember = async (req, res) => {
  try {
    const { id } = req.params;
    const { userId, action } = req.body || {};
    if (!mongoose.Types.ObjectId.isValid(String(userId))) {
      return res.status(400).json({ success: false, message: 'Invalid member ID' });
    }
    const group = await Group.findById(id);
    if (!group) return res.status(404).json({ success: false, message: 'Group not found' });
    const isAdmin = req.user.role === 'admin' || (group.admins || []).map(String).includes(String(req.user._id));
    if (!isGroupStaff(group, req.user)) {
      return res.status(403).json({ success: false, message: 'Group moderator/admin access required' });
    }
    if (['promote_admin', 'promote_mod', 'demote_mod'].includes(action) && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Only group admins can manage roles' });
    }

    let update = {};
    if (action === 'promote_mod') update = { $addToSet: { moderators: userId, members: userId } };
    else if (action === 'demote_mod') update = { $pull: { moderators: userId } };
    else if (action === 'promote_admin') update = { $addToSet: { admins: userId, members: userId } };
    else if (action === 'ban') update = { $addToSet: { bannedUsers: userId }, $pull: { members: userId, moderators: userId, joinRequests: userId } };
    else if (action === 'unban') update = { $pull: { bannedUsers: userId } };
    else if (action === 'remove') update = { $pull: { members: userId, moderators: userId } };
    else return res.status(400).json({ success: false, message: 'Invalid member action' });

    const updated = await Group.findByIdAndUpdate(id, update, { new: true })
      .populate('admins', 'name username avatar')
      .populate('moderators', 'name username avatar')
      .populate('members', 'name username avatar');
    return res.json({ success: true, data: updated });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to manage group member' });
  }
};
