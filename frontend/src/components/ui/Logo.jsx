// frontend/src/components/ui/Logo.jsx
import React from 'react';
import { useTheme } from '../../contexts/ThemeProvider';

export default function Logo({ size = 40, showText = true, className = '', subtitle = 'Social Network' }) {
  const { currentTheme } = useTheme();

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      <div
        className="relative shrink-0 rounded-lg border border-white/10 bg-[#12151C] overflow-hidden flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        <img
          src="/logo.svg"
          alt="SocialVerse Logo"
          width={size}
          height={size}
          className="w-full h-full object-cover"
          onError={(e) => {
            e.target.style.display = 'none';
          }}
        />
      </div>

      {showText && (
        <div className="flex flex-col leading-none">
          <div className="flex items-center gap-1">
            <span className="font-display font-semibold text-lg tracking-tight text-[#ECEDF0]">
              Social<span style={{ color: currentTheme.accent }}>Verse</span>
            </span>
          </div>

          {subtitle && (
            <span className="mt-1 text-[10px] font-medium tracking-wide text-[#8B92A3]">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
