// backend/utils/walletHelper.js
const User = require('../models/User');
const mongoose = require('mongoose');

/**
 * Starts a MongoDB session/transaction only when connected to a replica set or sharded cluster.
 */
async function startOptionalTransaction() {
  try {
    const topoType = mongoose.connection.client?.topology?.description?.type || '';
    if (!/ReplicaSet|Sharded/i.test(topoType)) {
      return null;
    }
    const session = await mongoose.startSession();
    session.startTransaction();
    return session;
  } catch (_) {
    return null;
  }
}

/**
 * Credits non-withdrawable promotional coins (bonuses, quests, referrals, game rewards).
 */
async function creditPromoCoins(userId, amount, extraSet = {}, sessionOpts = {}) {
  const incAmount = Math.max(0, Math.floor(Number(amount) || 0));
  if (!incAmount) return null;
  const update = {
    $inc: {
      'wallet.balance': incAmount,
      'wallet.promoBalance': incAmount,
      'wallet.totalReceived': incAmount,
    },
  };
  if (extraSet && Object.keys(extraSet).length > 0) {
    update.$set = extraSet;
  }
  return User.findByIdAndUpdate(userId, update, { ...sessionOpts, new: true });
}

/**
 * Credits withdrawable creator earnings (tips, post unlocks, superchats, store/marketplace sales).
 */
async function creditEarnedCoins(userId, amount, sessionOpts = {}) {
  const incAmount = Math.max(0, Math.floor(Number(amount) || 0));
  if (!incAmount) return null;
  return User.findByIdAndUpdate(
    userId,
    {
      $inc: {
        'wallet.balance': incAmount,
        'wallet.earnedBalance': incAmount,
        'wallet.totalReceived': incAmount,
      },
    },
    { ...sessionOpts, new: true }
  );
}

/**
 * Atomically debits spendable coins from wallet.balance, drawing down promoBalance before earnedBalance
 * while preserving legacy accounts where sub-balances were not yet initialized.
 */
async function debitSpendCoins(userId, amount, extraUpdate = {}, sessionOpts = {}) {
  const debitAmount = Math.max(1, Math.floor(Number(amount) || 0));
  const snapshot = await User.findById(userId).select('wallet').lean();
  if (!snapshot) return null;

  const availPromo = Math.max(0, Number(snapshot.wallet?.promoBalance || 0));
  const availEarned = Math.max(0, Number(snapshot.wallet?.earnedBalance || 0));
  const deductPromo = Math.min(availPromo, debitAmount);
  const remainderAfterPromo = debitAmount - deductPromo;
  const deductEarned = Math.min(availEarned, remainderAfterPromo);

  const filter = {
    _id: userId,
    'wallet.balance': { $gte: debitAmount },
    ...(deductPromo > 0 ? { 'wallet.promoBalance': { $gte: deductPromo } } : {}),
    ...(deductEarned > 0 ? { 'wallet.earnedBalance': { $gte: deductEarned } } : {}),
  };

  const incUpdate = {
    'wallet.balance': -debitAmount,
    'wallet.totalSent': debitAmount,
    ...(deductPromo > 0 ? { 'wallet.promoBalance': -deductPromo } : {}),
    ...(deductEarned > 0 ? { 'wallet.earnedBalance': -deductEarned } : {}),
    ...(extraUpdate.$inc || {}),
  };

  const update = {
    ...extraUpdate,
    $inc: incUpdate,
  };

  const updated = await User.findOneAndUpdate(filter, update, { ...sessionOpts, new: true });
  return {
    updated,
    deductPromo,
    deductEarned,
  };
}

/**
 * Compensates a standalone-mode spend debit on downstream error.
 */
async function refundSpendDebit(userId, amount, deductPromo = 0, deductEarned = 0) {
  const refundAmount = Math.max(1, Math.floor(Number(amount) || 0));
  const inc = {
    'wallet.balance': refundAmount,
    'wallet.totalSent': -refundAmount,
    ...(deductPromo > 0 ? { 'wallet.promoBalance': deductPromo } : {}),
    ...(deductEarned > 0 ? { 'wallet.earnedBalance': deductEarned } : {}),
  };
  return User.findByIdAndUpdate(userId, { $inc: inc }).catch(() => {});
}

module.exports = {
  startOptionalTransaction,
  creditPromoCoins,
  creditEarnedCoins,
  debitSpendCoins,
  refundSpendDebit,
};
