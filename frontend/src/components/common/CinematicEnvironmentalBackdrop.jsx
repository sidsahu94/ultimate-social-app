// frontend/src/components/common/CinematicEnvironmentalBackdrop.jsx
import React, { memo } from 'react';
import { useTheme } from '../../contexts/ThemeProvider';

function CinematicEnvironmentalBackdrop() {
  const { currentTheme, isLightMode } = useTheme();

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{ backgroundColor: isLightMode ? '#F3F2EE' : (currentTheme.bgVoid || '#0B0D11') }}
    />
  );
}

export default memo(CinematicEnvironmentalBackdrop);
