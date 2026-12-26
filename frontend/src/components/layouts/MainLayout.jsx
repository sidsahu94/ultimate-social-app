// frontend/src/components/layouts/MainLayout.jsx
import React from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import RightSidebar from './RightSidebar';
import AudioSpace from '../chat/AudioSpace';
import HeaderTopBar from '../common/HeaderTopBar';

export default function MainLayout() {
  const location = useLocation();
  const user = useSelector((s) => s.auth?.user);
  if (!user && location.pathname === '/') {
    return <Outlet />;
  }
  const hideRightSidebar =
    location.pathname.startsWith('/chat') ||
    location.pathname.startsWith('/reels') ||
    location.pathname.startsWith('/admin');
  const hideTopSearchBar =
    location.pathname.startsWith('/explore') ||
    location.pathname.startsWith('/search');

  return (
    <>
      {/* Global audio space overlay */}
      <AudioSpace />

      {/* Main content grid */}
      <div
        className={`relative mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-6 px-4 md:px-8 ${
          hideRightSidebar ? '' : 'xl:grid-cols-[minmax(0,1fr)_340px]'
        }`}
      >
        {/* Middle content track */}
        <div className="min-w-0 py-3 md:py-5">
          <div
            className={`mx-auto w-full min-h-[calc(100vh-140px)] ${
              hideRightSidebar ? 'max-w-[1120px]' : 'max-w-[780px]'
            }`}
          >
            {/* Desktop Top Search Bar & Quick Actions (Matching Images 1 & 2) */}
            {!hideTopSearchBar && <HeaderTopBar />}
            
            <Outlet />
          </div>
        </div>

        {/* Right track (hidden on wide workspaces like Chat, Reels, Admin) */}
        {!hideRightSidebar && (
          <aside className="hidden xl:block py-3 md:py-5">
            <div className="sticky top-4">
              <RightSidebar />
            </div>
          </aside>
        )}
      </div>
    </>
  );
}
