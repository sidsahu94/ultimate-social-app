// frontend/src/components/posts/CreatePostInline.jsx
import React from 'react';
import { useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { 
  IoImageOutline, 
  IoVideocamOutline, 
  IoFilmOutline, 
  IoRadioOutline, 
  IoBarChartOutline,
  IoHappyOutline,
  IoCreateOutline
} from 'react-icons/io5';
import UserAvatar from '../ui/UserAvatar';
import { useTheme } from '../../contexts/ThemeProvider';

export default function CreatePostInline({ onOpenModal, onSelectTab }) {
  const { user } = useSelector((s) => s.auth);
  const { currentTheme } = useTheme();
  const navigate = useNavigate();

  const handleAction = (tabName) => {
    if (tabName === 'live') {
      navigate('/live/studio');
      return;
    }
    if (onSelectTab) onSelectTab(tabName);
    if (onOpenModal) onOpenModal();
  };

  const displayName = user?.name ? user.name.split(' ')[0] : 'Creator';

  return (
    <div
      className="relative overflow-hidden rounded-xl border border-[rgba(255,255,255,0.14)] bg-[#070B14]/85 p-4 md:p-5 transition-all duration-300 hover:border-[rgba(255,255,255,0.24)] mb-6 group"
      style={{
        boxShadow: `0 16px 40px rgba(0, 0, 0, 0.65), 0 0 25px ${currentTheme.glow}`,
        borderColor: currentTheme.border || 'rgba(255, 255, 255, 0.14)',
      }}
    >
      {/* Top Input Bar */}
      <div className="flex items-center gap-3">
        <UserAvatar
          src={user?.avatar}
          name={user?.name}
          userId={user?._id}
          disableLink
          className="h-10 w-10 shrink-0 border border-white/20"
        />

        <div
          onClick={() => handleAction('post')}
          className="relative flex-1 flex items-center justify-between rounded-full border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs text-[#CBD5E1]/70 transition-all hover:bg-white/[0.08] hover:border-white/20 hover:text-white cursor-pointer shadow-inner"
        >
          <span className="font-medium truncate">What's on your mind, {displayName}?</span>
          <IoImageOutline size={18} className="text-[#3B82F6] shrink-0 ml-2 opacity-80 group-hover:opacity-100" />
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="mt-3.5 flex items-center justify-between gap-1 overflow-x-auto no-scrollbar pt-2 border-t border-white/10">
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Photo */}
          <button
            type="button"
            onClick={() => handleAction('photo')}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-all hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <IoImageOutline className="text-sm text-[#10B981]" />
            <span>Photo</span>
          </button>

          {/* Video */}
          <button
            type="button"
            onClick={() => handleAction('video')}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-all hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <IoVideocamOutline className="text-sm text-[#2563EB]" />
            <span>Video</span>
          </button>

          {/* Reel */}
          <button
            type="button"
            onClick={() => handleAction('reel')}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-all hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <IoFilmOutline className="text-sm text-[#B8914B]" />
            <span>Reel</span>
          </button>

          {/* Live (Navigates to Live Studio) */}
          <button
            type="button"
            onClick={() => handleAction('live')}
            className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-all hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full bg-[#EF4444] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#EF4444]" />
            </span>
            <IoRadioOutline className="text-sm text-[#EF4444]" />
            <span>Live</span>
          </button>

          {/* Poll */}
          <button
            type="button"
            onClick={() => handleAction('poll')}
            className="hidden sm:flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-all hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <IoBarChartOutline className="text-sm text-[#F59E0B]" />
            <span>Poll</span>
          </button>

          {/* Feeling */}
          <button
            type="button"
            onClick={() => handleAction('feeling')}
            className="hidden md:flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#CBD5E1] transition-all hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <IoHappyOutline className="text-sm text-[#FBBF24]" />
            <span>Feeling</span>
          </button>
        </div>

        {/* Right Action Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleAction('ai')}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#181C26] px-3 py-1.5 text-xs font-semibold text-[#ECEDF0] hover:border-white/30 transition-colors cursor-pointer"
          >
            <IoCreateOutline className="text-xs text-[#B8914B]" />
            <span>Draft</span>
          </button>

          <button
            type="button"
            onClick={() => handleAction('post')}
            className="rounded-lg px-4 py-1.5 text-xs font-semibold text-[#F8FAFC] transition-colors cursor-pointer"
            style={{ backgroundColor: currentTheme.color }}
          >
            Post
          </button>
        </div>
      </div>
    </div>
  );
}
