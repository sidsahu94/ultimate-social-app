// frontend/src/components/PageTransition.jsx
import React from 'react';

export const PageTransition = ({ children }) => {
  return (
    <div className="w-full min-h-[calc(100vh-160px)]">
      {children}
    </div>
  );
};

export default PageTransition;
