// backend/controllers/payoutController.js

const mongoose = require("mongoose");
const Payout = require("../models/Payout");
const User = require("../models/User");
const { startOptionalTransaction } = require("../utils/walletHelper");

const ALLOWED_PAYOUT_METHODS = new Set(["upi", "bank", "manual", "scheduled", "auto"]);

exports.create = async (req, res) => {
  let session = null;
  try {
    const amount = Math.floor(Number(req.body.amount));
    const method = String(req.body.method || "upi").trim().toLowerCase();
    const rawDetails = req.body.details ?? req.body.payoutDetails ?? "";
    const details = typeof rawDetails === "string" ? rawDetails.trim() : JSON.stringify(rawDetails);

    if (!ALLOWED_PAYOUT_METHODS.has(method)) {
      return res.status(400).json({ message: "Unsupported payout method. Use upi, bank, manual, scheduled, or auto." });
    }
    if ((method === "upi" || method === "bank") && (!details || details.length < 3)) {
      return res.status(400).json({ message: "Valid payout account details (UPI ID or Bank details) are required" });
    }
    if (!Number.isFinite(amount) || amount < 10) {
      return res.status(400).json({ message: "Minimum withdrawal is 10 coins" });
    }

    session = await startOptionalTransaction();
    const sessionOpts = session ? { session } : {};

    // Atomic deduction strictly from withdrawable creator earnings (promo coins cannot be withdrawn)
    const updatedUser = await User.findOneAndUpdate(
      {
        _id: req.user._id,
        "wallet.balance": { $gte: amount },
        "wallet.earnedBalance": { $gte: amount },
      },
      {
        $inc: {
          "wallet.balance": -amount,
          "wallet.earnedBalance": -amount,
          "wallet.totalSent": amount,
        },
      },
      { ...sessionOpts, new: true }
    );

    if (!updatedUser) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
      }
      return res.status(400).json({
        message: "Insufficient withdrawable creator earnings balance (promotional bonus coins cannot be withdrawn)",
      });
    }

    const payoutList = await Payout.create(
      [
        {
          creator: req.user._id,
          amount,
          method,
          payoutDetails: details || "Creator Withdrawal Request",
          note: details || "Withdrawal Request",
          status: "pending",
        },
      ],
      sessionOpts
    );

    const Transaction = require("../models/Transaction");
    const payoutKey = req.body.idempotencyKey
      ? `payout:create:${req.user._id}:${String(req.body.idempotencyKey).trim()}`
      : `payout:create:${payoutList[0]._id}`;
    await Transaction.create(
      [
        {
          user: req.user._id,
          type: "debit",
          amount,
          description: `Creator Payout Withdrawal (${method})`,
          idempotencyKey: payoutKey,
        },
      ],
      sessionOpts
    );

    if (session) {
      await session.commitTransaction();
      session.endSession();
    }

    const io = req.app.get("io") || global.io;
    if (io) {
      io.to(String(req.user._id)).emit("wallet:update", { balance: updatedUser.wallet.balance });
    }

    return res.status(201).json(payoutList[0]);
  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
      session.endSession();
    }
    const msg = err.message || "Server error processing payout";
    return res.status(msg.includes("balance") ? 400 : 500).json({ message: msg });
  }
};

exports.mine = async (req, res) => {
  try {
    const items = await Payout.find({ creator: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ success: true, data: items });
  } catch {
    res.status(500).json({ message: "Server error fetching payouts" });
  }
};

exports.list = async (req, res) => {
  try {
    const items = await Payout.find()
      .populate("creator", "name email avatar wallet")
      .sort({ createdAt: -1 });
    res.json(items);
  } catch {
    res.status(500).json({ message: "Server error" });
  }
};

exports.markPaid = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(400).json({ message: "Invalid payout ID" });
    }

    // Atomic state transition prevents paying an already paid, rejected, or failed payout
    const payout = await Payout.findOneAndUpdate(
      { _id: req.params.id, status: "pending" },
      { $set: { status: "paid", paidAt: new Date() } },
      { new: true }
    );

    if (!payout) {
      const existing = await Payout.findById(req.params.id).select("status").lean();
      if (!existing) {
        return res.status(404).json({ message: "Payout not found" });
      }
      return res.status(409).json({
        message: `Cannot mark payout as paid (current status: ${existing.status})`,
      });
    }

    req.app
      .get("io")
      ?.to(String(payout.creator))
      .emit("notification", {
        type: "system",
        message: `Your withdrawal of ${payout.amount} coins has been processed!`,
      });

    res.json(payout);
  } catch {
    res.status(500).json({ message: "Server error" });
  }
};

exports.reject = async (req, res) => {
  let session = null;
  try {
    session = await startOptionalTransaction();
    const sessionOpts = session ? { session } : {};

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(String(id))) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
      }
      return res.status(400).json({ message: "Invalid payout ID" });
    }

    const payout = await Payout.findOneAndUpdate(
      { _id: id, status: "pending" },
      { $set: { status: "rejected" } },
      { ...sessionOpts, new: true }
    );

    if (!payout) {
      if (session) {
        await session.abortTransaction();
        session.endSession();
      }
      return res.status(404).json({ message: "Pending payout not found" });
    }

    const refundAmount = Math.max(1, Math.floor(Number(payout.amount || 0)));
    await User.findByIdAndUpdate(
      payout.creator,
      {
        $inc: {
          "wallet.balance": refundAmount,
          "wallet.earnedBalance": refundAmount,
          "wallet.totalSent": -refundAmount,
        },
      },
      sessionOpts
    );

    const Transaction = require("../models/Transaction");
    await Transaction.create(
      [
        {
          user: payout.creator,
          type: "credit",
          amount: refundAmount,
          description: `Payout Rejected & Refunded (${payout.method || "manual"})`,
          idempotencyKey: `payout:reject:${payout._id}`,
        },
      ],
      sessionOpts
    );

    if (session) {
      await session.commitTransaction();
      session.endSession();
    }

    req.app
      .get("io")
      ?.to(String(payout.creator))
      .emit("notification", {
        type: "system",
        message: `Your withdrawal of ${refundAmount} coins was rejected and refunded to your wallet.`,
      });

    return res.json({ success: true, payout });
  } catch (err) {
    if (session) {
      try { await session.abortTransaction(); } catch (_) {}
      session.endSession();
    }
    return res.status(500).json({ message: err.message || "Server error rejecting payout" });
  }
};
