// frontend/src/components/common/CinematicEnvironmentalBackdrop.jsx
import React, { memo } from 'react';
import { useTheme } from '../../contexts/ThemeProvider';

function CinematicEnvironmentalBackdrop() {
  const { currentTheme, isLightMode } = useTheme();
  const baseBg = isLightMode ? '#F3ECE1' : (currentTheme.bgVoid || '#0C090B');
  const accent = currentTheme.accent || '#C9957A';
  const primary = currentTheme.color || '#8B1E2B';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{ backgroundColor: baseBg }}
    >
      {/* Directional warm studio wash (static GPU-friendly radial layers) */}
      <div
        className="absolute inset-0"
        style={{
          background: isLightMode
            ? `radial-gradient(62% 52% at 14% 8%, rgba(201,149,122,0.16) 0%, transparent 70%), radial-gradient(48% 42% at 88% 92%, rgba(139,30,43,0.08) 0%, transparent 68%)`
            : `radial-gradient(58% 48% at 12% 4%, ${accent}14 0%, transparent 68%), radial-gradient(50% 44% at 92% 96%, ${primary}1C 0%, transparent 65%), radial-gradient(38% 30% at 62% 18%, rgba(242,235,226,0.025) 0%, transparent 60%)`,
        }}
      />
      {/* Ultra-fine editorial paper grain (SVG turbulence data URI, zero animation cost) */}
      <div
        className="absolute inset-0"
        style={{
          opacity: isLightMode ? 0.04 : 0.032,
          backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E")`,
          backgroundRepeat: 'repeat',
          backgroundSize: '180px 180px',
        }}
      />
    </div>
  );
}

export default memo(CinematicEnvironmentalBackdrop);
