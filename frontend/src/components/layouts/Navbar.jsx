// frontend/src/components/layouts/Navbar.jsx
import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { motion, AnimatePresence } from 'framer-motion';
import {
  IoHomeOutline,
  IoHome,
  IoCompassOutline,
  IoCompass,
  IoVideocamOutline,
  IoVideocam,
  IoChatbubbleEllipsesOutline,
  IoChatbubbleEllipses,
  IoHeartOutline,
  IoHeart,
  IoBookmarkOutline,
  IoBookmark,
  IoCalendarOutline,
  IoCalendar,
  IoStorefrontOutline,
  IoStorefront,
  IoTimeOutline,
  IoTime,
  IoPeopleOutline,
  IoPeople,
  IoPersonOutline,
  IoPerson,
  IoAdd,
  IoNotificationsOutline,
  IoCheckmarkCircle,
  IoDownloadOutline,
  IoGridOutline,
  IoGameControllerOutline,
  IoWalletOutline,
  IoStatsChartOutline,
  IoFlameOutline,
  IoShieldCheckmarkOutline,
  IoSettingsOutline,
  IoChevronDown,
  IoChevronUp,
  IoClose,
  IoMenuOutline,
  IoSearch,
  IoLogOutOutline,
} from 'react-icons/io5';
import { FaCrown } from 'react-icons/fa';

import { useSocket } from '../../contexts/SocketContext';
import { logout } from '../../redux/slices/authSlice';
import { fetchUnreadCount, clearUnread, decrementUnread, incrementUnread } from '../../redux/slices/notificationSlice';
import ThemeSelector from '../ui/ThemeSelector';
import UserAvatar from '../ui/UserAvatar';
import usePWAInstall from '../../hooks/usePWAInstall';
import { scrollToTop } from '../../utils/scrollUtils';
import { useTheme } from '../../contexts/ThemeProvider';
import Logo from '../ui/Logo';
import API from '../../services/api';
import { playSound } from '../../utils/soundEffects';

const NavItem = ({ to, iconActive, iconInactive, label, active, badge = 0, currentTheme, onClick }) => (
  <Link
    to={to}
    onClick={onClick}
    className={`relative my-0.5 flex items-center justify-between rounded-lg px-3.5 py-2.5 transition-colors duration-150 cursor-pointer ${
      active
        ? 'font-semibold text-[#F2EBE2]'
        : 'text-[#CEC7BE]/80 hover:bg-[#F2EBE2]/[0.05] hover:text-[#F2EBE2]'
    }`}
  >
    {active && (
      <motion.span
        layoutId="activeNavSurface"
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        className="absolute inset-0 rounded-lg border"
        style={{
          backgroundColor: `${currentTheme.accent}18`,
          borderColor: `${currentTheme.accent}42`,
        }}
      />
    )}
    <div className="relative z-10 flex items-center gap-3.5">
      <div
        className="text-lg transition-colors duration-150"
        style={active ? { color: currentTheme.accent } : {}}
      >
        {active ? iconActive : iconInactive}
      </div>
      <span className="text-[13.5px] tracking-tight">{label}</span>
    </div>

    {badge > 0 && (
      <span
        className="relative z-10 rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#F2EBE2] tabular-nums"
        style={{ backgroundColor: '#8B1E2B' }}
      >
        {badge > 99 ? '99+' : badge}
      </span>
    )}

    {active && (
      <motion.div
        layoutId="activeNavPip"
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full"
        style={{ backgroundColor: currentTheme.accent }}
      />
    )}
  </Link>
);

export default function Navbar() {
  const { user } = useSelector((s) => s.auth);
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { socket } = useSocket();
  const { isReady, installApp } = usePWAInstall();
  const { currentTheme } = useTheme();

  const [msgCount, setMsgCount] = useState(0);
  const activityCount = useSelector((s) => s.notifications?.unreadCount || 0);
  const [showMoreFeatures, setShowMoreFeatures] = useState(() =>
    ['/creator-studio', '/support', '/nearby', '/live', '/games', '/wallet', '/analytics', '/discover', '/feature-hub', '/scheduled-posts', '/discovery', '/settings', '/admin'].some((p) =>
      location.pathname.startsWith(p)
    )
  );
  const [showMobileDrawer, setShowMobileDrawer] = useState(false);
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  // Close mobile drawer on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && showMobileDrawer) {
        setShowMobileDrawer(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showMobileDrawer]);

  useEffect(() => {
    if (location.pathname.startsWith('/chat')) {
      setMsgCount(0);
    }
    if (location.pathname.startsWith('/notifications')) {
      dispatch(clearUnread());
    }
  }, [location.pathname, dispatch]);

  useEffect(() => {
    if (!user?._id) return;
    dispatch(fetchUnreadCount());
    API.get('/chat')
      .then((res) => {
        const chats = Array.isArray(res.data) ? res.data : res.data?.data || [];
        const myIdStr = String(user._id);
        const unreadMsgs = chats.reduce((sum, c) => sum + (Number(c?.unread?.[myIdStr]) || 0), 0);
        setMsgCount(unreadMsgs);
      })
      .catch(() => {});
  }, [user?._id, dispatch]);

  useEffect(() => {
    const onRead = () => dispatch(clearUnread());
    const onDec = () => dispatch(decrementUnread());
    const onChatRead = () => setMsgCount(0);
    window.addEventListener('notificationsRead', onRead);
    window.addEventListener('notificationDecremented', onDec);
    window.addEventListener('chat:read', onChatRead);
    return () => {
      window.removeEventListener('notificationsRead', onRead);
      window.removeEventListener('notificationDecremented', onDec);
      window.removeEventListener('chat:read', onChatRead);
    };
  }, [dispatch]);

  useEffect(() => {
    if (!socket) return undefined;
    const onNewMessage = (payload) => {
      const msg = payload?.message || payload;
      const senderId = String(msg?.sender?._id || msg?.sender || '');
      const chatId = String(payload?.chatId || msg?.chat || '');
      if (senderId && user?._id && senderId === String(user._id)) return;
      if (pathnameRef.current.startsWith('/chat') && (!chatId || pathnameRef.current.includes(chatId))) return;
      setMsgCount((c) => c + 1);
    };
    const onNewNotification = () => {
      if (!pathnameRef.current.startsWith('/notifications')) {
        dispatch(incrementUnread());
      }
    };
    socket.on('chat:message', onNewMessage);
    socket.on('receiveMessage', onNewMessage);
    socket.on('notification', onNewNotification);
    return () => {
      socket.off('chat:message', onNewMessage);
      socket.off('receiveMessage', onNewMessage);
      socket.off('notification', onNewNotification);
    };
  }, [socket, user?._id, dispatch]);

  const isActive = (path) => {
    if (path === '/' && (location.pathname === '/' || location.pathname === '/welcome')) return true;
    if (path === '/chat' && location.pathname.startsWith('/chat/call/')) return false;
    return location.pathname.startsWith(path) && path !== '/';
  };

  const handleSignOut = () => {
    API.post('/auth/logout').catch(() => {});
    dispatch(logout());
    window.dispatchEvent(new CustomEvent('auth:logout'));
    setShowMobileDrawer(false);
    navigate('/login', { replace: true });
  };

  const triggerHaptic = (ms = 15) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (_) {}
    }
  };

  const openCreate = () => {
    triggerHaptic(20);
    window.dispatchEvent(new CustomEvent('openCreatePost'));
  };

  // Core Main Sidebar Links (Images 1 & 2)
  const navLinks = [
    { to: '/', label: 'Home', iconActive: <IoHome />, iconInactive: <IoHomeOutline /> },
    { to: '/explore', label: 'Explore', iconActive: <IoCompass />, iconInactive: <IoCompassOutline /> },
    { to: '/reels', label: 'Reels', iconActive: <IoVideocam />, iconInactive: <IoVideocamOutline /> },
    { to: '/chat', label: 'Messages', iconActive: <IoChatbubbleEllipses />, iconInactive: <IoChatbubbleEllipsesOutline />, badge: msgCount > 0 ? msgCount : null },
    { to: '/notifications', label: 'Notifications', iconActive: <IoHeart />, iconInactive: <IoHeartOutline />, badge: activityCount > 0 ? activityCount : null },
    { to: '/groups', label: 'Groups', iconActive: <IoPeople />, iconInactive: <IoPeopleOutline /> },
    { to: '/events', label: 'Events', iconActive: <IoCalendar />, iconInactive: <IoCalendarOutline /> },
    { to: '/saved', label: 'Saved', iconActive: <IoBookmark />, iconInactive: <IoBookmarkOutline /> },
    { to: '/memories', label: 'Memories', iconActive: <IoTime />, iconInactive: <IoTimeOutline /> },
    { to: '/shop', label: 'Marketplace', iconActive: <IoStorefront />, iconInactive: <IoStorefrontOutline /> },
  ];

  // Extended Previous App Features (Fully Preserved & Integrated)
  const studioFeatures = [
    { to: '/creator-studio', label: 'Creator Studio', icon: <IoStatsChartOutline /> },
    { to: '/support', label: 'Support & Help Desk', icon: <IoShieldCheckmarkOutline /> },
    { to: '/nearby', label: 'Creators Nearby', icon: <IoCompassOutline /> },
    { to: '/live', label: 'Live Studio', icon: <IoVideocamOutline /> },
    { to: '/games', label: 'Games Arcade', icon: <IoGameControllerOutline /> },
    { to: '/wallet', label: 'Creator Wallet', icon: <IoWalletOutline /> },
    { to: '/analytics', label: 'Analytics', icon: <IoStatsChartOutline /> },
    { to: '/discover', label: 'Swipe Discovery', icon: <IoFlameOutline /> },
    { to: '/feature-hub', label: 'Features Hub', icon: <IoGridOutline /> },
    { to: '/scheduled-posts', label: 'Scheduled Posts', icon: <IoTimeOutline /> },
    { to: '/discovery/follow-suggestions', label: 'Discover People', icon: <IoPeopleOutline /> },
    { to: '/settings', label: 'Settings', icon: <IoSettingsOutline /> },
    ...(user?.role === 'admin' || user?.isFounder
      ? [
          { to: '/admin/dashboard', label: 'Admin Enclave', icon: <IoShieldCheckmarkOutline /> },
          { to: '/admin/diagnostics', label: 'Diagnostics', icon: <IoStatsChartOutline /> },
        ]
      : []),
  ];

  const displayName = user?.name || 'User';
  const username = user?.username || 'member';

  return (
    <>
      {/* =========================================================================
          DESKTOP LEFT SIDEBAR (Images 1 & 2)
          ========================================================================= */}
      <aside
        className="hidden md:flex h-screen w-[275px] flex-col border-r border-[var(--border-subtle)] bg-[#141013] fixed left-0 top-0 z-40 transition-colors duration-150"
        style={{
          borderColor: currentTheme.border || 'rgba(201, 206, 214, 0.12)',
        }}
      >
        {/* Brand & Mini Profile Header */}
        <div className="p-5 pb-3">
          <Link to="/" onClick={scrollToTop} className="block cursor-pointer">
            <Logo size={40} subtitle="Beyond Social" />
          </Link>

          {/* User Mini Profile Badge with iridescent border */}
          {user && (
            <Link
              to={`/profile/${user._id}`}
              className="mt-4 flex items-center gap-3 rounded border border-white/10 bg-[var(--bg-surface)]/[0.03] p-2.5 transition-all hover:bg-[var(--bg-surface)]/[0.07] hover:border-white/20 group cursor-pointer"
            >
              <div
                className="rounded-full p-[2px]"
                style={{
                  backgroundColor: currentTheme.accent,
                }}
              >
                <UserAvatar
                  src={user.avatar}
                  name={user.name}
                  userId={user._id}
                  className="h-10 w-10 border border-[#0D0A0C]"
                  showStatus={false}
                />
              </div>

              <div className="min-w-0 flex-1 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="font-display text-sm font-semibold text-[#F2EBE2] truncate">{displayName}</span>
                  <IoCheckmarkCircle className="text-[#C9957A] text-sm shrink-0" />
                </div>
                <span className="text-xs text-[#A69D93] font-mono block truncate">@{username}</span>
              </div>
            </Link>
          )}

          {/* Gamification Level & Dynamic XP Card */}
          {user && (() => {
            const level = user.level || 1;
            const xp = user.xp || 0;
            const nextLevelXp = level * 1000;
            const currentLevelProgress = xp % 1000;
            const progressPct = Math.min(100, Math.max(6, Math.round((currentLevelProgress / 1000) * 100)));

            return (
              <div className="mt-3 rounded-lg border border-[#F2EBE2]/10 bg-[#181316]/90 p-3">
                <div className="flex items-center justify-between text-xs font-semibold text-[#F2EBE2]">
                  <span className="flex items-center gap-1.5 text-[#DFB197]">
                    <FaCrown size={11} className="text-[#C9957A]" /> Level {level}
                  </span>
                  <span className="font-mono text-[11px] text-[#A69D93] tabular-nums">
                    {xp.toLocaleString()} / {nextLevelXp.toLocaleString()} XP
                  </span>
                </div>

                {/* Tactile Copper XP Bar */}
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F2EBE2]/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${progressPct}%` }}
                    transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full"
                    style={{
                      background: `linear-gradient(90deg, ${currentTheme.color}, ${currentTheme.accent})`,
                    }}
                  />
                </div>
              </div>
            );
          })()}
        </div>

        {/* Scrollable Nav Items */}
        <div className="flex-1 overflow-y-auto px-4 py-1 custom-scrollbar">
          <nav className="space-y-0.5">
            {navLinks.map((item) => (
              <NavItem
                key={item.label}
                {...item}
                active={isActive(item.to)}
                currentTheme={currentTheme}
              />
            ))}

            {/* Expandable "Studio & More" Menu for All Previous Features */}
            <div className="pt-2">
              <button
                type="button"
                aria-expanded={showMoreFeatures}
                onClick={() => setShowMoreFeatures((p) => !p)}
                className="w-full flex items-center justify-between px-4 py-2 rounded text-xs font-bold text-[#CBD5E1]/80 hover:text-white hover:bg-[var(--bg-surface)]/[0.04] transition-all cursor-pointer"
              >
                <span>Studio &amp; More Features</span>
                {showMoreFeatures ? <IoChevronUp size={14} /> : <IoChevronDown size={14} />}
              </button>

              <AnimatePresence>
                {showMoreFeatures && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="space-y-0.5 pl-2 overflow-hidden mt-1"
                  >
                    {studioFeatures.map((feat) => (
                      <Link
                        key={feat.label}
                        to={feat.to}
                        className={`flex items-center gap-3 px-3 py-2 rounded text-xs font-semibold transition-all ${
                          isActive(feat.to)
                            ? 'text-white bg-[#EFE7DC]/10 font-bold'
                            : 'text-[#CBD5E1]/70 hover:text-white hover:bg-[var(--bg-surface)]/[0.04]'
                        }`}
                        style={isActive(feat.to) ? { color: currentTheme.accent } : {}}
                      >
                        <span className="text-base">{feat.icon}</span>
                        <span>{feat.label}</span>
                      </Link>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </nav>

          <button
            type="button"
            onClick={() => {
              playSound('install');
              if (isReady) installApp();
              else window.dispatchEvent(new CustomEvent('openInstallApp'));
            }}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded py-2.5 text-xs font-bold text-[#EFE7DC] transition-colors cursor-pointer"
            style={{
              backgroundColor: currentTheme.color,
            }}
          >
            <IoDownloadOutline size={16} /> Install SocialVerse App
          </button>
        </div>

        {/* Bottom Theme Selector & Sign Out Widget */}
        <div className="p-4 border-t border-white/10 space-y-2.5">
          <ThemeSelector />
          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center justify-center gap-2 rounded border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-bold text-[#B91C1C] hover:bg-rose-500/20 hover:text-rose-200 transition cursor-pointer"
            >
              <IoLogOutOutline size={15} /> Sign Out
            </button>
          )}
        </div>
      </aside>

      {/* =========================================================================
          MOBILE TOP BAR (Image 3, Screen 1)
          ========================================================================= */}
      <header className="fixed left-0 right-0 top-0 z-40 flex h-14 items-center justify-between border-b border-[#F2EBE2]/10 bg-[#120E11]/90 backdrop-blur-md px-4 md:hidden">
        {/* Left Menu / User Avatar */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowMobileDrawer(true)}
            className="p-1 -ml-1 text-white/80 hover:text-white cursor-pointer"
          >
            <IoMenuOutline size={24} />
          </button>

          {user && (
            <Link to={`/profile/${user._id}`} className="flex items-center">
              <UserAvatar
                src={user.avatar}
                name={user.name}
                userId={user._id}
                disableLink
                className="h-8 w-8 border border-white/20"
                showStatus={false}
              />
            </Link>
          )}
        </div>

        {/* Centered Brand Logo linking Home */}
        <Link to="/" onClick={scrollToTop} className="cursor-pointer">
          <Logo size={32} showText={true} subtitle="Beyond Social" />
        </Link>

        {/* Search & Notification Bell on Right */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('openCommandPalette'))}
            aria-label="Search"
            className="text-white/85 hover:text-white p-1 cursor-pointer"
          >
            <IoSearch size={20} />
          </button>
          <Link to="/notifications" className="relative text-white p-1">
            <IoNotificationsOutline size={22} />
            {activityCount > 0 && (
              <span className="absolute top-0 right-0 flex h-4 w-4 items-center justify-center rounded-full bg-[#8B1E2B] text-[10px] font-bold text-[#F2EBE2] tabular-nums">
                {activityCount > 9 ? '9+' : activityCount}
              </span>
            )}
          </Link>
        </div>
      </header>

      {/* =========================================================================
          MOBILE SLIDE-OVER DRAWER (Access to all features on mobile)
          ========================================================================= */}
      <AnimatePresence>
        {showMobileDrawer && (
          <div 
            className="fixed inset-0 z-50 flex md:hidden bg-black/80 transition-opacity"
            onClick={() => setShowMobileDrawer(false)}
          >
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 280 }}
              drag="x"
              dragDirectionLock
              dragConstraints={{ left: -320, right: 0 }}
              dragElastic={{ left: 0.25, right: 0 }}
              onDragEnd={(e, info) => {
                // Allows swiping or flicking left to close
                if (info.offset.x < -45 || info.velocity.x < -200) {
                  setShowMobileDrawer(false);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-4/5 max-w-xs h-full bg-[#141013] border-r border-white/15 p-5 flex flex-col overflow-y-auto relative touch-pan-y"
            >
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <Logo size={34} subtitle="Beyond Social" />
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-white/40 font-mono tracking-wider">Slide ←</span>
                  <button
                    onClick={() => setShowMobileDrawer(false)}
                    className="p-1.5 text-white/70 hover:text-white rounded-full bg-[#EFE7DC]/5 hover:bg-[#EFE7DC]/10 transition-colors cursor-pointer"
                    title="Close navigation"
                  >
                    <IoClose size={20} />
                  </button>
                </div>
              </div>

              {/* Navigation Items */}
              <div className="py-4 space-y-1 flex-1">
                <span className="text-[10px] font-black uppercase tracking-widest text-[#CBD5E1]/60 px-3 block mb-2">
                  Navigation
                </span>
                {navLinks.map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    onClick={() => setShowMobileDrawer(false)}
                    className="flex items-center gap-3 px-3 py-2.5 rounded text-sm font-semibold text-[#CBD5E1] hover:text-white hover:bg-[var(--bg-surface)]/[0.05]"
                  >
                    <span className="text-lg">{item.iconActive}</span>
                    <span>{item.label}</span>
                  </Link>
                ))}

                <span className="text-[10px] font-black uppercase tracking-widest text-[#CBD5E1]/60 px-3 block pt-4 mb-2">
                  Studio &amp; Tools
                </span>
                {studioFeatures.map((feat) => (
                  <Link
                    key={feat.label}
                    to={feat.to}
                    onClick={() => setShowMobileDrawer(false)}
                    className="flex items-center gap-3 px-3 py-2 rounded text-xs font-semibold text-[#CBD5E1] hover:text-white hover:bg-[var(--bg-surface)]/[0.05]"
                  >
                    <span className="text-base">{feat.icon}</span>
                    <span>{feat.label}</span>
                  </Link>
                ))}
              </div>

              {/* Install App Button in Drawer */}
              <div className="pt-2 pb-3">
                <button
                  type="button"
                  onClick={() => {
                    playSound('install');
                    setShowMobileDrawer(false);
                    if (isReady) installApp();
                    else window.dispatchEvent(new CustomEvent('openInstallApp'));
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded py-2.5 text-xs font-bold text-[#EFE7DC] transition-colors cursor-pointer"
                  style={{
                    backgroundColor: currentTheme.color,
                  }}
                >
                  <IoDownloadOutline size={16} /> Install App to Device
                </button>
              </div>

              {/* Mobile Drawer Theme Selector & Sign Out */}
              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <ThemeSelector />
                {user && (
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="flex w-full items-center justify-center gap-2 rounded border border-rose-500/30 bg-rose-500/10 py-2 text-xs font-bold text-[#B91C1C] hover:bg-rose-500/20 hover:text-rose-200 transition cursor-pointer"
                  >
                    <IoLogOutOutline size={15} /> Sign Out
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* =========================================================================
          MOBILE FLOATING BOTTOM DOCK (Image 3, Screens 1-4)
          ========================================================================= */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none md:hidden">
        <div className="mx-3 mb-[max(0.75rem,env(safe-area-inset-bottom))] relative overflow-hidden rounded-2xl border border-[#F2EBE2]/14 bg-[#141013]/92 backdrop-blur-xl px-3 py-2 shadow-[0_20px_48px_-14px_rgba(0,0,0,0.85)] pointer-events-auto">
          <div className="flex items-center justify-between">
            {/* 1. Home */}
            <Link
              to="/"
              onClick={() => triggerHaptic(12)}
              className={`flex flex-col items-center justify-center p-1.5 transition-colors ${
                isActive('/') ? 'text-[#F2EBE2]' : 'text-[#A69D93]'
              }`}
            >
              <div
                className="text-xl"
                style={isActive('/') ? { color: currentTheme.accent } : {}}
              >
                {isActive('/') ? <IoHome /> : <IoHomeOutline />}
              </div>
              <span className="text-[11px] font-medium tracking-tight mt-0.5">Home</span>
            </Link>

            {/* 2. Explore */}
            <Link
              to="/explore"
              onClick={() => triggerHaptic(12)}
              className={`flex flex-col items-center justify-center p-1.5 transition-colors ${
                isActive('/explore') ? 'text-[#F2EBE2]' : 'text-[#A69D93]'
              }`}
            >
              <div
                className="text-xl"
                style={isActive('/explore') ? { color: currentTheme.accent } : {}}
              >
                {isActive('/explore') ? <IoCompass /> : <IoCompassOutline />}
              </div>
              <span className="text-[11px] font-medium tracking-tight mt-0.5">Explore</span>
            </Link>

            {/* 3. Center Create Button */}
            <div className="relative -top-1.5">
              <button
                type="button"
                aria-label="Create Post"
                onClick={openCreate}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#F2EBE2]/20 text-[#140F12] shadow-[0_8px_24px_-6px_rgba(201,149,122,0.55)] transition-transform active:scale-95 cursor-pointer"
                style={{ backgroundColor: currentTheme.accent }}
              >
                <IoAdd size={24} />
              </button>
            </div>

            {/* 4. Reels */}
            <Link
              to="/reels"
              onClick={() => triggerHaptic(12)}
              className={`flex flex-col items-center justify-center p-1.5 transition-colors ${
                isActive('/reels') ? 'text-[#F2EBE2]' : 'text-[#A69D93]'
              }`}
            >
              <div
                className="text-xl"
                style={isActive('/reels') ? { color: currentTheme.accent } : {}}
              >
                {isActive('/reels') ? <IoVideocam /> : <IoVideocamOutline />}
              </div>
              <span className="text-[11px] font-medium tracking-tight mt-0.5">Reels</span>
            </Link>

            {/* 5. Profile */}
            <Link
              to={user ? `/profile/${user._id}` : '/login'}
              onClick={() => triggerHaptic(12)}
              className={`flex flex-col items-center justify-center p-1.5 transition-colors ${
                isActive('/profile') ? 'text-[#F2EBE2]' : 'text-[#A69D93]'
              }`}
            >
              <div
                className="text-xl"
                style={isActive('/profile') ? { color: currentTheme.accent } : {}}
              >
                {isActive('/profile') ? <IoPerson /> : <IoPersonOutline />}
              </div>
              <span className="text-[11px] font-medium tracking-tight mt-0.5">Profile</span>
            </Link>
          </div>
        </div>
      </nav>
    </>
  );
}
