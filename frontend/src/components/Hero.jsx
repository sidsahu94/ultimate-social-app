import React from 'react';
import { Link } from 'react-router-dom';

export const Hero = () => {
  return (
    <section className="relative min-h-[70vh] flex items-center justify-center px-6 py-16 bg-[#0D0A0C]">
      <div className="relative z-10 text-left max-w-3xl mx-auto space-y-6">
        <div className="inline-block px-3 py-1 rounded border border-[#C9957A]/40 bg-[#1A1518] text-xs font-mono text-[#C9957A]">
          SocialVerse Editorial Network
        </div>

        <h1 className="font-display text-4xl md:text-6xl font-semibold tracking-tight text-[#EFE7DC] leading-[1.12]">
          Designed for{' '}
          <span className="text-[#C9957A]">Human Connection.</span>
        </h1>

        <p className="text-base md:text-lg text-[#C9CED6] max-w-2xl leading-relaxed">
          An editorial social studio uniting curated feeds, encrypted messaging, live AudioSpaces, and direct creator support.
        </p>

        <div>
          <Link
            to="/explore"
            className="inline-flex items-center px-6 py-3 rounded bg-[#C9957A] hover:bg-[#D6A68D] text-[#140F12] text-sm font-semibold transition-colors"
          >
            Explore the Feed
          </Link>
        </div>
      </div>
    </section>
  );
};
