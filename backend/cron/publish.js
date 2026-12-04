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
        {
          _id: item._id,
          $or: [{ status: 'scheduled' }, { isPublished: false }],
        },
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

      if (p.isDrop && Array.isArray(p.remindedBy) && p.remindedBy.length > 0) {
        try {
          const Notification = require('../models/Notification');
          const { sendPushToUser } = require('../controllers/notificationsController');
          const authorName = p.user?.name || 'Creator';
          const dropMsg = `🔥 ${authorName}'s scheduled drop is now LIVE!`;
          await Notification.insertMany(
            p.remindedBy.map((uid) => ({
              user: uid,
              actor: p.user?._id || p.user,
              type: 'system',
              message: dropMsg,
              data: { postId: p._id, link: `/post/${p._id}` },
            })),
            { ordered: false }
          ).catch(() => {});
          for (const uid of p.remindedBy) {
            if (io) {
              io.to(String(uid)).emit('notification', {
                type: 'system',
                message: dropMsg,
                data: { postId: p._id, link: `/post/${p._id}` },
                createdAt: new Date(),
              });
            }
            sendPushToUser(String(uid), {
              title: 'Creator Drop Live!',
              body: dropMsg,
              url: `/post/${p._id}`,
            }).catch(() => {});
          }
        } catch (_) {}
      }
    }
    try {
      require('../services/diagnosticsService').recordCronRun('publishScheduledPosts', 'ok', `published=${pending.length}`);
    } catch (_) {}
  } catch (err) {
    try {
      require('../services/diagnosticsService').recordCronRun('publishScheduledPosts', 'error', err?.message || 'failed');
    } catch (_) {}
    console.error('Error publishing scheduled posts:', err);
  }
};

const timer = setInterval(publishScheduledPosts, 20 * 1000);
if (timer.unref) timer.unref();

module.exports = publishScheduledPosts;
