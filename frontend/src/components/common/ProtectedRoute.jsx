import React from 'react';
import { useSelector } from 'react-redux';
import { Navigate, useLocation } from 'react-router-dom';

const ProtectedRoute = ({ children }) => {
  const { user, loading, checkingAuth, isLoading } = useSelector((s) => s.auth);
  const location = useLocation();

  const isHydrating = Boolean(loading || checkingAuth || isLoading);
  if (isHydrating) {
    return (
      <div className="min-h-screen bg-[#0D0A0C] flex items-center justify-center">
        <div className="h-12 w-12 rounded-full bg-[#EFE7DC]/5 border border-white/10 animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
};

export default ProtectedRoute;
