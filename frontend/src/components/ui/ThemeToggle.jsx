// frontend/src/components/ui/ThemeToggle.jsx
import React from 'react';
import { motion } from 'framer-motion';
import { useTheme } from '../../contexts/ThemeProvider';

export default function ThemeToggle({ className = '' }) {
  const { currentTheme, selectTheme, themes } = useTheme();

  const handleNextTheme = () => {
    const currentIndex = themes.findIndex((t) => t.id === currentTheme.id);
    const nextIndex = (currentIndex + 1) % themes.length;
    selectTheme(themes[nextIndex].id);
  };

  return (
    <button
      type="button"
      onClick={handleNextTheme}
      title={`Active Theme: ${currentTheme.name} (Click to cycle themes)`}
      className={`group relative flex h-9 items-center gap-2.5 rounded-full px-3.5 py-1 select-none border transition-all duration-300  cursor-pointer ${className}`}
      style={{
        backgroundColor: currentTheme.bgSurface || '#1A1518',
        borderColor: currentTheme.border || 'rgba(201, 206, 214, 0.2)',
      }}
    >
      <div className="relative flex h-4 w-4 items-center justify-center">
        <div
          className="relative h-3.5 w-3.5 rounded-full flex items-center justify-center"
          style={{
            backgroundColor: currentTheme.accent,
          }}
        >
          <div className="h-1.5 w-1.5 rounded-full bg-[#EFE7DC] opacity-95" />
        </div>
      </div>

      <span className="font-display text-[9.5px] font-bold tracking-[0.2em] uppercase text-[#EFE7DC]">
        {currentTheme.name}
      </span>
    </button>
  );
}
