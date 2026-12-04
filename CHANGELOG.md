# Changelog

## [2026-12-04] Audit Remediation & Admin System Diagnostics Center

### Added
- Admin-only **System Health & Diagnostics Center** (`/admin/diagnostics`, `/api/v1/admin/diagnostics/{summary,indexes,errors,test-endpoints,export}`) via `backend/services/diagnosticsService.js`, `backend/controllers/diagnosticsController.js`, `backend/routes/diagnostics.js`, and `frontend/src/pages/admin/SystemDiagnostics.jsx`.
- Creator payout history (`GET /api/v1/payouts/mine`), Wallet promo vs. earned split (`wallet.promoBalance`, `wallet.earnedBalance`), Wallet PIN recovery via email OTP (`POST /api/v1/wallet/pin/reset-request`, `POST /api/v1/wallet/pin/reset-confirm`), `POST /api/v1/auth/resend-otp`, and Reel comments routes (`GET/POST /api/v1/reels/:postId/comments`).
- Shared transaction/wallet helpers (`backend/utils/walletHelper.js`), production index sync script (`backend/scripts/syncIndexes.js`), and isolated remediation integration test suite (`backend/scripts/verify_remediation_suite.js`).

### Security & Integrity Fixes
- Prevented double payouts and post-rejection payouts using atomic `{ _id, status: 'pending' }` transitions in `payoutController.markPaid`, plus upfront method/details validation and strict `earnedBalance` withdrawal enforcement.
- Retired unbounded `/wallet/airdrop` route and blocked self-DM quest farming on `send_dm`.
- Enforced `optionalAuth`, blocked-user filtering, private-profile checks, and `redactPaywalledPost` across search (`/search`, `/search/global`), `/tags/search`, group posts, saved posts, and trending posts.
- Enforced password verification and expanded PII scrubbing (`googleId`, `username`, `wallet`, `passkeyCredentials`) on `deleteAccount`; rejected empty posts and defaulted `privateProfile` author posts to `followers` visibility.
- Reordered `checkMaintenance` after DB readiness gate in `backend/server.js`, stripped query strings in `requestLogger`, hid internal 500 error messages in production, and truncated local `backend/logs/*.log`.

### Frontend Fixes
- **Main Feed Mount Deadlock & Image Loading ([`Feed.jsx`](frontend/src/pages/home/Feed.jsx), [`PostCard.jsx`](frontend/src/components/posts/PostCard.jsx), [`vite.config.js`](frontend/vite.config.js), [`index.css`](frontend/src/index.css))**: Fixed an initialization bug where `initialLoading = true` forced `isLoadingRef.current = true` before initial `load(true)` ran, causing `Feed.jsx` to abort its initial `/posts/feed` request and stay stuck on loading skeletons; added request-sequence cancellation, error retry/empty states, `post.image` fallback and Lightbox sync in `PostCard.jsx`, defined missing `.no-scrollbar` CSS utilities in `index.css`, and restricted Workbox runtime image caching to `statuses: [200]` instead of caching transient `0` responses for 30 days.
- **Deployment Configuration ([`package.json`](package.json), [`package-lock.json`](package-lock.json), [`ConfirmModal.jsx`](frontend/src/components/common/ConfirmModal.jsx), [`vercel.json`](vercel.json), [`frontend/vercel.json`](frontend/vercel.json))**: Replaced missing `lucide-react` import in `ConfirmModal.jsx` with `react-icons/io5` (`IoWarningOutline`, `IoClose`) which broke clean Vercel Vite builds after `lucide-react` was removed from root `package.json`, synced root `package-lock.json` with `package.json` for `npm ci`, updated `engines.node` to `22.x`, and aligned Render backend URLs (`https://social-app-backend-9m6k.onrender.com`) across rewrites, CSP, Socket.IO, and CORS defaults.
- Fixed Reels like endpoint (`PUT /reels/like/:id`), replaced fake `"K"` counters with real counts, gated demo reels to dev mode, removed production `DEMO_LIVES` fallback in `LiveList.jsx`, and removed hardcoded `linktr.ee` fallback in `ProfilePage.jsx`.
- Preserved theme/UI storage on logout/401 in `authSlice.js`, added `X-Device-Id` and `updateSocketAuth` in `api.js`, aligned `apiSlice.js` baseUrl, and wired Resend OTP (`VerifyAccount.jsx`), Password Change & PIN OTP Reset (`SettingsPage.jsx`), Collab Invite Accept (`NotificationsPage.jsx`), Group Enclave Feed (`GroupsPage.jsx`), and Payout History & Balances (`WalletPage.jsx`).

See [docs/AUDIT_REMEDIATION_SUMMARY.md](docs/AUDIT_REMEDIATION_SUMMARY.md) for verification output details.
