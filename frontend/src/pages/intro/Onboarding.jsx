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
    <div className="min-h-screen w-full flex flex-col justify-between overflow-y-auto bg-[#0B0D11] px-6 py-8 font-sans text-[#ECEDF0]">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between border-b border-white/[0.08] pb-5">
        <Logo size={38} subtitle="Connected Publishing" />

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => completeOnboarding('/login')}
            className="text-sm font-medium text-[#A1A7B3] hover:text-[#ECEDF0] transition-colors cursor-pointer"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => completeOnboarding('/explore')}
            className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#12151C] px-3.5 py-2 text-xs font-semibold text-[#ECEDF0] hover:border-white/25 transition-colors cursor-pointer"
          >
            <FaCompass size={13} /> Explore as Guest
          </button>
        </div>
      </header>

      <main className="mx-auto flex-1 grid w-full max-w-6xl grid-cols-1 lg:grid-cols-12 items-center gap-10 py-10">
        {/* Left: Product Copy & Direct Actions */}
        <div className="lg:col-span-5 text-left space-y-5">
          <div className="inline-block rounded-md border border-white/10 bg-[#12151C] px-2.5 py-1 text-[11px] font-medium text-[#A1A7B3]">
            SocialVerse Publishing Platform
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#ECEDF0] leading-[1.12]">
            Publish, message, and host live conversations in one place
          </h1>

          <p className="text-sm sm:text-base text-[#A1A7B3] leading-relaxed">
            SocialVerse brings chronological and ranked feeds, short vertical video reels, encrypted direct messaging, audio rooms, and coin-based creator tipping into a single web workspace.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => completeOnboarding('/register')}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-[#F8FAFC] transition-colors cursor-pointer"
            >
              Create Account <FaArrowRight size={12} />
            </button>

            <button
              type="button"
              onClick={() => completeOnboarding('/login')}
              className="flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#12151C] hover:border-white/25 px-6 py-3 text-sm font-medium text-[#ECEDF0] transition-colors cursor-pointer"
            >
              <FaUserCheck size={13} /> Sign In
            </button>
          </div>
        </div>

        {/* Right: Real Product UI Preview Frame */}
        <div className="lg:col-span-7">
          <div className="rounded-xl border border-white/10 bg-[#12151C] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0F1218] px-4 py-3">
              <div className="flex items-center gap-2">
                {PREVIEW_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewTab(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      previewTab === tab.id
                        ? 'bg-[#181C26] text-[#ECEDF0] border border-white/10'
                        : 'text-[#8B92A3] hover:text-[#A1A7B3]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-mono text-[#8B92A3]">Live App Preview</span>
            </div>

            <div className="p-5 min-h-[300px] bg-[#0B0D11]">
              {previewTab === 'feed' && (
                <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-4 space-y-3 text-left">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=80&fm=webp&fit=crop&q=75"
                        alt="Elena Vance"
                        width={36}
                        height={36}
                        className="h-9 w-9 rounded-full object-cover border border-white/10"
                      />
                      <div>
                        <div className="text-sm font-semibold text-[#ECEDF0]">Elena Vance</div>
                        <div className="text-xs text-[#8B92A3]">@elena · Mumbai, India</div>
                      </div>
                    </div>
                    <span className="text-xs font-mono text-[#8B92A3] tabular-nums">14m ago</span>
                  </div>

                  <p className="text-sm text-[#ECEDF0] leading-relaxed">
                    Morning architectural light along the sea link. Shot on 35mm, uploaded straight to our community photography collection.
                  </p>

                  <div className="overflow-hidden rounded-lg border border-white/[0.08]">
                    <img
                      src="https://images.unsplash.com/photo-1514565131-fce0801e5785?w=520&fm=webp&fit=crop&q=75"
                      alt="Architecture city dusk"
                      width={520}
                      height={176}
                      className="h-44 w-full object-cover"
                    />
                  </div>

                  <div className="flex items-center gap-6 pt-1 text-xs text-[#A1A7B3] tabular-nums">
                    <span className="flex items-center gap-1.5"><FaHeart size={12} /> 184</span>
                    <span className="flex items-center gap-1.5"><FaCommentAlt size={12} /> 24</span>
                    <span className="flex items-center gap-1.5"><FaShare size={12} /> 12</span>
                  </div>
                </div>
              )}

              {previewTab === 'chat' && (
                <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-4 space-y-3 text-left">
                  <div className="flex items-center gap-2 border-b border-white/[0.08] pb-3 text-sm font-semibold">
                    <FaComments className="text-[#2563EB]" /> Design Editors Group
                  </div>
                  <div className="space-y-2.5 text-xs">
                    <div className="max-w-xs rounded-lg bg-[#181C26] p-3 text-[#ECEDF0]">
                      Shared the updated audio cut for tonight&apos;s community premiere.
                    </div>
                    <div className="ml-auto max-w-xs rounded-lg bg-[#2563EB] p-3 text-[#F8FAFC]">
                      Synced to the schedule queue for 7:00 PM IST.
                    </div>
                  </div>
                </div>
              )}

              {previewTab === 'spaces' && (
                <div className="rounded-xl border border-white/[0.08] bg-[#12151C] p-5 space-y-4 text-left">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#ECEDF0]">
                      <FaBroadcastTower className="text-[#B8914B]" /> Weekly Creator Roundtable
                    </div>
                    <span className="rounded-md bg-[#181C26] border border-white/10 px-2.5 py-1 text-[11px] font-mono text-[#A1A7B3] tabular-nums">
                      42 listening
                    </span>
                  </div>
                  <p className="text-xs text-[#A1A7B3] leading-relaxed">
                    Hosts can promote raised hands to the speaker stage, mute individual tracks, and publish recordings with participant consent.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-5 text-xs text-[#8B92A3]">
        <span>SocialVerse &copy; {new Date().getFullYear()} All Rights Reserved</span>
        <div className="flex items-center gap-4">
          <Link to="/terms" className="hover:text-[#ECEDF0] underline">Terms of Service</Link>
          <Link to="/privacy" className="hover:text-[#ECEDF0] underline">Privacy Policy</Link>
          <Link to="/guidelines" className="hover:text-[#ECEDF0] underline">Community Guidelines</Link>
          <Link to="/grievance" className="hover:text-[#ECEDF0] underline">Grievance Officer</Link>
        </div>
      </footer>
    </div>
  );
}
