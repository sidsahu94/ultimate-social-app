// frontend/src/components/common/UpdateNotificationBanner.jsx
import React, { useState, useEffect } from 'react';
import { FaSyncAlt, FaTimes } from 'react-icons/fa';

const APP_CURRENT_VERSION = 'v5.1.0-socialverse';

export default function UpdateNotificationBanner() {
  const [showUpdate, setShowUpdate] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    // 1. Mark current version without intrusive timers
    try {
      localStorage.setItem('socialverse_app_version', APP_CURRENT_VERSION);
    } catch (_) {}

    let reg = null;
    let onUpdateFound = null;
    let cancelled = false;

    // 2. Listen to genuine Service Worker updates in the background without forcing reloads
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then((registration) => {
        if (cancelled) return;
        reg = registration;
        // If there's already a waiting worker and user hasn't dismissed this session
        if (registration.waiting && !sessionStorage.getItem('dismissed_update')) {
          setShowUpdate(true);
        }

        onUpdateFound = () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (
                newWorker.state === 'installed' && 
                navigator.serviceWorker.controller && 
                !sessionStorage.getItem('dismissed_update')
              ) {
                setShowUpdate(true);
              }
            });
          }
        };
        registration.addEventListener('updatefound', onUpdateFound);
      });
    }

    return () => {
      cancelled = true;
      if (reg && onUpdateFound) {
        reg.removeEventListener('updatefound', onUpdateFound);
      }
    };
  }, []);

  const handleApplyUpdate = async () => {
    setIsUpdating(true);
    try {
      try {
        localStorage.setItem('socialverse_app_version', APP_CURRENT_VERSION);
        sessionStorage.setItem('dismissed_update', 'true');
      } catch (_) {}

      // Clear Workbox precaches only so runtime API/media caches stay intact
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        const precacheNames = cacheNames.filter(
          (name) => name.includes('workbox-precache') || name.includes('precache')
        );
        await Promise.all(precacheNames.map((name) => caches.delete(name)));
      }

      // Tell waiting service worker to activate immediately and await controllerchange
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.getRegistration();
        if (registration && registration.waiting) {
          const reloaded = new Promise((resolve) => {
            navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
            setTimeout(resolve, 1500);
          });
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          await reloaded;
        }
      }

      window.location.reload();
    } catch (err) {
      console.warn('Update apply fallback:', err);
      window.location.reload();
    }
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem('socialverse_app_version', APP_CURRENT_VERSION);
      sessionStorage.setItem('dismissed_update', 'true');
    } catch (_) {}
    setShowUpdate(false);
  };

  if (!showUpdate) return null;

  return (
    <aside
      aria-label="App update announcement"
      className="fixed top-4 left-4 right-4 md:left-auto md:right-8 md:top-6 z-[9999] max-w-md pointer-events-auto"
    >
      <div className="rounded-xl border border-white/15 bg-[#12151C] p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB] text-[#F8FAFC]">
              <FaSyncAlt size={14} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#ECEDF0]">
                  SocialVerse Update Ready
                </span>
                <span className="rounded bg-[#0F766E]/20 border border-[#0F766E]/40 px-2 py-0.5 text-[10px] font-semibold text-[#14B8A6]">
                  NEW
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#A1A7B3] leading-snug">
                A newer application build is ready to activate.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            className="text-[#8B92A3] hover:text-[#ECEDF0] p-1 rounded-lg transition cursor-pointer"
            aria-label="Dismiss update notification"
          >
            <FaTimes size={13} />
          </button>
        </div>

        <div className="mt-3.5 flex items-center justify-end gap-2 pt-2.5 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#A1A7B3] hover:text-[#ECEDF0] transition cursor-pointer"
          >
            Later
          </button>
          <button
            type="button"
            disabled={isUpdating}
            onClick={handleApplyUpdate}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#2563EB] text-xs font-semibold text-[#F8FAFC] hover:bg-[#1D4ED8] transition cursor-pointer"
          >
            <FaSyncAlt className={`text-[11px] ${isUpdating ? 'animate-spin' : ''}`} />
            <span>{isUpdating ? 'Updating...' : 'Update & Reload'}</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
