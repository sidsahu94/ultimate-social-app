// backend/controllers/liveController.js
const Live = require('../models/LiveStream');
const User = require('../models/User');

exports.start = async (req,res)=>{
  const { title } = req.body;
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
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ message: 'Invalid superchat amount' });
    }

    const live = await Live.findOne({ roomId, isLive: true });
    if (!live) return res.status(404).json({ message: 'Stream not found' });

    if (String(live.host) === String(req.user._id)) {
      return res.status(400).json({ message: 'Cannot send superchat to your own stream' });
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

    live.superchats = live.superchats || [];
    live.superchats.push({ from: req.user._id, amount: numericAmount, message: message || '' });
    await live.save();

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(roomId).emit('live:superchat', {
        from: { _id: me._id, name: me.name, avatar: me.avatar },
        amount: numericAmount,
        message: message || '',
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
