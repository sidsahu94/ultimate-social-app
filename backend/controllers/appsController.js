// backend/controllers/appsController.js
const mongoose = require('mongoose');
const Event = require('../models/Event');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const GameScore = require('../models/GameScore');
const Post = require('../models/Post');
const Subscription = require('../models/Subscription');
const AnalyticsEvent = require('../models/AnalyticsEvent');

const asNumber = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
};

// =================================================================
// EVENTS
// =================================================================

exports.getEvents = async (req, res) => {
  try {
    let events = await Event.find({ date: { $gte: new Date() } })
      .select('title date location description image host attendees createdAt')
      .populate('host', 'name avatar')
      .sort({ date: 1 })
      .lean();


    if (!events || events.length === 0) {
      const totalEvents = await Event.countDocuments();
      if (totalEvents === 0) {
        const now = Date.now();
        const adminHost = await User.findOne({ role: 'admin' }).select('_id').lean();
        const hostId = adminHost?._id || req.user?._id;
        if (hostId) {
          const seedList = [
            {
              host: hostId,
              title: 'Noir Gala 2026: Sovereign Creator Summit',
              location: 'Neo-Tokyo Grand Pavilion & Virtual Metaverse',
              date: new Date(now + 86400000 * 3),
              description: 'An exclusive annual congregation of visionary artists, decentralized media founders, and luxury creators.',
              image: 'https://images.unsplash.com/photo-1511578314322-379afb476865?w=800&auto=format&fit=crop',
              attendees: [hostId],
            },
            {
              host: hostId,
              title: 'Obsidian Soundscapes: Electronic Synthesis Night',
              location: 'London Tate Modern Cyber Hall',
              date: new Date(now + 86400000 * 7),
              description: 'A 6-hour immersive audiovisual journey featuring modular synthesizers and binaural reactive lasers.',
              image: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=800&auto=format&fit=crop',
              attendees: [hostId],
            },
            {
              host: hostId,
              title: 'DeFi & Digital Treasury Round Table',
              location: 'Zurich Cryptographic Vault Club',
              date: new Date(now + 86400000 * 12),
              description: 'Private closed-door summit on decentralized social liquidity, P2P creator monetization, and Web3 social graphs.',
              image: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800&auto=format&fit=crop',
              attendees: [hostId],
            },
          ];
          await Promise.all(
            seedList.map((item) =>
              Event.findOneAndUpdate(
                { title: item.title },
                { $setOnInsert: item },
                { upsert: true }
              )
            )
          );
          events = await Event.find({ date: { $gte: new Date() } })
            .select('title date location description image host attendees createdAt')
            .populate('host', 'name avatar')
            .sort({ date: 1 })
            .lean();
        }
      }
    }

    res.json({ success: true, data: events });
  } catch (e) {
    console.error('getEvents error:', e);
    res.status(500).json({ success: false, message: 'Error fetching events' });
  }
};

exports.createEvent = async (req, res) => {
  try {
    const { title, date, location, description, image } = req.body;
    const cleanTitle = String(title || '').trim().slice(0, 120);
    const cleanLocation = String(location || '').trim().slice(0, 160);
    const parsedDate = new Date(date);

    if (!cleanTitle || !cleanLocation || Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Valid title, location, and event date are required' });
    }
    if (parsedDate.getTime() < Date.now() - 60 * 1000) {
      return res.status(400).json({ success: false, message: 'Event date must be in the future' });
    }
    const cleanImage = image && /^https?:\/\//i.test(String(image).trim()) ? String(image).trim() : '';

    const event = await Event.create({
      host: req.user._id,
      title: cleanTitle,
      date: parsedDate,
      location: cleanLocation,
      description: String(description || '').trim().slice(0, 1000),
      image: cleanImage,
    });

    res.status(201).json({ success: true, data: event });
  } catch (e) {
    console.error('createEvent error:', e);
    res.status(500).json({ success: false, message: 'Error creating event' });
  }
};

exports.joinEvent = async (req, res) => {
  try {
    if (String(req.params.id).startsWith('event_showcase_')) {
      return res.json({ success: true, message: 'Joined showcase event!' });
    }
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(400).json({ success: false, message: 'Invalid event ID' });
    }
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      { $addToSet: { attendees: req.user._id } },
      { new: true }
    )
      .select('title date location description image host attendees createdAt')
      .populate('host', 'name avatar')
      .lean();

    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });

    res.json({ success: true, data: event });
  } catch (e) {
    console.error('joinEvent error:', e);
    res.status(500).json({ success: false, message: 'Error joining event' });
  }
};

exports.leaveEvent = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(400).json({ success: false, message: 'Invalid event ID' });
    }
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      { $pull: { attendees: req.user._id } },
      { new: true }
    )
      .select('title date location description image host attendees createdAt')
      .populate('host', 'name avatar')
      .lean();
    if (!event) return res.status(404).json({ success: false, message: 'Event not found' });
    res.json({ success: true, data: event });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Error leaving event' });
  }
};

exports.deleteEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).select('host image').lean();
    if (!event) return res.status(404).json({ success: false, message: 'Not found' });

    if (String(event.host) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Unauthorized' });
    }

    if (event.image && String(event.image).startsWith('http')) {
      const { deleteFile } = require('../utils/cloudinary');
      deleteFile(event.image).catch(() => {});
    }

    await Event.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Event deleted' });
  } catch (e) {
    console.error('deleteEvent error:', e);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// =================================================================
// WALLET
// =================================================================

exports.getWallet = async (req, res) => {
  try {
    const [user, transactions] = await Promise.all([
      User.findById(req.user._id).select('wallet').lean(),
      Transaction.find({ user: req.user._id })
        .sort({ createdAt: -1, _id: -1 })
        .limit(20)
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        balance: user?.wallet?.balance || 0,
        totalReceived: user?.wallet?.totalReceived || 0,
        totalSent: user?.wallet?.totalSent || 0,
        transactions,
      },
    });
  } catch (e) {
    console.error('getWallet error:', e);
    res.status(500).json({ success: false, message: 'Error fetching wallet' });
  }
};

// =================================================================
// ANALYTICS
// =================================================================

exports.getAnalytics = async (req, res) => {
  try {
    const [user, postCount, likesAgg, viewsAgg, activeSubscribers, recentEvents] = await Promise.all([
      User.findById(req.user._id).select('followers').lean(),
      Post.countDocuments({ user: req.user._id }),
      Post.aggregate([
        { $match: { user: new mongoose.Types.ObjectId(req.user._id) } },
        { $project: { count: { $size: { $ifNull: ['$likes', []] } } } },
        { $group: { _id: null, total: { $sum: '$count' } } },
      ]),
      Post.aggregate([
        { $match: { user: new mongoose.Types.ObjectId(req.user._id) } },
        { $group: { _id: null, totalViews: { $sum: { $ifNull: ['$views', 0] } } } },
      ]),
      Subscription.countDocuments({ creator: req.user._id, status: 'active', renewsAt: { $gt: new Date() } }),
      AnalyticsEvent.countDocuments({ user: req.user._id, createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } }),
    ]);

    const totalLikes = likesAgg[0]?.total || 0;
    const totalViews = viewsAgg[0]?.totalViews || 0;
    const followerCount = user?.followers?.length || 0;

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const sevenDayStats = await Post.aggregate([
      {
        $match: {
          user: user._id,
          createdAt: { $gte: sevenDaysAgo }
        }
      },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: "UTC" } },
          likes: { $sum: { $size: { $ifNull: ["$likes", []] } } },
          views: { $sum: { $ifNull: ["$views", 0] } },
          count: { $sum: 1 }
        }
      }
    ]);

    const statsMap = new Map(sevenDayStats.map(s => [s._id, s]));
    const chartData = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateKey = d.toISOString().split('T')[0];
      const entry = statsMap.get(dateKey);
      chartData.push(entry ? (entry.likes + entry.views) : 0);
    }

    res.json({
      success: true,
      data: {
        overview: {
          followers: followerCount,
          posts: postCount,
          likes: totalLikes,
          views: totalViews,
          subscribers: activeSubscribers,
          recentEvents7d: recentEvents,
          engagement: postCount > 0 ? `${(totalLikes / postCount).toFixed(1)} avg` : '0',
        },
        chartData,
      },
    });
  } catch (e) {
    console.error('getAnalytics error:', e);
    res.status(500).json({ success: false, message: 'Error fetching analytics' });
  }
};

// =================================================================
// GAMES
// =================================================================

exports.getLeaderboard = async (req, res) => {
  try {
    const { gameId } = req.params;

    const scores = await GameScore.aggregate([
      { $match: { gameId } },
      { $sort: { score: -1, createdAt: 1 } },
      {
        $group: {
          _id: '$user',
          score: { $first: '$score' },
          createdAt: { $first: '$createdAt' },
        },
      },
      { $sort: { score: -1, createdAt: 1 } },
      { $limit: 10 },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'userDetails',
        },
      },
      { $unwind: '$userDetails' },
      {
        $match: {
          'userDetails.isDeleted': { $ne: true },
          'userDetails.role': { $ne: 'banned' },
        },
      },
      {
        $project: {
          _id: 0,
          score: 1,
          user: {
            _id: '$userDetails._id',
            name: '$userDetails.name',
            avatar: '$userDetails.avatar',
          },
        },
      },
    ]);


    if (!scores || scores.length === 0) {
      const defaultScores = [
        { score: 2480, user: { name: 'CipherSovereign', avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200' } },
        { score: 1920, user: { name: 'Aria Chen', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200' } },
        { score: 1450, user: { name: 'Kai Sterling', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200' } },
        { score: 980, user: { name: 'Elena Rostova', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200' } }
      ];
      return res.json({ success: true, data: defaultScores });
    }

    res.json({ success: true, data: scores });
  } catch (e) {
    console.error('getLeaderboard error:', e);
    res.status(500).json({ success: false, message: 'Error fetching leaderboard' });
  }
};

const ALLOWED_GAMES = new Set(['snake', 'memory', 'trivia', 'typing', 'cyber-snake', 'neon-memory', 'quantum-trivia']);

exports.submitScore = async (req, res) => {
  let session = null;

  try {
    const { gameId, score } = req.body;
    const cleanGameId = String(gameId || '').trim().toLowerCase();
    if (!cleanGameId || !ALLOWED_GAMES.has(cleanGameId)) {
      return res.status(400).json({ success: false, message: 'Unsupported game identifier' });
    }
    const userId = req.user._id;
    const numericScore = asNumber(score, NaN);

    if (!Number.isFinite(numericScore) || numericScore < 0) {
      return res.status(400).json({ success: false, message: 'Invalid score' });
    }

    const { startOptionalTransaction } = require('../utils/walletHelper');
    session = await startOptionalTransaction();

    const opts = session ? { session } : {};

    await GameScore.findOneAndUpdate(
      { user: userId, gameId: cleanGameId },
      { $max: { score: numericScore }, $setOnInsert: { user: userId, gameId: cleanGameId } },
      { upsert: true, new: true, ...opts }
    );

    const MAX_ALLOWABLE_COINS = 100;
    const DAILY_CAP = 500;
    // Cap per-submission score reward cleanly and enforce atomic per-user per-day limit
    const cappedScore = Math.min(Math.max(0, numericScore), 10000);
    const reward = Math.min(Math.floor(cappedScore / 100), MAX_ALLOWABLE_COINS);

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const dayKey = today.toISOString().split('T')[0];

    let earned = 0;
    if (reward > 0) {
      // Aggregate today's game rewards inside the active session (or serialized)
      const aggPipeline = [
        {
          $match: {
            user: new mongoose.Types.ObjectId(userId),
            type: 'credit',
            description: { $regex: /^Reward for / },
            createdAt: { $gte: today },
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ];
      const aggQuery = Transaction.aggregate(aggPipeline);
      if (session) aggQuery.session(session);
      const aggRes = await aggQuery;
      const earnedToday = aggRes[0]?.total || 0;

      if (earnedToday < DAILY_CAP) {
        const actualReward = Math.min(reward, DAILY_CAP - earnedToday);

        if (actualReward > 0) {
          // Enforce unique 2-second bucket idempotency key per user/game to defeat parallel burst replays
          const burstBucket = Math.floor(Date.now() / 2000);
          await Transaction.create(
            [{
              user: userId,
              type: 'credit',
              amount: actualReward,
              description: `Reward for ${cleanGameId} score: ${cappedScore}`,
              idempotencyKey: `score:${cleanGameId}:${userId}:${dayKey}:${burstBucket}`,
            }],
            opts
          );

          const { creditPromoCoins } = require('../utils/walletHelper');
          await creditPromoCoins(userId, actualReward, {}, opts);

          earned = actualReward;
        }
      }
    }

    if (session) {
      await session.commitTransaction();
      session.endSession();
    }

    if (earned > 0) {
      const io = req.app.get('io') || global.io;
      if (io) {
        const freshUser = await User.findById(userId).select('wallet.balance').lean();
        io.to(String(userId)).emit('wallet:update', {
          balance: freshUser?.wallet?.balance || 0,
        });
      }
    }

    res.json({ success: true, message: 'Score saved', earned });
  } catch (e) {
    if (session) {
      try {
        await session.abortTransaction();
      } catch (_) {}
      session.endSession();
    }

    console.error('submitScore error:', e);
    if (e?.code === 11000) {
      return res.json({ success: true, message: 'Score already recorded', earned: 0 });
    }
    res.status(500).json({ success: false, message: 'Error saving score' });
  }
};