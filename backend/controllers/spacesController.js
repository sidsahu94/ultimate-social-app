// backend/controllers/spacesController.js
const Space = require('../models/Space');
const User = require('../models/User');

const spacePopulate = [
  { path: 'host', select: 'name username avatar isVerified role' },
  { path: 'speakers', select: 'name username avatar isVerified role' },
  { path: 'listeners', select: 'name username avatar isVerified' },
  { path: 'handRaises', select: 'name username avatar' },
];

exports.getActiveSpaces = async (req, res) => {
  try {
    const spaces = await Space.find({ isActive: true })
      .sort({ startedAt: -1 })
      .populate(spacePopulate)
      .limit(20)
      .lean();

    res.json({ success: true, count: spaces.length, data: spaces });
  } catch (err) {
    console.error('getActiveSpaces error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch spaces' });
  }
};

exports.createSpace = async (req, res) => {
  try {
    const { title, topic } = req.body;
    if (!title || !title.trim()) {
      return res.status(400).json({ success: false, message: 'Space title is required' });
    }

    const space = await Space.create({
      title: title.trim(),
      topic: (topic || 'Creator Conversation').trim(),
      host: req.user._id,
      speakers: [req.user._id],
      listeners: [],
      handRaises: [],
      isActive: true,
      startedAt: new Date(),
    });

    const populated = await Space.findById(space._id).populate(spacePopulate);
    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    console.error('createSpace error:', err);
    res.status(500).json({ success: false, message: 'Failed to create space' });
  }
};

exports.getSpaceById = async (req, res) => {
  try {
    const space = await Space.findById(req.params.id).populate(spacePopulate);
    if (!space) {
      return res.status(404).json({ success: false, message: 'Space not found' });
    }
    res.json({ success: true, data: space });
  } catch (err) {
    console.error('getSpaceById error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.endSpace = async (req, res) => {
  try {
    const space = await Space.findById(req.params.id);
    if (!space) {
      return res.status(404).json({ success: false, message: 'Space not found' });
    }

    if (String(space.host) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only the host can end this space' });
    }

    space.isActive = false;
    space.endedAt = new Date();
    await space.save();

    const io = req.app.get('io') || global.io;
    if (io) io.to(`space_${space._id}`).emit('space:ended', { spaceId: space._id });

    res.json({ success: true, message: 'Space ended successfully' });
  } catch (err) {
    console.error('endSpace error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.joinSpace = async (req, res) => {
  try {
    const uid = req.user._id;
    const space = await Space.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { listeners: uid } },
      { new: true }
    ).populate(spacePopulate);
    if (!space) return res.status(404).json({ success: false, message: 'Space not found' });

    const io = req.app.get('io') || global.io;
    if (io) io.to(`space_${space._id}`).emit('space:updated', space);
    res.json({ success: true, data: space });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.leaveSpace = async (req, res) => {
  try {
    const uid = req.user._id;
    const space = await Space.findByIdAndUpdate(
      req.params.id,
      { $pull: { listeners: uid, speakers: uid, handRaises: uid } },
      { new: true }
    ).populate(spacePopulate);
    if (!space) return res.status(404).json({ success: false, message: 'Space not found' });

    const io = req.app.get('io') || global.io;
    if (io) io.to(`space_${space._id}`).emit('space:updated', space);
    res.json({ success: true, data: space });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.raiseHand = async (req, res) => {
  try {
    const uid = req.user._id;
    const existing = await Space.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Space not found' });

    const hasRaised = (existing.handRaises || []).map(String).includes(String(uid));
    const update = hasRaised ? { $pull: { handRaises: uid } } : { $addToSet: { handRaises: uid } };
    const space = await Space.findByIdAndUpdate(req.params.id, update, { new: true }).populate(spacePopulate);

    const io = req.app.get('io') || global.io;
    if (io) io.to(`space_${space._id}`).emit('space:updated', space);
    res.json({ success: true, raised: !hasRaised, data: space });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.promoteSpeaker = async (req, res) => {
  try {
    const { userId } = req.params;
    const existing = await Space.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Space not found' });
    if (String(existing.host) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only the Space host can promote speakers' });
    }

    const space = await Space.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { speakers: userId }, $pull: { listeners: userId, handRaises: userId } },
      { new: true }
    ).populate(spacePopulate);

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(`space_${space._id}`).emit('space:speaker-promoted', { spaceId: space._id, targetUserId: userId });
      io.to(`space_${space._id}`).emit('space:updated', space);
    }
    res.json({ success: true, data: space });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

exports.demoteSpeaker = async (req, res) => {
  try {
    const { userId } = req.params;
    const existing = await Space.findById(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Space not found' });
    if (String(existing.host) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Only the Space host can move speakers to listeners' });
    }
    if (String(existing.host) === String(userId)) {
      return res.status(400).json({ success: false, message: 'Cannot demote the Space host' });
    }
    const space = await Space.findByIdAndUpdate(
      req.params.id,
      { $pull: { speakers: userId }, $addToSet: { listeners: userId } },
      { new: true }
    ).populate(spacePopulate);

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(`space_${space._id}`).emit('space:speaker-demoted', { spaceId: space._id, targetUserId: userId });
      io.to(`space_${space._id}`).emit('space:updated', space);
    }
    res.json({ success: true, data: space });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
