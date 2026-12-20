// frontend/src/contexts/ThemeProvider.jsx
import React, { createContext, useEffect, useState, useContext } from 'react';

export const THEMES = [
  {
    id: 'deepTeal',
    name: 'Obsidian Pine',
    color: '#0F766E',
    glow: 'transparent',
    border: 'rgba(255, 255, 255, 0.09)',
    bgVoid: '#0B0D11',
    bgSurface: '#12151C',
    accent: '#14B8A6',
    activeGradient: 'from-[#0F766E] to-[#0F766E]',
    envMode: 'deepTealBonsai',
    waveformColors: ['#0F766E', '#14B8A6', '#6E7482'],
  },
  {
    id: 'sapphireElite',
    name: 'Cobalt Slate',
    color: '#2563EB',
    glow: 'transparent',
    border: 'rgba(255, 255, 255, 0.09)',
    bgVoid: '#0B0D11',
    bgSurface: '#12151C',
    accent: '#3B82F6',
    activeGradient: 'from-[#2563EB] to-[#2563EB]',
    envMode: 'sapphireAbyss',
    waveformColors: ['#2563EB', '#3B82F6', '#6E7482'],
  },
  {
    id: 'sandBeige',
    name: 'Warm Brass',
    color: '#B8914B',
    glow: 'transparent',
    border: 'rgba(255, 255, 255, 0.09)',
    bgVoid: '#0C0B09',
    bgSurface: '#151310',
    accent: '#C29B61',
    activeGradient: 'from-[#B8914B] to-[#B8914B]',
    envMode: 'sandDune',
    waveformColors: ['#B8914B', '#C29B61', '#6E7482'],
  },
  {
    id: 'darkRed',
    name: 'Oxblood Noir',
    color: '#991B1B',
    glow: 'transparent',
    border: 'rgba(255, 255, 255, 0.09)',
    bgVoid: '#0D0A0B',
    bgSurface: '#161113',
    accent: '#B91C1C',
    activeGradient: 'from-[#991B1B] to-[#991B1B]',
    envMode: 'crimsonMaple',
    waveformColors: ['#991B1B', '#B91C1C', '#6E7482'],
  },
  {
    id: 'silverGlass',
    name: 'Graphite Steel',
    color: '#64748B',
    glow: 'transparent',
    border: 'rgba(255, 255, 255, 0.09)',
    bgVoid: '#0B0D11',
    bgSurface: '#12151C',
    accent: '#94A3B8',
    activeGradient: 'from-[#64748B] to-[#64748B]',
    envMode: 'silverCrystal',
    waveformColors: ['#64748B', '#94A3B8', '#CBD5E1'],
  },
  {
    id: 'roseGold',
    name: 'Bronze Copper',
    color: '#B45309',
    glow: 'transparent',
    border: 'rgba(255, 255, 255, 0.09)',
    bgVoid: '#0C0B0A',
    bgSurface: '#151210',
    accent: '#D97706',
    activeGradient: 'from-[#B45309] to-[#B45309]',
    envMode: 'roseSunset',
    waveformColors: ['#B45309', '#D97706', '#6E7482'],
  },
];

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const [themeId, setThemeId] = useState(() => {
    return localStorage.getItem('socialverse_theme_id') || 'sapphireElite';
  });

  const [isLightMode, setIsLightMode] = useState(() => {
    return localStorage.getItem('socialverse_theme_mode') === 'light';
  });

  const currentTheme = THEMES.find((t) => t.id === themeId) || THEMES[0];

  useEffect(() => {
    localStorage.setItem('socialverse_theme_id', themeId);
    localStorage.setItem('socialverse_theme_mode', isLightMode ? 'light' : 'dark');

    const root = document.documentElement;
    root.style.setProperty('--theme-color', currentTheme.color);
    root.style.setProperty('--theme-glow', 'transparent');
    root.style.setProperty('--theme-border', currentTheme.border);
    root.style.setProperty('--theme-bg-void', isLightMode ? '#F3F2EE' : currentTheme.bgVoid);
    root.style.setProperty('--theme-bg-surface', isLightMode ? '#E4E2DA' : currentTheme.bgSurface);
    root.style.setProperty('--theme-accent', currentTheme.accent);

    if (isLightMode) {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }

    let metaTheme = document.querySelector('meta[name="theme-color"]');
    if (!metaTheme) {
      metaTheme = document.createElement('meta');
      metaTheme.name = 'theme-color';
      document.head.appendChild(metaTheme);
    }
    metaTheme.content = isLightMode ? '#F3F2EE' : (currentTheme.bgVoid || '#0B0D11');
  }, [themeId, isLightMode, currentTheme]);

  const selectTheme = (newThemeId) => {
    if (THEMES.some((t) => t.id === newThemeId)) {
      setThemeId(newThemeId);
    }
  };

  const toggleDayNight = () => {
    setIsLightMode((prev) => !prev);
  };

  return (
    <ThemeContext.Provider
      value={{
        themes: THEMES,
        currentTheme,
        currentThemeId: themeId,
        activeThemeId: themeId,
        selectTheme,
        isLightMode,
        isDark: !isLightMode,
        toggleDayNight,
        toggleDarkMode: toggleDayNight,
        toggle: toggleDayNight,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
