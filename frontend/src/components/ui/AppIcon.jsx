// frontend/src/components/ui/AppIcon.jsx
import React from 'react';

export default function AppIcon({ size = 64, className = '' }) {
  return (
    <div 
      style={{ width: size, height: size }}
      className={`relative rounded border border-[var(--border-subtle)] overflow-hidden shrink-0 ${className}`}
    >
      <img 
        src="/socialverse-logo.jpg" 
        alt="SocialVerse ∞" 
        className="w-full h-full object-cover select-none"
      />
    </div>
  );
}
