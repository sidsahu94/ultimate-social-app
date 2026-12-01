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
      // Update createdAt bypassing Mongoose immutable createdAt protection so scheduled posts sort at publish time
      await Post.updateOne(
        { _id: item._id },
        {
          $set: {
            status: 'published',
            isDraft: false,
            isPublished: true,
            createdAt: now,
            updatedAt: now,
          }
        },
        { timestamps: false }
      );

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

setInterval(publishScheduledPosts, 20 * 1000);

module.exports = publishScheduledPosts;
