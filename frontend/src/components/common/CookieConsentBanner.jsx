// frontend/src/components/common/CookieConsentBanner.jsx
import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

const CONSENT_KEY = 'socialverse_cookie_consent_v1';

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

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
      className="fixed bottom-16 md:bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md z-[9000] rounded-2xl border border-white/15 bg-[#070B14]/95 p-4 text-xs text-[#CBD5E1] shadow-2xl backdrop-blur-xl"
    >
      <p className="leading-relaxed">
        We use strictly necessary cookies for authentication security and optional telemetry to improve SocialVerse.{' '}
        <Link to="/cookies" className="text-[#00F2FE] underline">Cookie Policy</Link> &bull;{' '}
        <Link to="/privacy" className="text-[#00F2FE] underline">Privacy</Link>.
      </p>
      <div className="mt-3 flex gap-2 justify-end">
        <button
          type="button"
          onClick={() => choose('essential')}
          className="rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-semibold text-white hover:bg-white/10"
        >
          Essential Only
        </button>
        <button
          type="button"
          onClick={() => choose('all')}
          className="rounded-xl bg-[#00F2FE] px-3 py-1.5 font-bold text-black hover:opacity-90"
        >
          Accept All
        </button>
      </div>
    </div>
  );
}
