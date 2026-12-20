// frontend/src/components/ui/ThemeSelector.jsx
import React from 'react';
import { IoSunnyOutline, IoMoonOutline, IoColorPaletteOutline } from 'react-icons/io5';
import { useTheme } from '../../contexts/ThemeProvider';

export default function ThemeSelector({ className = '' }) {
  const { currentTheme, activeThemeId, selectTheme, isDark, toggleDarkMode, themes } = useTheme();

  return (
    <div
      className={`rounded-xl border border-white/[0.08] bg-[#12151C] p-3 transition-colors duration-150 ${className}`}
    >
      <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2">
          <div
            className="flex h-6 w-6 items-center justify-center rounded-md text-[#ECEDF0]"
            style={{ backgroundColor: currentTheme.color }}
          >
            <IoColorPaletteOutline size={14} />
          </div>
          <div>
            <span className="text-xs font-semibold text-[#ECEDF0] block leading-tight">
              Themes
            </span>
            <span className="text-[10px] text-[#6E7482] block leading-tight">
              {currentTheme.name}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleDarkMode}
          aria-label={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#181C26] px-2 py-1 text-xs text-[#A1A7B3] transition-colors hover:text-[#ECEDF0] cursor-pointer"
          title={isDark ? 'Switch to Light mode' : 'Switch to Dark mode'}
        >
          <IoSunnyOutline className={`text-xs ${!isDark ? 'text-[#B8914B]' : 'opacity-40'}`} />
          <IoMoonOutline className={`text-xs ${isDark ? 'text-[#3B82F6]' : 'opacity-40'}`} />
        </button>
      </div>

      <div className="flex items-center justify-between gap-1.5">
        {themes.map((theme) => {
          const isActive = theme.id === activeThemeId;
          return (
            <button
              key={theme.id}
              type="button"
              onClick={() => selectTheme(theme.id)}
              aria-label={`Select ${theme.name} theme`}
              className={`relative flex h-6 w-6 items-center justify-center rounded-full cursor-pointer transition-colors ${
                isActive ? 'ring-2 ring-[#ECEDF0] ring-offset-2 ring-offset-[#12151C]' : ''
              }`}
              title={`${theme.name} Theme`}
            >
              <span
                className="h-5 w-5 rounded-full border border-white/20"
                style={{ backgroundColor: theme.color }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
