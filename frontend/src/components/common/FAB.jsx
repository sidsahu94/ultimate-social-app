// frontend/src/components/common/FAB.jsx
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { FaArrowUp } from 'react-icons/fa';

const FAB = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const container = document.getElementById('main-scroll-container');
    if (!container) return undefined;
    const onScroll = () => setVisible(container.scrollTop > 500);
    container.addEventListener('scroll', onScroll, { passive: true });
    return () => container.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <motion.button
      type="button"
      aria-label="Scroll to top"
      className="fixed bottom-24 left-4 z-40 group md:hidden"
      onClick={() => document.getElementById('main-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' })}
      
      whileTap={{ scale: 0.92 }}
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
    >
      <div className="relative w-11 h-11 rounded-full bg-[#141013]/90 border border-white/20 flex items-center justify-center">
        <FaArrowUp className="relative z-10 text-[#1E3F66] text-sm" />
      </div>
    </motion.button>
  );
};

export default FAB;
