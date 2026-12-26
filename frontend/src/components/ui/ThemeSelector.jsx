// frontend/src/components/ui/ThemeSelector.jsx
import React from 'react';
import { IoSunnyOutline, IoMoonOutline, IoColorPaletteOutline } from 'react-icons/io5';
import { useTheme } from '../../contexts/ThemeProvider';

export default function ThemeSelector({ className = '' }) {
  const { currentTheme, activeThemeId, selectTheme, isDark, toggleDarkMode, themes } = useTheme();

  return (
    <div
      className={`rounded border border-[#C9CED6]/12 bg-[#1A1518] p-3 transition-colors duration-150 ${className}`}
    >
      <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[#C9CED6]/12">
        <div className="flex items-center gap-2">
          <div
            className="flex h-6 w-6 items-center justify-center rounded text-[#EFE7DC]"
            style={{ backgroundColor: currentTheme.color }}
          >
            <IoColorPaletteOutline size={14} />
          </div>
          <div>
            <span className="text-xs font-semibold text-[#EFE7DC] block leading-tight">
              Palette
            </span>
            <span className="text-[11px] text-[#9E968E] block leading-tight">
              {currentTheme.name}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleDarkMode}
          aria-label={isDark ? 'Switch to Light Sand mode' : 'Switch to Dark Lounge mode'}
          className="flex items-center gap-1.5 rounded border border-[#C9CED6]/15 bg-[#231C20] px-2 py-1 text-xs text-[#C9CED6] transition-colors hover:text-[#EFE7DC] cursor-pointer"
          title={isDark ? 'Switch to Light Sand mode' : 'Switch to Dark Lounge mode'}
        >
          <IoSunnyOutline className={`text-xs ${!isDark ? 'text-[#C9957A]' : 'opacity-40'}`} />
          <IoMoonOutline className={`text-xs ${isDark ? 'text-[#C9957A]' : 'opacity-40'}`} />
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
                isActive ? 'ring-2 ring-[#C9957A] ring-offset-2 ring-offset-[#1A1518]' : ''
              }`}
              title={`${theme.name} Theme`}
            >
              <span
                className="h-5 w-5 rounded-full border border-[#EFE7DC]/25"
                style={{ backgroundColor: theme.color }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
