// frontend/src/components/common/CinematicEnvironmentalBackdrop.jsx
import React, { memo } from 'react';
import { useTheme } from '../../contexts/ThemeProvider';

function CinematicEnvironmentalBackdrop() {
  const { currentTheme, isLightMode } = useTheme();

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{ backgroundColor: isLightMode ? '#EFE8DD' : (currentTheme.bgVoid || '#0D0A0C') }}
    />
  );
}

export default memo(CinematicEnvironmentalBackdrop);
