// frontend/src/components/home/CreateWithAiCard.jsx
import React from 'react';
import { IoCreateOutline, IoArrowForward } from 'react-icons/io5';
import { useTheme } from '../../contexts/ThemeProvider';

export default function CreateWithAiCard({ onClick }) {
  const { currentTheme } = useTheme();

  const handleLaunch = () => {
    if (onClick) {
      onClick();
    } else {
      window.dispatchEvent(new CustomEvent('openCreatePost', { detail: { openAiStudio: true } }));
    }
  };

  return (
    <button
      type="button"
      onClick={handleLaunch}
      className="w-full text-left rounded-xl border border-white/[0.08] bg-[#12151C] p-4 transition-colors duration-150 hover:border-white/20 cursor-pointer"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#A1A7B3]">
            <IoCreateOutline size={14} style={{ color: currentTheme.accent }} />
            <span>Draft Composer</span>
          </div>

          <p className="mt-1.5 text-sm font-medium leading-snug text-[#ECEDF0]">
            Draft a structured post, poll, or reel with guided prompts
          </p>
        </div>

        <span
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#F8FAFC]"
          style={{ backgroundColor: currentTheme.color }}
        >
          <IoArrowForward size={15} />
        </span>
      </div>
    </button>
  );
}
