// frontend/src/components/common/HeaderTopBar.jsx
import React, { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  IoSearch,
  IoCreateOutline,
  IoAdd,
  IoVideocamOutline,
  IoHeadsetOutline,
  IoNotificationsOutline,
} from 'react-icons/io5';
import UserAvatar from '../ui/UserAvatar';
import { useTheme } from '../../contexts/ThemeProvider';
import { fetchUnreadCount, clearUnread } from '../../redux/slices/notificationSlice';

export default function HeaderTopBar({ onOpenCreate, onOpenAiStudio }) {
  const { user } = useSelector((s) => s.auth);
  const unreadCount = useSelector((s) => s.notifications?.unreadCount || 0);
  const { currentTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  useEffect(() => {
    if (location.pathname.startsWith('/notifications')) {
      dispatch(clearUnread());
    }
  }, [location.pathname, dispatch]);

  useEffect(() => {
    if (!user?._id) return;
    dispatch(fetchUnreadCount());
  }, [user?._id, dispatch]);

  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');

  const handleOpenSearch = () => {
    window.dispatchEvent(new CustomEvent('openCommandPalette'));
  };

  const handleCreate = () => {
    if (onOpenCreate) {
      onOpenCreate();
    } else {
      window.dispatchEvent(new CustomEvent('openCreatePost'));
    }
  };

  const handleAiToggle = () => {
    if (onOpenAiStudio) {
      onOpenAiStudio();
    } else {
      navigate('/chat/demo_chat_ai');
    }
  };

  return (
    <header className="sticky top-0 z-30 mb-6 hidden md:flex items-center justify-between gap-4 py-3 px-1 bg-[#0C090B]/80 backdrop-blur-md border-b border-[#F2EBE2]/[0.06]">
      <button
        type="button"
        onClick={handleOpenSearch}
        aria-label="Open command search"
        className="relative flex-1 max-w-xl flex items-center justify-between rounded-xl border border-[#F2EBE2]/10 bg-[#181316]/90 px-3.5 py-2 text-xs text-[#A69D93] transition-colors hover:border-[#C9957A]/40 hover:text-[#F2EBE2] cursor-pointer text-left"
      >
        <span className="flex items-center gap-2.5">
          <IoSearch size={15} className="text-[#C9957A]/80" />
          <span className="font-medium">Search people, posts, or communities</span>
        </span>

        <kbd className="rounded-md border border-[#F2EBE2]/10 bg-[#211A1E] px-2 py-0.5 font-mono text-[11px] text-[#CEC7BE]">
          {isMac ? 'Cmd + K' : 'Ctrl + K'}
        </kbd>
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('toggleAudioLounge'))}
          aria-label="Open Audio Lounge"
          className="flex h-9 w-9 items-center justify-center rounded border border-white/10 bg-[#1A1518] text-[#C9CED6] transition-colors hover:border-[#C9957A]/40 hover:text-[#EFE7DC] cursor-pointer"
          title="Audio Lounge"
        >
          <IoHeadsetOutline size={18} />
        </button>

        <button
          type="button"
          onClick={handleAiToggle}
          aria-label="Open Writing Assistant"
          className="flex h-9 w-9 items-center justify-center rounded border border-white/10 bg-[#1A1518] text-[#C9CED6] transition-colors hover:border-[#C9957A]/40 hover:text-[#EFE7DC] cursor-pointer"
          title="Writing Assistant"
        >
          <IoCreateOutline size={18} />
        </button>

        <button
          type="button"
          onClick={handleCreate}
          aria-label="Create Post or Reel"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#1A1518] text-[#ECEDF0] transition-colors hover:border-white/25 cursor-pointer"
          title="Create Post"
        >
          <IoAdd size={19} />
        </button>

        <Link
          to="/reels"
          aria-label="Watch Reels"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#1A1518] text-[#A1A7B3] transition-colors hover:border-white/25 hover:text-[#ECEDF0]"
          title="Reels"
        >
          <IoVideocamOutline size={18} />
        </Link>

        <Link
          to="/notifications"
          aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#1A1518] text-[#A1A7B3] transition-colors hover:border-white/25 hover:text-[#ECEDF0]"
          title="Notifications"
        >
          <IoNotificationsOutline size={18} />
          {unreadCount > 0 && (
            <span className="tabular-nums absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-[#8B1E2B] text-[10px] font-semibold text-[#F2EBE2]">
              {unreadCount > 9 ? '9+' : unreadCount}
            </span>
          )}
        </Link>

        {user && (
          <Link
            to={`/profile/${user._id}`}
            aria-label="My Profile"
            className="flex items-center rounded-full p-[1px] border"
            style={{ borderColor: currentTheme.accent }}
          >
            <UserAvatar
              src={user.avatar}
              name={user.name}
              userId={user._id}
              className="h-8 w-8"
              showStatus={false}
            />
          </Link>
        )}
      </div>
    </header>
  );
}
