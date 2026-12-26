// frontend/src/components/ui/NeonIcon.jsx
import React from 'react';

const TONE_MAP = {
  copper: 'text-[#C9957A] border-[#C9957A]/40 bg-[#1A1518]',
  garnet: 'text-[#EFE7DC] border-[#8B1E2B]/50 bg-[#8B1E2B]/20',
  sapphire: 'text-[#C9CED6] border-[#1E3F66]/50 bg-[#1E3F66]/20',
  teal: 'text-[#C9CED6] border-[#134E4A]/50 bg-[#134E4A]/20',
  cyan: 'text-[#C9957A] border-[#C9957A]/40 bg-[#1A1518]',
};

const NeonIcon = ({ icon, color = 'copper', size = 'text-2xl', isActive = false, className = '' }) => {
  const activeClasses = TONE_MAP[color] || TONE_MAP.copper;

  return (
    <div
      className={`inline-flex items-center justify-center rounded border p-2 transition-colors duration-150 ${size} ${
        isActive ? activeClasses : 'border-transparent text-[#9E968E] hover:text-[#EFE7DC]'
      } ${className}`}
    >
      {icon}
    </div>
  );
};

export default NeonIcon;
