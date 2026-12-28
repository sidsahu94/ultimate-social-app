// frontend/src/components/PageTransition.jsx
import React from 'react';
import { motion } from 'framer-motion';

const EDITORIAL_EASE = [0.22, 1, 0.36, 1];

export const PageTransition = ({ children }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
      className="w-full min-h-[calc(100vh-160px)]"
    >
      {children}
    </motion.div>
  );
};

export default PageTransition;
