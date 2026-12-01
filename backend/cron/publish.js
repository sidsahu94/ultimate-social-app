// backend/cron/publish.js
const Post = require('../models/Post');

const publishScheduledPosts = async () => {
  try {
    const now = new Date();
    const pending = await Post.find({
      $or: [
        { scheduledAt: { $lte: now }, status: 'scheduled' },
        { scheduledFor: { $lte: now }, isPublished: false, isDraft: false },
      ]
    }).select('_id user visibility').lean();

    for (const item of pending) {
      // Atomic status lock ensures multi-instance deployments never fire duplicate broadcasts
      const locked = await Post.findOneAndUpdate(
        { _id: item._id, status: 'scheduled' },
        {
          $set: {
            status: 'published',
            isDraft: false,
            isPublished: true,
            createdAt: now,
            updatedAt: now,
          }
        },
        { new: true, timestamps: false }
      );
      if (!locked) continue;

      const p = await Post.findById(item._id).populate('user', 'name username avatar');
      if (!p) continue;

      const io = global.io;
      if (io) {
        const authorId = String(p.user?._id || p.user);
        if (p.visibility === 'public') {
          io.emit('post:created', p);
          io.emit('post:published', p);
        } else {
          io.to(authorId).emit('post:created', p);
          io.to(authorId).emit('post:published', p);
        }
      }
    }
  } catch (err) {
    console.error('Error publishing scheduled posts:', err);
  }
};

const timer = setInterval(publishScheduledPosts, 20 * 1000);
if (timer.unref) timer.unref();

module.exports = publishScheduledPosts;
