// backend/cron/storyCleanup.js
const cron = require('node-cron');
const Story = require('../models/Story');
const { deleteFile } = require('../utils/cloudinary');
const diagnosticsService = require('../services/diagnosticsService');

// Run every hour
cron.schedule('0 * * * *', async () => {
  console.log('🧹 Running Story Cleanup...');
  try {
    const now = new Date();
    
    // 1. Sweep expired dailyNote fields from User profiles
    const User = require('../models/User');
    await User.updateMany(
      { 'dailyNote.expiresAt': { $lt: now } },
      { $unset: { dailyNote: 1 } }
    );

    // 2. Find expired non-highlight stories
    const expiredStories = await Story.find({
      expiresAt: { $lt: now },
      isArchived: { $ne: true },
    });

    if (expiredStories.length > 0) {
      // Delete story media from Cloudinary in bounded batches
      const storyMedia = expiredStories.filter((s) => s.media);
      for (let i = 0; i < storyMedia.length; i += 10) {
        await Promise.allSettled(
          storyMedia.slice(i, i + 10).map((s) =>
            deleteFile(s.media, s.mediaType === 'video' ? { resource_type: 'video' } : {})
          )
        );
      }

      const ids = expiredStories.map((s) => s._id);
      await Story.deleteMany({ _id: { $in: ids } });
      console.log(`✅ Cleaned up ${ids.length} expired stories.`);
    }

    // 3. Sweep expiring ephemeral message Cloudinary assets before TTL deletion
    const Message = require('../models/Message');
    const expiredMessages = await Message.find({
      expiresAt: { $lte: now },
      $or: [{ media: { $ne: null } }, { audio: { $ne: null } }],
    })
      .select('_id media audio')
      .limit(100)
      .lean();

    if (expiredMessages.length > 0) {
      const assets = expiredMessages.flatMap((m) => [m.media, m.audio].filter(Boolean));
      for (let i = 0; i < assets.length; i += 10) {
        await Promise.allSettled(assets.slice(i, i + 10).map((url) => deleteFile(url)));
      }
      await Message.deleteMany({ _id: { $in: expiredMessages.map((m) => m._id) } });
    }
    diagnosticsService.recordCronRun('storyCleanup', 'ok', `stories=${expiredStories.length}, ephemeral=${expiredMessages.length}`);
  } catch (err) {
    diagnosticsService.recordCronRun('storyCleanup', 'error', err?.message || 'failed');
    console.error('Story cleanup failed:', err);
  }
});