// frontend/src/components/layouts/AppDrawer.jsx
import React from 'react';
import { Link } from 'react-router-dom';
import { 
  FaCalendarAlt, FaShoppingBag, FaGamepad, FaChartLine, FaWallet, FaShieldAlt, 
  FaNewspaper, FaChartBar 
} from 'react-icons/fa';

const APPS = [
  { name: 'Events', icon: <FaCalendarAlt />, to: '/events', gradient: 'from-[#052E24] to-[#2E7D73]', shadow: '' },
  { name: 'Market', icon: <FaShoppingBag />, to: '/shop', gradient: 'from-[#D4AF37] via-[#C9957A] to-[#FEF3C7]', shadow: '' },
  { name: 'Games', icon: <FaGamepad />, to: '/games', gradient: 'from-[#C9957A] via-[#1D4ED8] to-[#070F1E]', shadow: '' },
  { name: 'Analytics', icon: <FaChartLine />, to: '/analytics', gradient: 'from-[#C9957A] to-[#2E7D73]', shadow: '' },
  { name: 'Wallet', icon: <FaWallet />, to: '/wallet', gradient: 'from-[#D4AF37] to-[#F4D49A]', shadow: '' },
  { name: 'News', icon: <FaNewspaper />, to: '/apps/news', gradient: 'from-[#052E24] to-[#D4AF37]', shadow: '' },
  { name: 'Markets', icon: <FaChartBar />, to: '/apps/markets', gradient: 'from-[#1D4ED8] to-[#C9957A]', shadow: '' },
  { name: 'Safety', icon: <FaShieldAlt />, to: '/report', gradient: 'from-[#070F1E] to-[#2E7D73]', shadow: '' },
];

export default function AppDrawer({ onItemClick }) {
  return (
    <div className="p-4 border-t border-[rgba(0,242,254,0.14)] mt-2">
      <h4 className="text-[10px] font-bold text-[#CBD5E1]/80 uppercase tracking-widest mb-4">Aetheria Ecosystem</h4>
      
      <div className="grid grid-cols-4 gap-4">
        {APPS.map((app) => (
          <Link 
            key={app.name} 
            to={app.to} 
            onClick={onItemClick}
            className="flex flex-col items-center gap-2 group"
          >
            <div className={`
              relative w-12 h-12 rounded flex items-center justify-center text-white text-lg
              bg-[#1E181B] ${app.gradient} ${app.shadow}
              transform transition-all duration-300 group- 
              border border-[rgba(0,242,254,0.22)]
            `}>
              <div className="absolute inset-0 rounded bg-[#1E181B] from-white/30 to-transparent opacity-60 pointer-events-none" />
              <div className="relative z-10">
                {app.icon}
              </div>
            </div>

            <span className="text-[10px] font-semibold text-[#CBD5E1]/70 group-hover:text-[#C9957A] transition-colors">
              {app.name}
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
