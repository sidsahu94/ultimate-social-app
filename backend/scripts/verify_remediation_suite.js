// backend/scripts/verify_remediation_suite.js
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_jwt_secret_1234567890_abcdef';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_1234567890_abcdef';

const assert = require('assert');
const http = require('http');
const express = require('express');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { MongoMemoryServer } = require('mongodb-memory-server');

const User = require('../models/User');
const Post = require('../models/Post');
const Reel = require('../models/Reel');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const Payout = require('../models/Payout');
const PollVote = require('../models/PollVote');
const connectDatabase = require('../config/db');
const errorHandler = require('../middleware/errorHandler');
const requestLogger = require('../middleware/requestLogger');

let mongod;
let server;
let baseUrl = '';

async function reqJson(method, path, { body, token, headers = {} } = {}) {
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const res = await fetch(`${baseUrl}${path}`, opts);
  const text = await res.text();
  let json = {};
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, data: json };
}

function signToken(id) {
  return jwt.sign({ id: String(id) }, process.env.JWT_SECRET, { expiresIn: '15m' });
}

(async () => {
  const results = [];
  const runCase = async (name, fn) => {
    try {
      await fn();
      results.push({ name, passed: true });
      console.log(`PASS: ${name}`);
    } catch (err) {
      results.push({ name, passed: false, error: err.message });
      console.error(`FAIL: ${name} -> ${err.message}`);
    }
  };

  try {
    const extUri = process.env.TEST_MONGO_URI;
    if (extUri) {
      await mongoose.connect(extUri, { dbName: 'sv_verify' });
      await mongoose.connection.db.dropDatabase();
    } else {
      mongod = await MongoMemoryServer.create({ instance: { dbName: 'sv_verify' } });
      await mongoose.connect(mongod.getUri());
    }
    if (typeof connectDatabase.ensureProductionIndexes === 'function') {
      await connectDatabase.ensureProductionIndexes(mongoose.connection);
    }

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(requestLogger);
    app.set('io', { to: () => ({ emit: () => {} }), emit: () => {}, engine: { clientsCount: 0 }, sockets: { sockets: new Map(), adapter: { rooms: new Map() } } });

    app.use('/api/v1/auth', require('../routes/auth'));
    app.use('/api/v1/users', require('../routes/users'));
    app.use('/api/v1/posts', require('../routes/posts'));
    app.use('/api/v1/wallet', require('../routes/wallet'));
    app.use('/api/v1/payouts', require('../routes/payouts'));
    app.use('/api/v1/search', require('../routes/search'));
    app.use('/api/v1/tags', require('../routes/tags'));
    app.use('/api/v1/reels', require('../routes/reels'));
    app.use('/api/v1/admin', require('../routes/admin'));
    app.use(errorHandler);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    baseUrl = `http://127.0.0.1:${port}/api/v1`;

    // Seed actors
    const founder = await User.create({
      name: 'Founder Admin',
      username: 'founderadmin',
      email: 'teamuniversal49@gmail.com',
      password: 'Password123',
      isVerified: true,
      role: 'admin',
      isFounder: true,
      wallet: { balance: 500, promoBalance: 100, earnedBalance: 400, totalReceived: 500, totalSent: 0 },
    });
    const creator = await User.create({
      name: 'Creator Alpha',
      username: 'creatoralpha',
      email: 'creator@test.local',
      password: 'Password123',
      isVerified: true,
      walletPin: await bcrypt.hash('482910', 10),
      wallet: { balance: 150, promoBalance: 100, earnedBalance: 50, totalReceived: 150, totalSent: 0 },
    });
    const viewer = await User.create({
      name: 'Viewer Beta',
      username: 'viewerbeta',
      email: 'viewer@test.local',
      password: 'Password123',
      isVerified: true,
      walletPin: await bcrypt.hash('937150', 10),
      wallet: { balance: 120, promoBalance: 120, earnedBalance: 0, totalReceived: 120, totalSent: 0 },
    });
    const privateCreator = await User.create({
      name: 'Private Creator',
      username: 'privatecreator',
      email: 'priv@test.local',
      password: 'Password123',
      isVerified: true,
      privateProfile: true,
    });

    const founderTok = signToken(founder._id);
    const creatorTok = signToken(creator._id);
    const viewerTok = signToken(viewer._id);
    const privTok = signToken(privateCreator._id);

    await runCase('1. Wallet airdrop retired (404)', async () => {
      const r = await reqJson('POST', '/wallet/airdrop', { token: creatorTok });
      assert.strictEqual(r.status, 404);
    });

    await runCase('2. Daily bonus credits promoBalance only (non-withdrawable)', async () => {
      const bonus = await reqJson('POST', '/wallet/claim-daily-bonus', { token: viewerTok });
      assert.strictEqual(bonus.status, 200);
      assert.strictEqual(bonus.data.success, true);

      const meWallet = await reqJson('GET', '/wallet/me', { token: viewerTok });
      assert.strictEqual(meWallet.data.balance, 170);
      assert.strictEqual(meWallet.data.promoBalance, 170);
      assert.strictEqual(meWallet.data.earnedBalance, 0);

      // Viewer tries to withdraw promo coins -> rejected
      const attempt = await reqJson('POST', '/payouts/create', {
        token: viewerTok,
        body: { amount: 20, method: 'upi', details: 'viewer@upi' },
      });
      assert.strictEqual(attempt.status, 400);
    });

    await runCase('3. Payout method validation runs before balance debit & state transitions are atomic', async () => {
      const badMethod = await reqJson('POST', '/payouts/create', {
        token: creatorTok,
        body: { amount: 20, method: 'invalid_method', details: 'x' },
      });
      assert.strictEqual(badMethod.status, 400);

      const meAfterBad = await reqJson('GET', '/wallet/me', { token: creatorTok });
      assert.strictEqual(meAfterBad.data.earnedBalance, 50);

      // Valid withdrawal from earnedBalance (50 available, request 30)
      const okCreate = await reqJson('POST', '/payouts/create', {
        token: creatorTok,
        body: { amount: 30, method: 'upi', details: 'creator@upi' },
      });
      assert.strictEqual(okCreate.status, 201);
      const payoutId = okCreate.data._id;

      // Creator history list
      const mine = await reqJson('GET', '/payouts/mine', { token: creatorTok });
      assert.strictEqual(mine.status, 200);
      assert.strictEqual(mine.data.data.length, 1);

      // Reject payout -> refunds earnedBalance back to 50
      const rej = await reqJson('POST', `/payouts/${payoutId}/reject`, { token: founderTok });
      assert.strictEqual(rej.status, 200);
      const meAfterReject = await reqJson('GET', '/wallet/me', { token: creatorTok });
      assert.strictEqual(meAfterReject.data.earnedBalance, 50);

      // Cannot mark rejected payout as paid (409 Conflict!)
      const doublePay = await reqJson('POST', `/payouts/${payoutId}/paid`, { token: founderTok });
      assert.strictEqual(doublePay.status, 409);

      // New payout marked paid once, second call gets 409
      const ok2 = await reqJson('POST', '/payouts/create', {
        token: creatorTok,
        body: { amount: 20, method: 'upi', details: 'creator@upi' },
      });
      assert.strictEqual(ok2.status, 201);
      const pay1 = await reqJson('POST', `/payouts/${ok2.data._id}/paid`, { token: founderTok });
      assert.strictEqual(pay1.status, 200);
      const pay2 = await reqJson('POST', `/payouts/${ok2.data._id}/paid`, { token: founderTok });
      assert.strictEqual(pay2.status, 409);
    });

    await runCase('4. Self-DM cannot complete send_dm daily quest', async () => {
      const soloChat = await Chat.create({ participants: [viewer._id] });
      await Message.create({ chat: soloChat._id, sender: viewer._id, content: 'self msg' });
      const qRes = await reqJson('GET', '/users/quests', { token: viewerTok });
      assert.strictEqual(qRes.status, 200);
      const dmQuest = qRes.data.quests.find((q) => q.id === 'send_dm');
      assert.strictEqual(dmQuest.completed, false);
    });

    await runCase('5. Empty post rejected, privateProfile defaults visibility, search redacts paywall', async () => {
      const emptyPost = await reqJson('POST', '/posts', { token: creatorTok, body: { content: '   ' } });
      assert.strictEqual(emptyPost.status, 400);

      const privPostRes = await reqJson('POST', '/posts', {
        token: privTok,
        body: { content: 'Private secret #secretTag', visibility: 'public' },
      });
      assert.strictEqual(privPostRes.status, 201);
      assert.strictEqual(privPostRes.data.data.visibility, 'followers');

      const payPost = await Post.create({
        user: creator._id,
        content: 'Paywalled secret premiumtext #vip',
        images: ['https://example.com/secret.jpg'],
        hashtags: ['vip'],
        isPaywalled: true,
        unlockPrice: 25,
        unlockedBy: [creator._id],
        visibility: 'public',
      });

      const searchGlobal = await reqJson('GET', '/search/global?q=Paywalled', { token: viewerTok });
      assert.strictEqual(searchGlobal.status, 200);
      const found = searchGlobal.data.data.posts.find((p) => String(p._id) === String(payPost._id));
      assert(found, 'Paywalled post should be searchable');
      assert.strictEqual(found.isLocked, true);
      assert.strictEqual(found.images.length, 0);

      // ReDoS / metacharacter query on /tags/search safely returns array
      const tagRes = await reqJson('GET', '/tags/search?q=vi.*(%2B');
      assert.strictEqual(tagRes.status, 200);
      assert(Array.isArray(tagRes.data));
    });

    await runCase('6. Like & Follow create notifications; feed omits likes array', async () => {
      const p = await Post.create({ user: creator._id, content: 'Public feed item', visibility: 'public' });
      const likeRes = await reqJson('PUT', `/posts/like/${p._id}`, { token: viewerTok });
      assert.strictEqual(likeRes.status, 200);

      const followRes = await reqJson('POST', `/users/${creator._id}/follow`, { token: viewerTok });
      assert.strictEqual(followRes.status, 200);

      const notifs = await Notification.find({ user: creator._id }).lean();
      assert(notifs.some((n) => n.type === 'like'), 'Like notification created');
      assert(notifs.some((n) => n.type === 'follow'), 'Follow notification created');

      const feedRes = await reqJson('GET', '/posts/feed', { token: viewerTok });
      assert.strictEqual(feedRes.status, 200);
      const item = feedRes.data.data.find((x) => String(x._id) === String(p._id));
      assert(item && item.likes === undefined, 'Feed omits raw likes array');
    });

    await runCase('7. Reels like and comments endpoints work', async () => {
      const reel = await Reel.create({ user: creator._id, videoUrl: 'https://example.com/reel.mp4', caption: 'Test reel' });
      const likeR = await reqJson('PUT', `/reels/like/${reel._id}`, { token: viewerTok });
      assert.strictEqual(likeR.status, 200);
      assert.strictEqual(likeR.data.isLiked, true);

      const commR = await reqJson('POST', `/reels/${reel._id}/comments`, { token: viewerTok, body: { text: 'Nice reel!' } });
      assert.strictEqual(commR.status, 201);

      const listR = await reqJson('GET', `/reels/${reel._id}/comments`, { token: viewerTok });
      assert.strictEqual(listR.status, 200);
      assert.strictEqual(listR.data.data.length, 1);
    });

    await runCase('8. Auth resend-otp enforces cooldown; deleteAccount requires password & scrubs PII', async () => {
      const pending = await User.create({
        name: 'Pending User',
        username: 'pendingusr',
        email: 'pending@test.local',
        password: 'Password123',
        isVerified: false,
        tempOtp: await bcrypt.hash('123456', 10),
        resetOtpExpires: new Date(Date.now() + 15 * 60 * 1000),
      });
      const r1 = await reqJson('POST', '/auth/resend-otp', { body: { email: pending.email } });
      assert.strictEqual(r1.status, 429); // Recently issued (<60s ago)

      // Backdate issuedAt past 60s
      pending.resetOtpExpires = new Date(Date.now() + 10 * 60 * 1000);
      await pending.save({ validateBeforeSave: false });
      const r2 = await reqJson('POST', '/auth/resend-otp', { body: { email: pending.email } });
      assert.strictEqual(r2.status, 200);

      // Delete account without password fails (400), with password succeeds (200)
      const delFail = await reqJson('DELETE', '/users/me', { token: viewerTok, body: { confirmText: 'DELETE' } });
      assert.strictEqual(delFail.status, 400);

      const delOk = await reqJson('DELETE', '/users/me', {
        token: viewerTok,
        body: { confirmText: 'DELETE', password: 'Password123' },
      });
      assert.strictEqual(delOk.status, 200);
      const deletedDoc = await User.findById(viewer._id).lean();
      assert.strictEqual(deletedDoc.isDeleted, true);
      assert.strictEqual(deletedDoc.googleId, null);
      assert.strictEqual(deletedDoc.wallet.balance, 0);
    });

    await runCase('9. Admin Diagnostics enclave enforces RBAC and returns sanitized telemetry', async () => {
      const nonAdmin = await reqJson('GET', '/admin/diagnostics/summary', { token: creatorTok });
      assert.strictEqual(nonAdmin.status, 403);

      const summary = await reqJson('GET', '/admin/diagnostics/summary', { token: founderTok });
      assert.strictEqual(summary.status, 200);
      assert.strictEqual(summary.data.data.database.status, 'connected');

      const indexes = await reqJson('GET', '/admin/diagnostics/indexes', { token: founderTok });
      assert.strictEqual(indexes.status, 200);
      assert(indexes.data.data.collections.length > 0);

      const probes = await reqJson('POST', '/admin/diagnostics/test-endpoints', { token: founderTok });
      assert.strictEqual(probes.status, 200);
      assert(probes.data.data.total >= 5);
    });
  } finally {
    if (server) await new Promise((r) => server.close(r));
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    if (mongod) await mongod.stop();
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nRemediation Suite: ${results.length - failed.length}/${results.length} passed.`);
  process.exit(failed.length > 0 ? 1 : 0);
})();
