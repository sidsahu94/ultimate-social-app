// frontend/src/components/common/CookieConsentBanner.jsx
import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

const CONSENT_KEY = 'socialverse_cookie_consent_v1';
const PUBLIC_ROUTES = [
  '/welcome',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-account',
  '/terms',
  '/privacy',
  '/guidelines',
  '/cookies',
  '/grievance',
];

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const { pathname } = useLocation();
  const isPublicRoute = PUBLIC_ROUTES.some((prefix) => pathname.startsWith(prefix));

  useEffect(() => {
    try {
      const saved = localStorage.getItem(CONSENT_KEY);
      if (!saved) setVisible(true);
    } catch (_) {
      setVisible(false);
    }
  }, []);

  const choose = (choice) => {
    try {
      localStorage.setItem(
        CONSENT_KEY,
        JSON.stringify({ choice, savedAt: new Date().toISOString() })
      );
    } catch (_) {}
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Cookie and privacy consent"
      className={`fixed z-[9000] border border-[var(--border-subtle)] bg-[#181316]/95 backdrop-blur-md px-4 py-3 text-xs text-[#CEC7BE] shadow-[0_20px_50px_-18px_rgba(0,0,0,0.85)] ${
        isPublicRoute
          ? 'bottom-0 inset-x-0 border-x-0 border-b-0 md:border md:rounded-xl md:bottom-20 md:right-6 md:left-auto md:max-w-md'
          : 'bottom-24 left-3 right-3 rounded-xl md:bottom-5 md:left-[292px] md:right-auto md:max-w-sm'
      }`}
    >
      <p className="leading-relaxed">
        We use strictly necessary cookies for authentication security and optional telemetry to improve SocialVerse.{' '}
        <Link to="/cookies" className="text-[#C9957A] underline">Cookie Policy</Link> &bull;{' '}
        <Link to="/privacy" className="text-[#C9957A] underline">Privacy</Link>.
      </p>
      <div className="mt-2.5 flex gap-2 justify-end">
        <button
          type="button"
          onClick={() => choose('essential')}
          className="rounded border border-[var(--border-subtle)] bg-[#141013] px-3 py-1.5 font-semibold text-[#EFE7DC] hover:border-[var(--border-strong)] cursor-pointer"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={() => choose('all')}
          className="rounded bg-[#C9957A] px-3 py-1.5 font-semibold text-[#140F12] hover:bg-[#D6A68D] cursor-pointer"
        >
          Accept All
        </button>
      </div>
    </div>
  );
}
