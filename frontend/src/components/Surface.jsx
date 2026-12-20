import React from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { twMerge } from 'tailwind-merge';

export const Surface = ({ children, className, ...props }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className={twMerge(
        clsx(
          // Base luxury glassmorphism styles
          "relative overflow-hidden rounded-2xl border",
          " transition-all duration-300",
          "bg-[#070B14]/80 border-white/10 hover: hover:border-white/20",
          className
        )
      )}
      {...props}
    >
      {children}
    </motion.div>
  );
};
