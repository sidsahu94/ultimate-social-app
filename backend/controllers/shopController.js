// backend/controllers/shopController.js
const ShopItem = require('../models/ShopItem');
const Product = require('../models/Product');
const User = require('../models/User');
const Transaction = require('../models/Transaction');
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const { uploads } = require('../utils/cloudinary');

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const isSafeMediaUrl = (raw) => {
  const s = String(raw || '').trim();
  if (!s) return true;
  if (s.startsWith('/uploads/')) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

exports.list = async (req, res) => {
  try {
    let items = await ShopItem.find()
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name avatar role')
      .lean();

    // Check Product collection to ensure all seeded and marketplace items are available
    const products = await Product.find()
      .sort({ createdAt: -1 })
      .populate('owner', 'name avatar role')
      .lean();

    const normalizedProducts = (products || []).map((p) => ({
      _id: p._id,
      title: p.title,
      description: p.desc || p.description || '',
      price: p.price,
      stock: p.stock ?? 50,
      image: p.image,
      category: (p.tags && p.tags[0]) || 'Digital',
      createdBy: p.owner,
      createdAt: p.createdAt,
    }));

    // Merge without duplicates
    const shopItemIds = new Set(items.map((i) => String(i._id)));
    for (const np of normalizedProducts) {
      if (!shopItemIds.has(String(np._id))) {
        items.push(np);
      }
    }

    return res.json({ success: true, data: items });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Error fetching shop items',
    });
  }
};

exports.mine = async (req, res) => {
  try {
    const userId = req.user._id;
    let items = await ShopItem.find({ createdBy: userId })
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name avatar role')
      .lean();

    const products = await Product.find({ owner: userId })
      .sort({ createdAt: -1 })
      .populate('owner', 'name avatar role')
      .lean();

    const normalizedProducts = (products || []).map((p) => ({
      _id: p._id,
      title: p.title,
      description: p.desc || p.description || '',
      price: p.price,
      stock: p.stock ?? 50,
      image: p.image,
      category: (p.tags && p.tags[0]) || 'Digital',
      createdBy: p.owner,
      createdAt: p.createdAt,
    }));

    const shopItemIds = new Set(items.map((i) => String(i._id)));
    for (const np of normalizedProducts) {
      if (!shopItemIds.has(String(np._id))) {
        items.push(np);
      }
    }

    return res.json({ success: true, data: items });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: 'Error fetching your shop items',
    });
  }
};

exports.create = async (req, res) => {
  try {
    const { title, description, desc, price, stock, category } = req.body;
    const safeTitle = String(title || '').trim();
    const safeDescription = String(description || desc || '').trim();
    const numPrice = Math.floor(toNumber(price, -1));

    if (!safeTitle) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (_) {}
      }
      return res.status(400).json({ success: false, message: 'Title is required' });
    }

    if (!Number.isFinite(numPrice) || numPrice < 1) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (_) {}
      }
      return res.status(400).json({ success: false, message: 'Price must be a positive integer (>= 1 coin)' });
    }

    let image = String(req.body.image || '').trim();
    if (image && !isSafeMediaUrl(image)) {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        try { fs.unlinkSync(req.file.path); } catch (_) {}
      }
      return res.status(400).json({ success: false, message: 'Invalid image URL protocol' });
    }
    if (req.file?.path) {
      try {
        const uploaded = await uploads(req.file.path, 'socialverse_shop');
        image = uploaded.secure_url;
      } catch (uploadErr) {
        if (process.env.NODE_ENV === 'production') {
          try { if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path); } catch (_) {}
          return res.status(503).json({ success: false, message: 'Media Storage Unavailable' });
        }
        image = `/uploads/${path.basename(req.file.path)}`;
      } finally {
        if (image.startsWith('http') && fs.existsSync(req.file.path)) {
          try { fs.unlinkSync(req.file.path); } catch (_) {}
        }
      }
    }

    const item = await ShopItem.create({
      title: safeTitle,
      description: safeDescription,
      price: numPrice,
      stock: Math.max(1, Math.floor(toNumber(stock, 1))),
      category: category || 'Digital',
      image,
      createdBy: req.user._id,
    });

    return res.status(201).json({ success: true, data: item });
  } catch (err) {
    return res.status(400).json({
      success: false,
      message: 'Error creating shop item',
    });
  }
};

exports.buy = async (req, res) => {
  const { startOptionalTransaction } = require('../utils/walletHelper');
  let session = await startOptionalTransaction();
  const sessionOpts = session ? { session } : {};

  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      return res.status(400).json({ success: false, message: 'Invalid item ID' });
    }
    const userId = req.user._id;

    let item = session ? await ShopItem.findById(id).session(session) : await ShopItem.findById(id);
    let isProduct = false;

    if (!item) {
      const prod = session ? await Product.findById(id).session(session) : await Product.findById(id);
      if (prod) {
        item = {
          _id: prod._id,
          title: prod.title,
          price: prod.price,
          stock: prod.stock ?? 50,
          createdBy: prod.owner,
        };
        isProduct = true;
      }
    }

    if (!item) throw new Error('Item not found');
    if (item.isFlagged) throw new Error('This listing is currently unavailable');
    if (item.createdBy) {
      const seller = await User.findById(item.createdBy).select('isDeleted role').lean();
      if (!seller || seller.isDeleted || seller.role === 'banned') {
        throw new Error('Seller account is no longer active');
      }
    }
    const itemPrice = toNumber(item.price, 0);
    if (!Number.isFinite(itemPrice) || itemPrice <= 0) {
      throw new Error('Invalid listing price');
    }
    if (String(item.createdBy) === String(userId)) {
      throw new Error('You cannot buy your own listing');
    }

    // Atomic conditional stock decrement prevents overselling under concurrency
    const StockModel = isProduct ? Product : ShopItem;
    const decrementedItem = await StockModel.findOneAndUpdate(
      { _id: id, stock: { $gte: 1 } },
      { $inc: { stock: -1 } },
      { ...sessionOpts, new: true }
    );
    if (!decrementedItem) {
      throw new Error('Sold out');
    }

    const { debitSpendCoins, refundSpendDebit, creditEarnedCoins } = require('../utils/walletHelper');

    // Atomic conditional buyer balance check & debit prevents negative balance race + records order ownership
    const { updated: updatedUser, deductPromo, deductEarned } = await debitSpendCoins(
      userId,
      itemPrice,
      {
        $push: {
          purchasedItems: {
            item: id,
            title: item.title,
            price: itemPrice,
            image: decrementedItem.image || '',
            purchasedAt: new Date(),
          }
        }
      },
      sessionOpts
    );
    if (!updatedUser) {
      if (!session) {
        await StockModel.findByIdAndUpdate(id, { $inc: { stock: 1 } }).catch(() => {});
      }
      throw new Error('Insufficient balance');
    }

    try {
      await Transaction.create(
        [
          {
            user: userId,
            type: 'debit',
            amount: itemPrice,
            description: `Purchased Order: ${item.title} [${id}]`,
            status: 'success',
            idempotencyKey: `shop:${userId}:${id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
          },
        ],
        sessionOpts
      );

      // Credit seller if creator is distinct from buyer (withdrawable earnedBalance)
      if (item.createdBy && String(item.createdBy) !== String(userId)) {
        await creditEarnedCoins(item.createdBy, itemPrice, sessionOpts);

        await Transaction.create(
          [
            {
              user: item.createdBy,
              type: 'credit',
              amount: itemPrice,
              description: `Sale proceeds: ${item.title} [${id}]`,
              status: 'success',
              idempotencyKey: `sale:${item.createdBy}:${id}:${Date.now()}:${Math.random().toString(36).slice(2, 6)}`,
            },
          ],
          sessionOpts
        );
      }
    } catch (innerErr) {
      if (!session) {
        await refundSpendDebit(userId, itemPrice, deductPromo, deductEarned);
        await StockModel.findByIdAndUpdate(id, { $inc: { stock: 1 } }).catch(() => {});
      }
      throw innerErr;
    }

    if (session) {
      await session.commitTransaction();
    }

    const io = req.app.get('io') || global.io;
    if (io && updatedUser?.wallet) {
      io.to(String(userId)).emit('wallet:update', {
        balance: updatedUser.wallet.balance,
      });
    }
    if (io && item.createdBy && String(item.createdBy) !== String(userId)) {
      io.to(String(item.createdBy)).emit('wallet:update', {
        amount: itemPrice,
        message: `Sale proceeds: ${itemPrice} Coins earned for "${item.title}"!`,
      });
    }

    return res.json({
      success: true,
      message: 'Purchase successful',
      data: {
        item: decrementedItem,
        balance: updatedUser.wallet?.balance ?? 0,
      },
    });
  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
    }
    console.error('Shop buy error:', err);
    return res.status(400).json({
      success: false,
      message: err.message || 'Server error during purchase',
    });
  } finally {
    if (session) session.endSession();
  }
};

exports.orders = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('purchasedItems').lean();
    const items = (user?.purchasedItems || []).slice().reverse();
    return res.json({ success: true, data: items });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to load orders' });
  }
};
