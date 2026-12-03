// backend/controllers/liveController.js
const Live = require('../models/LiveStream');
const User = require('../models/User');

exports.start = async (req,res)=>{
  const title = String(req.body.title || 'Live Broadcast').trim().slice(0, 120) || 'Live Broadcast';
  // Close any stale active streams by this host so ghost streams never persist
  await Live.updateMany({ host: req.user._id, isLive: true }, { isLive: false });
  const roomId = (req.user._id.toString().slice(-6) + Date.now().toString().slice(-4));
  const live = await Live.create({ roomId, host:req.user._id, title, isLive:true });
  res.json(live);
};

exports.end = async (req,res)=>{
  const { roomId } = req.params;
  const live = await Live.findOneAndUpdate({ roomId, host:req.user._id }, { isLive:false }, { new:true });
  if (!live) return res.status(404).json({message:'Not found'});
  res.json(live);
};

exports.get = async (req,res)=>{
  const { roomId } = req.params;
  const live = await Live.findOne({ roomId }).populate('host','name avatar').lean();
  if (!live) return res.status(404).json({message:'Not found'});
  res.json(live);
};

exports.list = async (_,res)=>{
  const lives = await Live.find({ isLive:true }).sort({ createdAt:-1 }).populate('host','name avatar');
  res.json(lives);
};

exports.superchat = async (req, res) => {
  try {
    const { roomId } = req.params;
    const { amount, message } = req.body;
    const numericAmount = Math.floor(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 50000) {
      return res.status(400).json({ message: 'Superchat amount must be between 1 and 50,000 coins' });
    }

    const live = await Live.findOne({ roomId, isLive: true });
    if (!live) return res.status(404).json({ message: 'Stream not found' });

    if (String(live.host) === String(req.user._id)) {
      return res.status(400).json({ message: 'Cannot send superchat to your own stream' });
    }

    const hostCheck = await User.findById(live.host).select('blockedUsers isDeleted role').lean();
    if (!hostCheck || hostCheck.isDeleted || hostCheck.role === 'banned') {
      return res.status(404).json({ message: 'Stream host unavailable' });
    }
    if ((hostCheck.blockedUsers || []).map(String).includes(String(req.user._id))) {
      return res.status(403).json({ message: 'You are blocked by this host' });
    }

    // Atomic conditional balance deduction prevents double-spend races
    const me = await User.findOneAndUpdate(
      { _id: req.user._id, 'wallet.balance': { $gte: numericAmount } },
      { $inc: { 'wallet.balance': -numericAmount, 'wallet.totalSent': numericAmount } },
      { new: true }
    );
    if (!me) {
      return res.status(400).json({ message: 'Insufficient balance' });
    }

    const host = await User.findByIdAndUpdate(
      live.host,
      { $inc: { 'wallet.balance': numericAmount, 'wallet.totalReceived': numericAmount } },
      { new: true }
    );

    const Transaction = require('../models/Transaction');
    const txKey = `superchat:${roomId}:${me._id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`;
    await Transaction.create([
      {
        user: me._id,
        type: 'debit',
        amount: numericAmount,
        description: `Superchat to ${host?.name || 'Creator'} in stream ${roomId}`,
        idempotencyKey: txKey,
      },
      ...(host ? [{
        user: host._id,
        type: 'credit',
        amount: numericAmount,
        description: `Superchat from @${me.username || me.name}`,
        idempotencyKey: `${txKey}:credit`,
      }] : [])
    ]).catch((txErr) => console.warn('Superchat tx ledger warning:', txErr.message));

    const cleanMessage = String(message || '').trim().slice(0, 300);
    await Live.updateOne(
      { _id: live._id },
      {
        $push: {
          superchats: {
            $each: [{ from: req.user._id, amount: numericAmount, message: cleanMessage }],
            $slice: -200,
          },
        },
      }
    );

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(roomId).emit('live:superchat', {
        from: { _id: me._id, name: me.name, avatar: me.avatar },
        amount: numericAmount,
        message: cleanMessage,
      });
      if (host) {
        io.to(String(host._id)).emit('wallet:update', { balance: host.wallet.balance });
      }
      io.to(String(me._id)).emit('wallet:update', { balance: me.wallet.balance });
    }

    res.json({ ok: true, balance: me.wallet.balance });
  } catch (err) {
    console.error('Superchat error:', err);
    res.status(500).json({ message: 'Server error processing superchat' });
  }
};
