# SocialVerse Audit Remediation & System Diagnostics Changelog (December 2026)

This document summarizes the verified security, correctness, economy, reliability, UI wiring, and observability remediations applied on top of commit `2935651d`.

## 1. Economy, Payouts & Wallet Integrity
- **Promo vs. Creator Earnings Split ([`User.js`](../backend/models/User.js), [`walletHelper.js`](../backend/utils/walletHelper.js), [`walletController.js`](../backend/controllers/walletController.js), [`routes/wallet.js`](../backend/routes/wallet.js))**:
  - Added `wallet.promoBalance` and `wallet.earnedBalance` while keeping `wallet.balance` synchronized for display compatibility.
  - Daily bonus (`+50`), daily quests, welcome verification/Google welcome bonuses, referral bonuses, and game score rewards credit `promoBalance` only.
  - Creator revenue streams (tips, reel tips, paywalled post unlocks, live superchats, store/marketplace sales, and HMAC-verified coin purchases) credit `earnedBalance`.
  - Spend debits draw down `promoBalance` before `earnedBalance` via shared `debitSpendCoins` / `refundSpendDebit` helpers.
- **Standalone vs. Replica-Set Safe Transactions ([`walletHelper.js`](../backend/utils/walletHelper.js))**:
  - Added `startOptionalTransaction()` checking MongoDB topology (`ReplicaSet|Sharded`) before starting multi-document sessions, preventing `IllegalOperation` errors on standalone MongoDB / `MongoMemoryServer` instances across `payoutController`, `walletController`, `shopController`, `marketplaceController`, `appsController`, and `pollsController`.
- **Payout Hardening ([`Payout.js`](../backend/models/Payout.js), [`payoutController.js`](../backend/controllers/payoutController.js), [`routes/payouts.js`](../backend/routes/payouts.js))**:
  - Expanded `method` enum (`upi`, `bank`, `manual`, `scheduled`, `auto`) and added `payoutDetails` plus `{ creator: 1, createdAt: -1 }` index.
  - `exports.create` validates `method`, `details`, and minimum amount before deducting from `wallet.earnedBalance` (blocking promo coin withdrawals).
  - `exports.markPaid` atomically transitions `{ _id, status: 'pending' } -> 'paid'` and returns `409 Conflict` for already paid/rejected/failed payouts.
  - `exports.reject` refunds both `wallet.balance` and `wallet.earnedBalance`.
  - Added `GET /api/v1/payouts/mine` for creator withdrawal history.
- **Retired Unbounded Airdrop & Self-DM Quest Exploit**:
  - Removed `POST /wallet/airdrop` route (returns `404` unmounted; handler returns `410`).
  - Updated `getDailyQuests` (`send_dm`) to require at least one distinct peer participant in the chat.
- **Wallet PIN OTP Recovery (`POST /api/v1/wallet/pin/reset-request`, `POST /api/v1/wallet/pin/reset-confirm`)**:
  - Email OTP reset flow backed by Redis or in-memory expiry store + rate-limited verification.

## 2. Privacy, Search, Posts, Auth & Server Reliability
- **Paywall Redaction & Search Privacy ([`search.js`](../backend/routes/search.js), [`searchController.js`](../backend/controllers/searchController.js), [`tags.js`](../backend/routes/tags.js), [`postsController.js`](../backend/controllers/postsController.js), [`groupsController.js`](../backend/controllers/groupsController.js), [`extraController.js`](../backend/controllers/extraController.js))**:
  - Exported `redactPaywalledPost` from `postsController` and applied it across `/search/global`, legacy `/search`, group feeds, and saved bookmarks.
  - Added `optionalAuth` to `/search/global` and `/users/search`; filtered blocked users and private-profile posts unless viewer is author/follower.
  - Hardened `/tags/search` with regex escaping and pre-`$unwind` `$match` filtering for public, published posts.
  - `createPost` rejects empty posts, uploads media concurrently via `Promise.all`, forces `followers` visibility for `privateProfile` authors, and restricts `post:created` socket broadcast for `private` posts.
  - `getFeed` strips raw `likes` arrays and disables random `$sample` discovery fill when cursor pagination params are present.
  - Added `'like'` and `'follow'` notifications via `createNotification`.
- **Auth OTP Resend & Account Deletion ([`authValidator.js`](../backend/validators/authValidator.js), [`routes/auth.js`](../backend/routes/auth.js), [`authController.js`](../backend/controllers/authController.js), [`usersController.js`](../backend/controllers/usersController.js))**:
  - Added `POST /api/v1/auth/resend-otp` with 60s resend cooldown and `otpLimiter`.
  - Updated `deleteAccount` to require current password for password-based accounts and scrub `googleId`, `username`, `registrationIp`, `wallet`, `walletPin`, and `passkeyCredentials`.
  - Stripped `followers`, `following`, and `googleId` when viewing another user's profile in `getUserById`.
- **Database Indexes, Logging, Middleware Order & Startup Retry ([`db.js`](../backend/config/db.js), [`syncIndexes.js`](../backend/scripts/syncIndexes.js), [`server.js`](../backend/server.js), [`requestLogger.js`](../backend/middleware/requestLogger.js), [`errorHandler.js`](../backend/middleware/errorHandler.js))**:
  - Added retry/backoff for Atlas startup connections and indexes for `users.blockedUsers`, `users.googleId`, `users.referralCode`, `groups.handle`, `followrequests.{from,to}`, and `payouts.{creator,createdAt}`.
  - Moved `checkMaintenance` middleware after the `/api` DB readiness gate in `server.js`.
  - Stripped query strings in `requestLogger`, suppressed internal 500 `err.message` in `production`, and truncated local gitignored `backend/logs/*.log`.

## 3. Admin System Health & Diagnostics Center
- **Backend ([`diagnosticsService.js`](../backend/services/diagnosticsService.js), [`diagnosticsController.js`](../backend/controllers/diagnosticsController.js), [`routes/diagnostics.js`](../backend/routes/diagnostics.js), [`routes/admin.js`](../backend/routes/admin.js))**:
  - Protected under `protect` + `restrictTo('admin')` + `founderEnclaveGuard` at `/api/admin/diagnostics/*` and `/api/v1/admin/diagnostics/*`.
  - Tracks bounded request/error/latency telemetry (redacting Bearer tokens and emails), cron job execution status (`publishScheduledPosts`, `storyCleanup`), MongoDB/Redis ping & status, Socket.IO & Mediasoup metrics, redacted integration booleans, live index inspection, and safe internal probes.
- **Frontend ([`SystemDiagnostics.jsx`](../frontend/src/pages/admin/SystemDiagnostics.jsx), [`App.jsx`](../frontend/src/App.jsx), [`AdminDashboard.jsx`](../frontend/src/pages/admin/AdminDashboard.jsx), [`Navbar.jsx`](../frontend/src/components/layouts/Navbar.jsx))**:
  - Built `/admin/diagnostics` UI with 5s live polling toggle, health/index/error/probe tabs, and JSON diagnostic export.

## 4. Frontend Repairs & End-to-End Wiring
- **Main Feed Loading & Image Resilience ([`Feed.jsx`](../frontend/src/pages/home/Feed.jsx), [`PostCard.jsx`](../frontend/src/components/posts/PostCard.jsx), [`ConfirmModal.jsx`](../frontend/src/components/common/ConfirmModal.jsx), [`vite.config.js`](../frontend/vite.config.js), [`index.css`](../frontend/src/index.css), [`package.json`](../package.json), [`package-lock.json`](../package-lock.json))**: Fixed a mount deadlock in `Feed.jsx` where `initialLoading = true` set `isLoadingRef.current = true` before the initial `load(true)` ran (blocking `/posts/feed` completely); added request sequence tracking, explicit error retry/empty states, `localPost.image` fallback/lightbox parity in `PostCard.jsx`, `.no-scrollbar` CSS utility rules in `index.css`, changed Workbox runtime image caching from `statuses: [0, 200]` to `[200]`, aligned Vercel/CORS/Socket Render URLs to `social-app-backend-9m6k.onrender.com`, replaced undeclared `lucide-react` import in `ConfirmModal.jsx` with `react-icons/io5`, synced root `package-lock.json`, and set `engines.node` (`22.x`) to unblock Vercel clean builds.
- **Reels ([`routes/reels.js`](../backend/routes/reels.js), [`ReelsPage.jsx`](../frontend/src/pages/reels/ReelsPage.jsx))**: Fixed like endpoint to `PUT /reels/like/:id`, added `GET/POST /reels/:postId/comments` + `DELETE /reels/comments/:commentId`, wired delete reel, replaced fake `"K"` counts with real counts, and gated `DEMO_REELS` behind `import.meta.env.DEV`.
- **Live & Profile Demo Separation ([`LiveList.jsx`](../frontend/src/pages/live/LiveList.jsx), [`ProfilePage.jsx`](../frontend/src/pages/profile/ProfilePage.jsx))**: Removed production `DEMO_LIVES` fallback and removed hardcoded `https://linktr.ee/sidhanta` website fallback.
- **Auth & API Client ([`authSlice.js`](../frontend/src/redux/slices/authSlice.js), [`api.js`](../frontend/src/services/api.js), [`apiSlice.js`](../frontend/src/redux/apiSlice.js))**: Scoped logout/401 cleanup to auth storage keys only (preserving theme/UI preferences), attached `X-Device-Id` on API & refresh calls, called `updateSocketAuth` after refresh, aligned `apiSlice` `baseUrl` with `/api`, and corrected `5xx` error toast wording.
- **User Flows**: Wired `Resend OTP` in [`VerifyAccount.jsx`](../frontend/src/pages/auth/VerifyAccount.jsx), Password Change / Wallet PIN Email OTP Reset / Password Delete confirmation in [`SettingsPage.jsx`](../frontend/src/pages/settings/SettingsPage.jsx), `Accept Collaboration` button in [`NotificationsPage.jsx`](../frontend/src/pages/notifications/NotificationsPage.jsx), Group Enclave Feed & Post composer modal in [`GroupsPage.jsx`](../frontend/src/pages/groups/GroupsPage.jsx), and `promoBalance` / `earnedBalance` breakdown + `My Withdrawal Requests` in [`WalletPage.jsx`](../frontend/src/pages/wallet/WalletPage.jsx).

## 5. Blueprint Expansion, Compliance & Anti-Slop Release Gate
- **Backend Governance, Auth Lifecycle & Engagement**:
  - Fixed `backend/services/diagnosticsService.js` (`./mediasoupService` -> `./mediasoup`).
  - Added models & routes for `Session`, `LoginHistory`, `AuditLog`, `FeatureFlag`, `Appeal`, `CommunityNote`, `BookmarkCollection`, `SubscriptionTier`, `Subscription`, and `AnalyticsEvent`.
  - Wired RFC-6238 TOTP 2FA + backup codes, reversible deactivation, DOB age check (`13+`), GDPR JSON data export, HTTP `Idempotency-Key` middleware (`backend/middleware/idempotency.js`), and OpenAPI docs (`/api/v1/docs.json` and `/api/v1/docs`).
  - Updated [Feed / Explore / Chat / PostCard / Groups / Reels / Stories / Events / Spaces / AdminDashboard / SafetyPage / CreatorStudio / SupportCenter / Register] and added [LegalPages.jsx](../frontend/src/pages/legal/LegalPages.jsx) (`/privacy`, `/terms`, `/guidelines`, `/cookies`, `/grievance`) plus [CookieConsentBanner.jsx](../frontend/src/components/common/CookieConsentBanner.jsx).
- **30-Point Anti-Slop Design System & Lighthouse Accessibility Remediation**:
  - Replaced `Inter` with `Plus Jakarta Sans`, `Sora`, and `JetBrains Mono` (`display=optional` to eliminate font-swap CLS) and shifted surfaces to calibrated dark slate (`#0B0D11` / `#12151C`) and Stone (`#F3F2EE`).
  - Removed all `lucide-react` usages, emojis, em dashes, sparkle/glow icons, `backdrop-blur`, `border-l-*` stripes, fake terminal theater, hover scaling (`motionPresets.js`), neon `#00F2FE`/`#38BDF8`/`#FF6B8A` accents, and multi-stop rainbow gradients.
  - Added [Skeleton.jsx](../frontend/src/components/common/Skeleton.jsx) async loaders (`Explore`, `Saved`, `NotificationsPage`), [robots.txt](../frontend/public/robots.txt), lightweight `/logo.svg` replacing 324 KiB JPEG in header logo, WCAG AA `>= 4.5:1` Cobalt/muted text contrast fixes, and deferred PWA SW registration.
- **Boot Optimization, Redux Badge Sync & Lint Hardening**:
  - Scoped `GoogleOAuthProvider` inside [GoogleLoginButton.jsx](../frontend/src/components/auth/GoogleLoginButton.jsx), split `MainLayout` / `Navbar` / `NotFound` / `UpdateNotificationBanner` into lazy chunks, and removed `framer-motion` from [ProtectedRoute.jsx](../frontend/src/components/common/ProtectedRoute.jsx), [VideoContext.jsx](../frontend/src/contexts/VideoContext.jsx), and [UpdateNotificationBanner.jsx](../frontend/src/components/common/UpdateNotificationBanner.jsx), shrinking the main entrypoint chunk from `207.07 kB` to `93.91 kB` (with `index` shell `55.96 kB`).
  - Synchronized notification unread counts via [notificationSlice.js](../frontend/src/redux/slices/notificationSlice.js) across [Navbar.jsx](../frontend/src/components/layouts/Navbar.jsx), [HeaderTopBar.jsx](../frontend/src/components/common/HeaderTopBar.jsx), and [NotificationsPage.jsx](../frontend/src/pages/notifications/NotificationsPage.jsx).
  - Resolved all `34` ESLint warnings (stale closures in `Feed`, `CommentsModal`, `ProfilePage`, `ReelsPage`, `ChatBox`, `ChatPage`, `AdminDashboard`, `Saved`, `Game2048`, `VerifyAccount`, `CreatePostModal`, etc.) and added `localStorage` availability guarding in [authSlice.js](../frontend/src/redux/slices/authSlice.js).
  - Gated demo fallbacks in [StoriesPage.jsx](../frontend/src/pages/stories/StoriesPage.jsx) and [EventsPage.jsx](../frontend/src/pages/events/EventsPage.jsx) behind `import.meta.env.DEV`.
- **CI/CD & Test Coverage**: Added [.github/workflows/ci.yml](../.github/workflows/ci.yml), [verify_blueprint_suite.js](../backend/scripts/verify_blueprint_suite.js), and Vitest + React Testing Library suite ([app.test.jsx](../frontend/src/__tests__/app.test.jsx)).

## 6. Verification Results (Latest Post-Edit Run)
- `node -c` across all non-`node_modules` `backend/**/*.js`: `ALL_BACKEND_SYNTAX_OK`
- `node backend/scripts/verify_remediation_suite.js`: `9/9` passed
- `node backend/scripts/verify_blueprint_suite.js`: `8/8` passed
- `npm test --prefix backend` (`run_full_system_test.js`): `15/15 PASSED`
- `npm run lint --prefix frontend`: `0 errors, 0 warnings`
- `npx vitest run --prefix frontend`: `1` test file, `8/8` tests passed
- `npm run build --prefix frontend`: built cleanly in `13.13s` (`dist/`, `99 entries` precache)
- `autocannon` (`20` concurrent connections, `5s` per route against in-memory Express/Mongo):
  - `/api/v1/health`: `5260.6 req/s`, `3.25 ms` mean (`25 ms` p99), `0` errors
  - `/api/v1/docs.json`: `3826.6 req/s`, `4.72 ms` mean (`22 ms` p99), `0` errors
  - `/api/v1/posts/feed`: `278.61 req/s`, `71.02 ms` mean (`243 ms` p99), `0` errors
  - `/api/v1/search/global?q=bench`: `238.2 req/s`, `83.2 ms` mean (`216 ms` p99), `0` errors
- `lighthouse` (`http://127.0.0.1:4175/welcome`): Performance `85`, Accessibility `100`, Best Practices `100`, SEO `100`.
