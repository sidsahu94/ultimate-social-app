// backend/scripts/verify_blueprint_suite.js
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'blueprint_jwt_secret_1234567890_abcdef';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'blueprint_refresh_secret_1234567890_abcdef';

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
const Story = require('../models/Story');
const Reel = require('../models/Reel');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const Group = require('../models/Group');
const Space = require('../models/Space');
const { verifyTOTP, generateTOTPSecret } = require('../utils/totp');
const connectDatabase = require('../config/db');
const errorHandler = require('../middleware/errorHandler');
const idempotency = require('../middleware/idempotency');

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
  return { status: res.status, headers: res.headers, data: json };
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
      await mongoose.connect(extUri, { dbName: 'sv_blueprint_verify' });
      await mongoose.connection.db.dropDatabase();
    } else {
      mongod = await MongoMemoryServer.create({ instance: { dbName: 'sv_blueprint_verify', launchTimeout: 30000 } });
      await mongoose.connect(mongod.getUri());
    }
    if (typeof connectDatabase.ensureProductionIndexes === 'function') {
      await connectDatabase.ensureProductionIndexes(mongoose.connection);
    }

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use(idempotency);
    app.set('io', { to: () => ({ emit: () => {} }), emit: () => {}, engine: { clientsCount: 0 }, sockets: { sockets: new Map(), adapter: { rooms: new Map() } } });

    const openApiSpec = require('../docs/openapi.json');
    app.get('/api/v1/docs.json', (req, res) => res.json(openApiSpec));
    app.use('/api/v1/auth', require('../routes/auth'));
    app.use('/api/v1/users', require('../routes/users'));
    app.use('/api/v1/posts', require('../routes/posts'));
    app.use('/api/v1/comments', require('../routes/comments'));
    app.use('/api/v1/collections', require('../routes/collections'));
    app.use('/api/v1/stories', require('../routes/stories'));
    app.use('/api/v1/reels', require('../routes/reels'));
    app.use('/api/v1/search', require('../routes/search'));
    app.use('/api/v1/chat', require('../routes/chat'));
    app.use('/api/v1/groups', require('../routes/groups'));
    app.use('/api/v1/spaces', require('../routes/spaces'));
    app.use('/api/v1/appeals', require('../routes/appeals'));
    app.use('/api/v1/features', require('../routes/features'));
    app.use('/api/v1/subscriptions', require('../routes/subscriptions'));
    app.use('/api/v1/admin', require('../routes/admin'));
    app.use(errorHandler);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;

    const plainPass = 'TestPass123!';
    const admin = await User.create({
      name: 'Founder Admin',
      username: 'sidsahu',
      email: 'teamuniversal49@gmail.com',
      password: plainPass,
      role: 'admin',
      isFounder: true,
      isVerified: true,
      wallet: { balance: 1000, promoBalance: 0, earnedBalance: 1000 },
    });
    const alice = await User.create({
      name: 'Alice Creator',
      username: 'alice_bp',
      email: 'alice_bp@example.com',
      password: plainPass,
      role: 'user',
      isVerified: true,
      wallet: { balance: 500, promoBalance: 200, earnedBalance: 300 },
    });
    const bob = await User.create({
      name: 'Bob Member',
      username: 'bob_bp',
      email: 'bob_bp@example.com',
      password: plainPass,
      role: 'user',
      isVerified: true,
      wallet: { balance: 400, promoBalance: 100, earnedBalance: 300 },
    });

    const adminTok = signToken(admin._id);
    const aliceTok = signToken(alice._id);
    const bobTok = signToken(bob._id);

    await runCase('1. Register rejects under-13 DOB', async () => {
      const underage = new Date();
      underage.setFullYear(underage.getFullYear() - 10);
      const r = await reqJson('POST', '/auth/register', {
        body: {
          name: 'Young User',
          username: 'young_u',
          email: 'young@example.com',
          password: 'Password123',
          dateOfBirth: underage.toISOString().split('T')[0],
          acceptTerms: true,
        },
      });
      assert.strictEqual(r.status, 400);
    });

    await runCase('2. Login records Session & LoginHistory, TOTP 2FA setup + challenge + backup code + disable', async () => {
      const setup = await reqJson('POST', '/auth/2fa/totp/setup', { token: aliceTok });
      assert.strictEqual(setup.status, 200);
      const totpData = setup.data?.data || setup.data;
      assert.ok(totpData.secret && totpData.otpauthUri.includes('otpauth://totp/'));

      const code = (() => {
        const { createHmac } = require('crypto');
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        const cleaned = totpData.secret.toUpperCase().replace(/[^A-Z2-7]/g, '');
        let bits = 0, val = 0; const bytes = [];
        for (const ch of cleaned) {
          val = (val << 5) | alphabet.indexOf(ch); bits += 5;
          if (bits >= 8) { bytes.push((val >>> (bits - 8)) & 0xff); bits -= 8; }
        }
        const key = Buffer.from(bytes);
        const counter = Math.floor(Date.now() / 1000 / 30);
        const buf = Buffer.alloc(8); buf.writeBigUInt64BE(BigInt(counter));
        const hmac = createHmac('sha1', key).update(buf).digest();
        const off = hmac[hmac.length - 1] & 0xf;
        const bin = ((hmac[off] & 0x7f) << 24) | ((hmac[off + 1] & 0xff) << 16) | ((hmac[off + 2] & 0xff) << 8) | (hmac[off + 3] & 0xff);
        return String(bin % 1000000).padStart(6, '0');
      })();

      const verifyRes = await reqJson('POST', '/auth/2fa/totp/verify', { token: aliceTok, body: { code } });
      assert.strictEqual(verifyRes.status, 200);
      const backupCodes = verifyRes.data?.data?.backupCodes || verifyRes.data?.backupCodes || [];
      assert.strictEqual(backupCodes.length, 8);

      const challenge = await reqJson('POST', '/auth/login', { body: { email: alice.email, password: 'TestPass123!' } });
      assert.strictEqual(challenge.data.data.requires2FA, true);
      assert.strictEqual(challenge.data.data.twoFactorMethod, 'totp');

      const loginBackup = await reqJson('POST', '/auth/login', {
        body: { email: alice.email, password: 'TestPass123!', backupCode: backupCodes[0] },
      });
      assert.strictEqual(loginBackup.status, 200);
      assert.ok(loginBackup.data?.data?.token || loginBackup.data?.accessToken);

      const sess = await reqJson('GET', '/users/sessions', { token: aliceTok });
      assert.strictEqual(sess.status, 200);
      assert.ok((sess.data.sessions || sess.data.data || []).length >= 1);

      const hist = await reqJson('GET', '/users/login-history', { token: aliceTok });
      assert.strictEqual(hist.status, 200);
      assert.ok((hist.data.history || hist.data.data || []).length >= 1);

      const dis = await reqJson('POST', '/auth/2fa/totp/disable', { token: aliceTok, body: { password: 'TestPass123!' } });
      assert.strictEqual(dis.status, 200);
    });

    await runCase('3. Account deactivation is reversible on login & GDPR export returns archive', async () => {
      const deact = await reqJson('POST', '/users/deactivate', { token: bobTok, body: { password: 'TestPass123!' } });
      assert.strictEqual(deact.status, 200);
      const react = await reqJson('POST', '/auth/login', { body: { email: bob.email, password: 'TestPass123!' } });
      assert.strictEqual(react.status, 200);
      assert.strictEqual(react.data.reactivated || react.data.data?.reactivated, true);
      const exp = await reqJson('GET', '/users/me/export', { token: react.data?.data?.token || bobTok });
      assert.strictEqual(exp.status, 200);
      const payload = exp.data.data || exp.data;
      assert.ok(payload.profile && payload.exportedAt);
    });

    await runCase('4. Mute/Restrict/Favorites + Comment enforcement + MutedKeywords feed filtering', async () => {
      await reqJson('POST', `/users/${bob._id}/restrict`, { token: aliceTok });
      const post = await Post.create({ user: alice._id, content: 'Testing restricted comment', location: 'Mumbai', allowDownload: false });
      const blockedComment = await reqJson('POST', `/comments/${post._id}`, { token: bobTok, body: { text: 'Blocked reply' } });
      assert.strictEqual(blockedComment.status, 403);

      await reqJson('POST', `/users/${alice._id}/favorite`, { token: bobTok });
      await reqJson('PUT', '/users/settings/privacy', { token: bobTok, body: { mutedKeywords: ['spoiler'] } });
      await Post.create({ user: alice._id, content: 'Huge movie spoiler here' });
      const feed = await reqJson('GET', '/posts/feed?favorites=true', { token: bobTok });
      assert.strictEqual(feed.status, 200);
      const feedPosts = feed.data.posts || feed.data.data || [];
      assert.ok(feedPosts.some((p) => String(p._id) === String(post._id)));
      assert.ok(!feedPosts.some((p) => p.content.includes('spoiler')));
    });

    await runCase('5. Community Notes & Bookmark Collections', async () => {
      const post = await Post.create({ user: alice._id, content: 'Fact check target' });
      const note = await reqJson('POST', `/posts/${post._id}/community-notes`, { token: bobTok, body: { summary: 'Verified source context note' } });
      assert.strictEqual(note.status, 201);
      const noteId = note.data?.data?._id || note.data?.note?._id;
      const vote = await reqJson('POST', `/posts/community-notes/${noteId}/vote`, { token: aliceTok, body: { helpful: true } });
      assert.strictEqual(vote.status, 200);
      const votedNote = vote.data?.data || vote.data?.note;
      assert.strictEqual(votedNote.helpfulVotes.length, 1);

      const col = await reqJson('POST', '/collections', { token: bobTok, body: { name: 'Architecture Refs' } });
      assert.strictEqual(col.status, 201);
      const colId = col.data?.data?._id || col.data?.collection?._id;
      const tog = await reqJson('POST', `/collections/${colId}/posts/${post._id}`, { token: bobTok });
      assert.strictEqual(tog.status, 200);
      assert.strictEqual(tog.data.added, true);
    });

    await runCase('6. Stories Stickers/Archive, Reels Audio, Search Autocomplete/History, Chat Archive/Media', async () => {
      const story = await Story.create({
        user: alice._id,
        media: 'https://example.com/s.jpg',
        type: 'image',
        stickers: [{ type: 'poll', label: 'Coffee or Tea?', payload: { options: ['Coffee', 'Tea'] }, responses: [] }],
        expiresAt: new Date(Date.now() + 86400000),
      });
      const stkRes = await reqJson('POST', `/stories/${story._id}/stickers/0/respond`, { token: bobTok, body: { value: 'Coffee' } });
      assert.strictEqual(stkRes.status, 200);
      const arch = await reqJson('GET', '/stories/archive/me', { token: aliceTok });
      assert.strictEqual(arch.status, 200);
      assert.ok((arch.data.data || []).length >= 1);

      await Reel.create({ user: alice._id, videoUrl: 'https://example.com/r.mp4', audioName: 'StudioBeat' });
      const audioRes = await reqJson('GET', '/reels/audio/StudioBeat', { token: bobTok });
      assert.strictEqual(audioRes.status, 200);
      assert.ok((audioRes.data.data || audioRes.data.reels || []).length >= 1);

      await reqJson('GET', '/search/global?q=alice&save=true', { token: bobTok });
      const hist = await reqJson('GET', '/search/history', { token: bobTok });
      const histItems = hist.data.data || hist.data.history || [];
      assert.ok(histItems.some((item) => (item?.query || item) === 'alice'));

      const chat = await Chat.create({ participants: [alice._id, bob._id], isGroup: false });
      await Message.create({ chat: chat._id, sender: alice._id, content: 'pic', media: 'https://example.com/img.png' });
      const mediaRes = await reqJson('GET', `/chat/${chat._id}/media`, { token: bobTok });
      assert.strictEqual(mediaRes.status, 200);
      assert.strictEqual((mediaRes.data.data || []).length, 1);
      const archChat = await reqJson('PUT', `/chat/${chat._id}/archive`, { token: bobTok });
      assert.strictEqual(archChat.data.archived, true);
    });

    await runCase('7. Groups moderation & Spaces demote speaker', async () => {
      const grp = await Group.create({
        name: 'Private Guild',
        handle: 'priv-guild-' + Date.now(),
        privacy: 'private',
        admins: [alice._id],
        members: [alice._id],
        moderators: [],
        joinRequests: [],
      });
      const joinReq = await reqJson('POST', `/groups/${grp._id}/join`, { token: bobTok });
      assert.strictEqual(joinReq.data.requested, true);
      const appReq = await reqJson('POST', `/groups/${grp._id}/requests/${bob._id}`, { token: aliceTok, body: { action: 'approve' } });
      assert.strictEqual(appReq.status, 200);
      const modRes = await reqJson('PUT', `/groups/${grp._id}/members`, { token: aliceTok, body: { userId: bob._id, action: 'promote_mod' } });
      assert.strictEqual(modRes.status, 200);
      const updatedGrp = modRes.data.data || modRes.data.group;
      assert.ok(updatedGrp.moderators.map((m) => String(m?._id || m)).includes(String(bob._id)));

      const sp = await Space.create({ title: 'Audio Jam', host: alice._id, speakers: [alice._id, bob._id], listeners: [], isLive: true });
      const demote = await reqJson('POST', `/spaces/${sp._id}/demote/${bob._id}`, { token: aliceTok });
      assert.strictEqual(demote.status, 200);
      assert.ok(!demote.data.data.speakers.map(String).includes(String(bob._id)));
    });

    await runCase('8. Governance (AuditLogs, FeatureFlags, Appeals), Subscriptions + Idempotency, and OpenAPI', async () => {
      const flagPut = await reqJson('PUT', '/admin/feature-flags/live_polls_v2', {
        token: adminTok,
        body: { enabled: true, rolloutPercentage: 100 },
      });
      assert.strictEqual(flagPut.status, 200);
      const flagsEval = await reqJson('GET', '/features', { token: bobTok });
      assert.strictEqual(flagsEval.data.flags.live_polls_v2, true);

      const tierRes = await reqJson('POST', '/subscriptions/tiers', {
        token: aliceTok,
        body: { name: 'Gold Patron', priceCoins: 25, perks: ['Exclusive Q&A'] },
      });
      assert.strictEqual(tierRes.status, 201);

      const idemHeaders = { 'Idempotency-Key': 'sub-idem-test-001' };
      const sub1 = await reqJson('POST', `/subscriptions/subscribe/${tierRes.data.tier._id}`, { token: bobTok, headers: idemHeaders });
      assert.strictEqual(sub1.status, 201);
      const sub2 = await reqJson('POST', `/subscriptions/subscribe/${tierRes.data.tier._id}`, { token: bobTok, headers: idemHeaders });
      assert.strictEqual(sub2.status, 201);
      assert.strictEqual(sub2.headers.get('x-idempotent-replay'), 'true');

      const ap = await reqJson('POST', '/appeals', { token: bobTok, body: { type: 'strike', reason: 'False automated strike' } });
      assert.strictEqual(ap.status, 201);
      const rev = await reqJson('PUT', `/admin/appeals/${ap.data.data._id}`, { token: adminTok, body: { status: 'approved', moderatorNote: 'Reviewed' } });
      assert.strictEqual(rev.status, 200);

      const logs = await reqJson('GET', '/admin/audit-logs', { token: adminTok });
      assert.strictEqual(logs.status, 200);
      assert.ok(logs.data.data.length >= 2);

      const stats = await reqJson('GET', '/admin/analytics', { token: adminTok });
      assert.strictEqual(stats.status, 200);
      assert.ok(stats.data.data.activeSubscriptions >= 1);

      const docs = await reqJson('GET', '/docs.json');
      assert.strictEqual(docs.status, 200);
      assert.strictEqual(docs.data.openapi, '3.0.3');
    });
  } finally {
    if (server) await new Promise((r) => server.close(r));
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop().catch(() => {});
  }

  const failed = results.filter((r) => !r.passed);
  console.log(`\nBlueprint Suite: ${results.length - failed.length}/${results.length} passed.`);
  process.exit(failed.length ? 1 : 0);
})();
