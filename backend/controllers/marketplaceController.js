// backend/controllers/marketplaceController.js
const mongoose = require('mongoose');
const Product = require('../models/Product');
const User = require('../models/User'); 
const Transaction = require('../models/Transaction'); 

exports.list = async (_req, res) => {
  const items = await Product.find().sort({ createdAt: -1 }).limit(200);
  res.json(items);
};

exports.mine = async (req, res) => {
  const items = await Product.find({ owner: req.user._id }).sort({ createdAt: -1 });
  res.json(items);
};

exports.create = async (req, res) => {
  try {
    const { title, price, desc, tags = [] } = req.body;
    const cleanTitle = String(title || '').trim().slice(0, 120);
    const numPrice = Math.floor(Number(price));
    if (!cleanTitle || !Number.isFinite(numPrice) || numPrice < 1) {
      return res.status(400).json({ success: false, message: 'Valid title and positive integer price required' });
    }
    let image = req.body.image || '';
    if (req.file?.path) {
      const path = require('path');
      const fs = require('fs');
      const { uploads } = require('../utils/cloudinary');
      try {
        const uploaded = await uploads(req.file.path, 'socialverse_marketplace');
        image = uploaded.secure_url;
      } catch (_) {
        if (process.env.NODE_ENV === 'production') {
          try { if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path); } catch (__) {}
          return res.status(503).json({ success: false, message: 'Media Storage Unavailable' });
        }
        image = `/uploads/${path.basename(req.file.path)}`;
      } finally {
        if (image.startsWith('http') && fs.existsSync(req.file.path)) {
          try { fs.unlinkSync(req.file.path); } catch (__) {}
        }
      }
    }
    const item = await Product.create({
      owner: req.user._id,
      title: cleanTitle,
      price: numPrice,
      desc: String(desc || '').trim().slice(0, 1000),
      image,
      tags: Array.isArray(tags) ? tags.slice(0, 10) : [],
    });
    return res.status(201).json(item);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'Failed to create listing' });
  }
};

// ADDED: ACID Transaction with standalone MongoDB fallback
exports.buyItem = async (req, res) => {
  let session = null;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
  } catch (_) {
    session = null;
  }
  const sessionOpts = session ? { session } : {};
  
  try {
    const { itemId } = req.params;
    const userId = req.user._id;

    const item = session ? await Product.findById(itemId).session(session) : await Product.findById(itemId);
    if (!item) throw new Error('Item not found');

    if (item.owner && String(item.owner) === String(userId)) {
      throw new Error('Cannot purchase your own item');
    }
    const itemPrice = Math.floor(Number(item.price));
    if (!Number.isFinite(itemPrice) || itemPrice < 1) {
      throw new Error('Invalid listing price');
    }

    // Atomic conditional stock decrement prevents overselling
    const decrementedItem = await Product.findOneAndUpdate(
      { _id: itemId, $or: [{ stock: { $gt: 0 } }, { stock: { $exists: false } }] },
      ...(item.stock !== undefined ? [{ $inc: { stock: -1 } }] : [{ $set: { updatedAt: new Date() } }]),
      { ...sessionOpts, new: true }
    );
    if (!decrementedItem) {
      throw new Error('Item out of stock');
    }

    // Atomic conditional buyer balance check & debit
    const updatedUser = await User.findOneAndUpdate(
      { _id: userId, 'wallet.balance': { $gte: itemPrice } },
      { $inc: { 'wallet.balance': -itemPrice, 'wallet.totalSent': itemPrice } },
      { ...sessionOpts, new: true }
    );
    if (!updatedUser) {
      if (!session && item.stock !== undefined) {
        await Product.findByIdAndUpdate(itemId, { $inc: { stock: 1 } }).catch(() => {});
      }
      throw new Error('Insufficient balance');
    }

    try {
      // Credit seller
      if (item.owner) {
        await User.findByIdAndUpdate(item.owner, {
          $inc: { 'wallet.balance': itemPrice, 'wallet.totalReceived': itemPrice }
        }, sessionOpts);

        await Transaction.create([{
          user: item.owner,
          type: 'credit',
          amount: itemPrice,
          description: `Sold ${item.title}`,
          idempotencyKey: `marketplace:sale:${item.owner}:${itemId}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`
        }], sessionOpts);
      }

      await Transaction.create([{ 
        user: userId, 
        type: 'debit', 
        amount: itemPrice, 
        description: `Bought ${item.title}`,
        idempotencyKey: `marketplace:buy:${userId}:${itemId}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`
      }], sessionOpts);
    } catch (innerErr) {
      if (!session) {
        await User.findByIdAndUpdate(userId, { $inc: { 'wallet.balance': itemPrice, 'wallet.totalSent': -itemPrice } }).catch(() => {});
        if (item.stock !== undefined) {
          await Product.findByIdAndUpdate(itemId, { $inc: { stock: 1 } }).catch(() => {});
        }
      }
      throw innerErr;
    }

    if (session) {
      await session.commitTransaction();
    }

    const io = req.app.get('io') || global.io;
    if (io) {
      io.to(String(userId)).emit('wallet:update', { balance: updatedUser.wallet?.balance || 0 });
      if (item.owner) {
        io.to(String(item.owner)).emit('notification', {
          type: 'sale',
          message: `Your item "${item.title}" was purchased for ${itemPrice} coins!`,
        });
      }
    }

    res.json({ success: true, message: 'Purchase successfully and securely executed' });
  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
    }
    res.status(400).json({ success: false, message: err.message });
  } finally {
    if (session) session.endSession();
  }
};