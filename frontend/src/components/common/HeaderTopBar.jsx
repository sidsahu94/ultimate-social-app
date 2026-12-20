// frontend/src/components/common/HeaderTopBar.jsx
import React, { useState, useEffect } from 'react';
import { useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import API from '../../services/api';
import { useSocket } from '../../contexts/SocketContext';
import {
  IoSearch,
  IoCreateOutline,
  IoAdd,
  IoVideocamOutline,
  IoNotificationsOutline,
} from 'react-icons/io5';
import UserAvatar from '../ui/UserAvatar';
import { useTheme } from '../../contexts/ThemeProvider';

export default function HeaderTopBar({ onOpenCreate, onOpenAiStudio }) {
  const { user } = useSelector((s) => s.auth);
  const { currentTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const { socket } = useSocket();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (location.pathname.startsWith('/notifications')) {
      setUnreadCount(0);
    }
  }, [location.pathname]);

  useEffect(() => {
    if (!user?._id) return;
    API.get('/notifications/unread-count')
      .then((res) => {
        const count = res.data?.count ?? res.data?.unreadCount ?? res.data?.data?.unreadCount ?? 0;
        setUnreadCount(Number(count) || 0);
      })
      .catch(() => {});
  }, [user?._id]);

  useEffect(() => {
    const onRead = () => setUnreadCount(0);
    const onDec = () => setUnreadCount((c) => Math.max(0, c - 1));
    window.addEventListener('notificationsRead', onRead);
    window.addEventListener('notificationDecremented', onDec);
    return () => {
      window.removeEventListener('notificationsRead', onRead);
      window.removeEventListener('notificationDecremented', onDec);
    };
  }, []);

  useEffect(() => {
    if (!socket) return undefined;
    const onNotif = () => {
      if (!location.pathname.startsWith('/notifications')) {
        setUnreadCount((c) => c + 1);
      }
    };
    socket.on('notification', onNotif);
    return () => socket.off('notification', onNotif);
  }, [socket, location.pathname]);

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
    <header className="sticky top-0 z-30 mb-6 hidden md:flex items-center justify-between gap-4 py-3 px-1 bg-[#0B0D11]">
      <button
        type="button"
        onClick={handleOpenSearch}
        aria-label="Open command search"
        className="relative flex-1 max-w-xl flex items-center justify-between rounded-lg border border-white/10 bg-[#12151C] px-3.5 py-2 text-xs text-[#A1A7B3] transition-colors hover:border-white/20 hover:text-[#ECEDF0] cursor-pointer text-left"
      >
        <span className="flex items-center gap-2.5">
          <IoSearch size={16} className="text-[#6E7482]" />
          <span className="font-medium">Search people, posts, or communities</span>
        </span>

        <kbd className="rounded border border-white/10 bg-[#181C26] px-2 py-0.5 font-mono text-[10px] text-[#A1A7B3]">
          {isMac ? 'Cmd + K' : 'Ctrl + K'}
        </kbd>
      </button>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleAiToggle}
          aria-label="Open Writing Assistant"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#12151C] text-[#A1A7B3] transition-colors hover:border-white/25 hover:text-[#ECEDF0] cursor-pointer"
          title="Writing Assistant"
        >
          <IoCreateOutline size={18} />
        </button>

        <button
          type="button"
          onClick={handleCreate}
          aria-label="Create Post or Reel"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#12151C] text-[#ECEDF0] transition-colors hover:border-white/25 cursor-pointer"
          title="Create Post"
        >
          <IoAdd size={19} />
        </button>

        <Link
          to="/reels"
          aria-label="Watch Reels"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#12151C] text-[#A1A7B3] transition-colors hover:border-white/25 hover:text-[#ECEDF0]"
          title="Reels"
        >
          <IoVideocamOutline size={18} />
        </Link>

        <Link
          to="/notifications"
          aria-label="Notifications"
          className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-[#12151C] text-[#A1A7B3] transition-colors hover:border-white/25 hover:text-[#ECEDF0]"
          title="Notifications"
        >
          <IoNotificationsOutline size={18} />
          {unreadCount > 0 && (
            <span className="tabular-nums absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-[#B91C1C] text-[9px] font-semibold text-[#F8FAFC]">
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
