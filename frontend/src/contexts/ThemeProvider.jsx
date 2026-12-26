// frontend/src/contexts/ThemeProvider.jsx
import React, { createContext, useEffect, useState, useContext } from 'react';

export const THEMES = [
  {
    id: 'darkRed',
    name: 'Garnet Velvet',
    color: '#8B1E2B',
    glow: 'transparent',
    border: 'rgba(201, 206, 214, 0.12)',
    bgVoid: '#0D0A0C',
    bgSurface: '#1A1518',
    accent: '#C9957A',
    envMode: 'crimsonMaple',
    waveformColors: ['#8B1E2B', '#C9957A', '#C9CED6'],
  },
  {
    id: 'roseGold',
    name: 'Rose Gold',
    color: '#C9957A',
    glow: 'transparent',
    border: 'rgba(201, 149, 122, 0.22)',
    bgVoid: '#0F0B0D',
    bgSurface: '#1B1517',
    accent: '#D6A68D',
    envMode: 'roseSunset',
    waveformColors: ['#C9957A', '#8B1E2B', '#EFE7DC'],
  },
  {
    id: 'sapphireElite',
    name: 'Sapphire Lounge',
    color: '#1E3F66',
    glow: 'transparent',
    border: 'rgba(201, 206, 214, 0.14)',
    bgVoid: '#090C12',
    bgSurface: '#111722',
    accent: '#3B6EA8',
    envMode: 'sapphireAbyss',
    waveformColors: ['#1E3F66', '#3B6EA8', '#C9CED6'],
  },
  {
    id: 'deepTeal',
    name: 'Deep Teal',
    color: '#134E4A',
    glow: 'transparent',
    border: 'rgba(201, 206, 214, 0.12)',
    bgVoid: '#080E0E',
    bgSurface: '#101B1A',
    accent: '#23827A',
    envMode: 'deepTealBonsai',
    waveformColors: ['#134E4A', '#23827A', '#C9CED6'],
  },
  {
    id: 'sandBeige',
    name: 'Sand & Brass',
    color: '#9A7448',
    glow: 'transparent',
    border: 'rgba(239, 231, 220, 0.14)',
    bgVoid: '#110E0B',
    bgSurface: '#1C1712',
    accent: '#C9957A',
    envMode: 'sandDune',
    waveformColors: ['#9A7448', '#C9957A', '#EFE7DC'],
  },
  {
    id: 'silverGlass',
    name: 'Brushed Silver',
    color: '#64748B',
    glow: 'transparent',
    border: 'rgba(201, 206, 214, 0.16)',
    bgVoid: '#0C0D10',
    bgSurface: '#16181D',
    accent: '#C9CED6',
    envMode: 'silverCrystal',
    waveformColors: ['#64748B', '#C9CED6', '#EFE7DC'],
  },
];

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const [themeId, setThemeId] = useState(() => {
    return localStorage.getItem('socialverse_theme_id') || 'darkRed';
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
    root.style.setProperty('--theme-bg-void', isLightMode ? '#EFE8DD' : currentTheme.bgVoid);
    root.style.setProperty('--theme-bg-surface', isLightMode ? '#F5F0E7' : currentTheme.bgSurface);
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
    metaTheme.content = isLightMode ? '#F3F2EE' : (currentTheme.bgVoid || '#0D0A0C');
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
