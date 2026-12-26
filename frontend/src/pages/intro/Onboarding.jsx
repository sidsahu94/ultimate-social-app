// frontend/src/pages/intro/Onboarding.jsx
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FaArrowRight,
  FaCompass,
  FaUserCheck,
  FaHeart,
  FaCommentAlt,
  FaShare,
  FaBroadcastTower,
  FaComments,
} from 'react-icons/fa';
import { playSound } from '../../utils/soundEffects';
import Logo from '../../components/ui/Logo';

const PREVIEW_TABS = [
  { id: 'feed', label: 'Feed Stream' },
  { id: 'chat', label: 'Direct Chat' },
  { id: 'spaces', label: 'Audio Spaces' },
];

export default function Onboarding() {
  const [previewTab, setPreviewTab] = useState('feed');
  const navigate = useNavigate();

  const completeOnboarding = (targetPath = '/login') => {
    playSound('cyber');
    localStorage.setItem('hasSeenOnboarding', 'true');
    navigate(targetPath);
  };

  return (
    <div className="min-h-screen w-full flex flex-col justify-between overflow-y-auto bg-[#0D0A0C] px-6 pt-8 pb-28 md:pb-16 font-sans text-[#EFE7DC]">
      <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-b border-[#C9CED6]/15 pb-4">
        <Logo size={34} subtitle="Editorial Network" />

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => completeOnboarding('/login')}
            className="whitespace-nowrap text-xs sm:text-sm font-medium text-[#C9CED6] hover:text-[#EFE7DC] transition-colors cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => completeOnboarding('/explore')}
            className="whitespace-nowrap flex items-center gap-1.5 rounded border border-[#C9CED6]/20 bg-[#1A1518] px-3 py-2 text-xs font-semibold text-[#EFE7DC] hover:border-[#C9957A] transition-colors cursor-pointer"
          >
            <FaCompass size={13} /> Guest
          </button>
        </div>
      </header>

      <main className="mx-auto flex-1 grid w-full max-w-6xl grid-cols-1 lg:grid-cols-12 items-center gap-10 py-10">
        {/* Left: Product Copy & Direct Actions */}
        <div className="lg:col-span-5 text-left space-y-5">
          <div className="inline-block rounded border border-[#C9957A]/40 bg-[#1A1518] px-2.5 py-1 text-[11px] font-mono text-[#C9957A]">
            SocialVerse Editorial Network
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#EFE7DC] leading-[1.12]">
            Publish, message, and host live salons in one place
          </h1>

          <p className="text-sm sm:text-base text-[#C9CED6] leading-relaxed">
            SocialVerse unites curated feeds, vertical video reels, encrypted direct messaging, live AudioSpaces, and creator patron ledgers inside one cohesive studio environment.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => completeOnboarding('/register')}
              className="flex items-center justify-center gap-2 rounded bg-[#C9957A] hover:bg-[#D6A68D] px-6 py-3 text-sm font-semibold text-[#140F12] transition-colors cursor-pointer"
            >
              Create Account <FaArrowRight size={12} />
            </button>

            <button
              type="button"
              onClick={() => completeOnboarding('/login')}
              className="flex items-center justify-center gap-2 rounded border border-[#C9CED6]/20 bg-[#1A1518] hover:border-[#C9957A] px-6 py-3 text-sm font-medium text-[#EFE7DC] transition-colors cursor-pointer"
            >
              <FaUserCheck size={13} /> Sign In
            </button>
          </div>
        </div>

        {/* Right: Real Product UI Preview Frame */}
        <div className="lg:col-span-7">
          <div className="rounded border border-[#C9CED6]/15 bg-[#1A1518] overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-[#C9CED6]/12 bg-[#141013] px-3 sm:px-4 py-3">
              <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
                {PREVIEW_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewTab(tab.id)}
                    className={`whitespace-nowrap rounded px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      previewTab === tab.id
                        ? 'bg-[#231C20] text-[#EFE7DC] border border-[#C9957A]/45'
                        : 'text-[#9E968E] hover:text-[#C9CED6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="hidden sm:inline whitespace-nowrap text-[11px] font-mono text-[#C9957A]">Live App Preview</span>
            </div>

            <div className="p-5 min-h-[300px] bg-[#0D0A0C]">
              {previewTab === 'feed' && (
                <div className="rounded border border-[#C9CED6]/15 bg-[#1A1518] p-4 space-y-3 text-left">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src="/socialo-emblem.png"
                        alt="SocialVerse Editorial"
                        width={36}
                        height={36}
                        className="h-9 w-9 rounded-full object-cover border border-[#C9957A]/40 bg-[#141013]"
                      />
                      <div>
                        <div className="text-sm font-semibold text-[#EFE7DC]">Elena Vance</div>
                        <div className="text-xs text-[#9E968E]">@elena · Mumbai, India</div>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-[#9E968E] tabular-nums">14m ago</span>
                  </div>

                  <p className="text-sm text-[#EFE7DC] leading-relaxed">
                    Morning architectural light along the sea link. Shot on 35mm, uploaded straight to our community photography collection.
                  </p>

                  <div className="rounded border border-[#C9CED6]/12 bg-[#141013] p-4 grid grid-cols-3 gap-3 text-xs font-mono">
                    <div className="border-r border-[#C9CED6]/10 pr-2">
                      <div className="text-[#9E968E]">Collection</div>
                      <div className="text-[#C9957A] font-semibold mt-0.5">35mm Series</div>
                    </div>
                    <div className="border-r border-[#C9CED6]/10 pr-2">
                      <div className="text-[#9E968E]">Circle</div>
                      <div className="text-[#EFE7DC] font-semibold mt-0.5">Design Salon</div>
                    </div>
                    <div>
                      <div className="text-[#9E968E]">Status</div>
                      <div className="text-[#23827A] font-semibold mt-0.5">Verified</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-6 pt-1 text-xs text-[#C9CED6] tabular-nums">
                    <span className="flex items-center gap-1.5 text-[#C9957A]"><FaHeart size={12} /> 184</span>
                    <span className="flex items-center gap-1.5"><FaCommentAlt size={12} /> 24</span>
                    <span className="flex items-center gap-1.5"><FaShare size={12} /> 12</span>
                  </div>
                </div>
              )}

              {previewTab === 'chat' && (
                <div className="rounded border border-[#C9CED6]/15 bg-[#1A1518] p-4 space-y-3 text-left">
                  <div className="flex items-center gap-2 border-b border-[#C9CED6]/12 pb-3 text-sm font-semibold text-[#EFE7DC]">
                    <FaComments className="text-[#C9957A]" /> Design Editors Group
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div className="max-w-xs rounded bg-[#231C20] border border-[#C9CED6]/10 p-3 text-[#EFE7DC]">
                      Shared the updated audio cut for tonight&apos;s community premiere.
                    </div>
                    <div className="ml-auto max-w-xs rounded bg-[#1E3F66] border border-[#3B6EA8]/40 p-3 text-[#EFE7DC]">
                      Synced to the schedule queue for 7:00 PM IST.
                    </div>
                  </div>
                </div>
              )}

              {previewTab === 'spaces' && (
                <div className="rounded border border-[#C9CED6]/15 bg-[#1A1518] p-5 space-y-4 text-left">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#EFE7DC]">
                      <FaBroadcastTower className="text-[#C9957A]" /> Night Lounge Roundtable
                    </div>
                    <span className="rounded bg-[#134E4A] border border-[#23827A]/50 px-2.5 py-1 text-[11px] font-mono text-[#EFE7DC] tabular-nums">
                      42 listening
                    </span>
                  </div>
                  <p className="text-xs text-[#C9CED6] leading-relaxed">
                    Hosts can promote raised hands to the speaker stage, mute individual tracks, and publish recordings with participant consent.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-[#C9CED6]/12 pt-5 text-xs text-[#9E968E]">
        <span>SocialVerse &copy; {new Date().getFullYear()} All Rights Reserved</span>
        <div className="flex items-center gap-4">
          <Link to="/terms" className="hover:text-[#EFE7DC] underline">Terms of Service</Link>
          <Link to="/privacy" className="hover:text-[#EFE7DC] underline">Privacy Policy</Link>
          <Link to="/guidelines" className="hover:text-[#EFE7DC] underline">Community Guidelines</Link>
          <Link to="/grievance" className="hover:text-[#EFE7DC] underline">Grievance Officer</Link>
        </div>
      </footer>
    </div>
  );
}
