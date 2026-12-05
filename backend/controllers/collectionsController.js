// backend/controllers/collectionsController.js
const mongoose = require('mongoose');
const Collection = require('../models/Collection');
const Post = require('../models/Post');

exports.listMyCollections = async (req, res) => {
  try {
    const collections = await Collection.find({ user: req.user._id })
      .populate({
        path: 'posts',
        select: 'content images videos mediaUrl user createdAt',
        populate: { path: 'user', select: 'name username avatar' },
      })
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();
    return res.json({ success: true, data: collections });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load collections' });
  }
};

exports.createCollection = async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim().slice(0, 60);
    const description = String(req.body?.description || '').trim().slice(0, 200);
    const isPrivate = req.body?.isPrivate !== false;
    if (!name) return res.status(400).json({ success: false, message: 'Collection name is required' });

    const created = await Collection.create({
      user: req.user._id,
      name,
      description,
      isPrivate,
      posts: [],
    });
    return res.status(201).json({ success: true, data: created });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ success: false, message: 'You already have a collection with that name' });
    }
    return res.status(500).json({ success: false, message: 'Failed to create collection' });
  }
};

exports.togglePostInCollection = async (req, res) => {
  try {
    const { id, postId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(postId)) {
      return res.status(400).json({ success: false, message: 'Invalid ID' });
    }
    const [col, post] = await Promise.all([
      Collection.findOne({ _id: id, user: req.user._id }),
      Post.findById(postId).select('images mediaUrl').lean(),
    ]);
    if (!col) return res.status(404).json({ success: false, message: 'Collection not found' });
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });

    const exists = (col.posts || []).some((p) => String(p) === String(postId));
    if (exists) {
      col.posts = col.posts.filter((p) => String(p) !== String(postId));
    } else {
      col.posts.unshift(postId);
      if (!col.coverImage) {
        col.coverImage = post.images?.[0] || post.mediaUrl || '';
      }
    }
    await col.save();
    return res.json({ success: true, added: !exists, data: col });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to update collection' });
  }
};

exports.deleteCollection = async (req, res) => {
  try {
    const deleted = await Collection.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!deleted) return res.status(404).json({ success: false, message: 'Collection not found' });
    return res.json({ success: true, message: 'Collection deleted' });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to delete collection' });
  }
};
