// frontend/src/pages/intro/Onboarding.jsx
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FaArrowRight,
  FaCompass,
  FaHeart,
  FaCommentAlt,
  FaShare,
  FaBroadcastTower,
  FaComments,
  FaMicrophone,
} from 'react-icons/fa';
import { playSound } from '../../utils/soundEffects';
import Logo from '../../components/ui/Logo';

const PREVIEW_TABS = [
  { id: 'feed', label: 'Journal Feed' },
  { id: 'chat', label: 'Direct Desk' },
  { id: 'spaces', label: 'Night Lounge' },
];

const EDITORIAL_EASE = [0.22, 1, 0.36, 1];

export default function Onboarding() {
  const [previewTab, setPreviewTab] = useState('feed');
  const navigate = useNavigate();

  const completeOnboarding = (targetPath = '/login') => {
    playSound('cyber');
    localStorage.setItem('hasSeenOnboarding', 'true');
    navigate(targetPath);
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col justify-between overflow-x-hidden bg-[#0C090B] text-[#F2EBE2]">
      {/* Subtle warm editorial lighting (GPU-friendly static gradients) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(60% 50% at 15% 10%, rgba(201,149,122,0.14) 0%, transparent 70%), radial-gradient(48% 42% at 88% 82%, rgba(139,30,43,0.18) 0%, transparent 66%)',
        }}
      />

      {/* Top Navigation */}
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between gap-2 sm:gap-3 px-4 sm:px-6 md:px-10 pt-6 pb-5 border-b border-[#F2EBE2]/10">
        <Logo size={32} subtitle="Beyond Social" />

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={() => completeOnboarding('/login')}
            className="hidden sm:inline-block whitespace-nowrap px-3 py-2 text-xs sm:text-sm font-medium text-[#CEC7BE] hover:text-[#F2EBE2] transition-colors cursor-pointer"
          >
            Sign In
          </button>
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => completeOnboarding('/explore')}
            className="whitespace-nowrap flex items-center gap-1.5 rounded-lg border border-[#F2EBE2]/15 bg-[#181316]/90 px-3 sm:px-3.5 py-2 text-xs font-semibold text-[#F2EBE2] hover:border-[#C9957A]/60 transition-colors cursor-pointer backdrop-blur-sm"
          >
            <FaCompass size={12} className="text-[#C9957A]" />
            <span><span className="hidden sm:inline">Browse as </span>Guest</span>
          </motion.button>
        </div>
      </header>

      {/* Main Asymmetric Editorial Spread */}
      <main className="relative z-10 mx-auto flex-1 grid w-full max-w-7xl grid-cols-1 lg:grid-cols-12 items-center gap-10 lg:gap-14 px-6 md:px-10 py-10 md:py-14 pb-28 md:pb-16">
        {/* Left: Editorial Copy & Actions */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: EDITORIAL_EASE }}
          className="lg:col-span-5 text-left space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-[#C9957A]/35 bg-[#181316]/80 px-3.5 py-1.5 text-[11px] font-mono text-[#C9957A]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C9957A]" />
            SocialVerse &bull; Editorial Network
          </div>

          <h1 className="font-serif text-[length:var(--text-hero)] font-normal tracking-[-0.02em] text-[#F2EBE2] leading-[1.03]">
            Publish deeply, message <em className="text-[#DFB197] italic">quietly</em>, meet live.
          </h1>

          <p className="max-w-lg text-sm sm:text-base text-[#CEC7BE] leading-relaxed">
            Built for visual essays, vertical reels, private correspondence, and live AudioSpaces inside one calm, creator-owned studio.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => completeOnboarding('/register')}
              className="flex items-center justify-center gap-2.5 rounded-lg bg-[#C9957A] hover:bg-[#DFB197] px-6 py-3.5 text-sm font-semibold text-[#140F12] shadow-[0_8px_20px_-10px_rgba(201,149,122,0.5)] transition-colors cursor-pointer"
            >
              Create Account <FaArrowRight size={12} />
            </motion.button>

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => completeOnboarding('/login')}
              className="flex items-center justify-center gap-2 rounded-lg border border-[#F2EBE2]/15 bg-[#181316] hover:border-[#C9957A]/55 px-6 py-3.5 text-sm font-medium text-[#F2EBE2] transition-colors cursor-pointer"
            >
              Sign In
            </motion.button>
          </div>

          {/* Honest capability strip */}
          <div className="grid grid-cols-3 gap-4 pt-5 border-t border-[#F2EBE2]/10 text-left">
            <div>
              <div className="font-mono text-xs font-medium text-[#F2EBE2]">Real-Time</div>
              <div className="text-[11px] text-[#A69D93] mt-0.5">Socket.IO chat &amp; calls</div>
            </div>
            <div>
              <div className="font-mono text-xs font-medium text-[#F2EBE2]">Live Rooms</div>
              <div className="text-[11px] text-[#A69D93] mt-0.5">AudioSpace &amp; streams</div>
            </div>
            <div>
              <div className="font-mono text-xs font-medium text-[#F2EBE2]">Creator-Owned</div>
              <div className="text-[11px] text-[#A69D93] mt-0.5">Tiers, polls &amp; reels</div>
            </div>
          </div>
        </motion.div>

        {/* Right: Layered Photographic Stage & Interactive Product Preview */}
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.1, ease: EDITORIAL_EASE }}
          className="lg:col-span-7 relative"
        >
          {/* Subtle offset architectural plate behind the preview (desktop) */}
          <div className="hidden sm:block absolute -top-5 -right-4 w-48 h-60 rounded-xl overflow-hidden border border-[#F2EBE2]/10 shadow-2xl rotate-[3deg] opacity-40 pointer-events-none">
            <img
              src="https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=480&q=80"
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0C090B]/90 via-[#0C090B]/35 to-[#0C090B]/40" />
          </div>

          <div className="relative rounded-2xl border border-[#F2EBE2]/12 bg-[#141013]/92 shadow-[0_32px_70px_-28px_rgba(0,0,0,0.9)] overflow-hidden backdrop-blur-md">
            {/* Preview Tab Strip */}
            <div className="flex items-center justify-between gap-2 border-b border-[#F2EBE2]/10 bg-[#120E11] px-2.5 sm:px-4 py-3">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar" role="tablist" aria-label="Product views">
                {PREVIEW_TABS.map((tab) => {
                  const active = previewTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      aria-selected={active}
                      type="button"
                      onClick={() => setPreviewTab(tab.id)}
                      className={`relative whitespace-nowrap rounded-lg px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer ${
                        active ? 'text-[#F2EBE2]' : 'text-[#A69D93] hover:text-[#CEC7BE]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="onboardingPreviewTab"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-[#211A1E] border border-[#C9957A]/40"
                        />
                      )}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              <span className="hidden sm:inline whitespace-nowrap text-[11px] font-mono text-[#C9957A]">
                Live App Preview
              </span>
            </div>

            {/* Interactive Preview Stage */}
            <div className="p-4 sm:p-5 min-h-[340px] bg-[#0C090B]/85 flex flex-col justify-center">
              <AnimatePresence mode="wait">
                {previewTab === 'feed' && (
                  <motion.div
                    key="feed"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                    className="rounded-xl border border-[#F2EBE2]/10 bg-[#181316] overflow-hidden text-left"
                  >
                    <div className="relative h-48 sm:h-52 w-full overflow-hidden">
                      <img
                        src="https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=1000&q=80"
                        alt="Twilight city skyline framed on SocialVerse Journal Feed"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#181316] via-[#181316]/25 to-transparent" />
                      <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <img
                            src="/socialo-emblem.png"
                            alt="Elena Vance"
                            width={34}
                            height={34}
                            className="h-8 w-8 rounded-full object-cover border border-[#C9957A]/60 bg-[#141013]"
                          />
                          <div>
                            <div className="text-xs font-semibold text-[#F2EBE2]">Elena Vance</div>
                            <div className="text-[11px] font-mono text-[#CEC7BE]/80">@elena &bull; Preview sample</div>
                          </div>
                        </div>
                        <span className="rounded-full border border-[#C9957A]/40 bg-[#0C090B]/70 px-2.5 py-0.5 text-[11px] font-mono text-[#DFB197] backdrop-blur-sm">
                          35mm Essay
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-3">
                      <p className="font-serif text-xl sm:text-2xl text-[#F2EBE2] leading-snug">
                        &ldquo;Dusk settling across the harbor arch, shot on 35mm before the evening crowd clears.&rdquo;
                      </p>
                      <div className="flex items-center justify-between pt-2 border-t border-[#F2EBE2]/10 text-xs text-[#CEC7BE] tabular-nums">
                        <div className="flex items-center gap-5">
                          <span className="flex items-center gap-1.5 text-[#C9957A]"><FaHeart size={12} /> 184</span>
                          <span className="flex items-center gap-1.5"><FaCommentAlt size={11} /> 24</span>
                          <span className="flex items-center gap-1.5"><FaShare size={11} /> 12</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#A69D93]">Sample preview</span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {previewTab === 'chat' && (
                  <motion.div
                    key="chat"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                    className="rounded-xl border border-[#F2EBE2]/10 bg-[#181316] p-5 space-y-4 text-left"
                  >
                    <div className="flex items-center justify-between border-b border-[#F2EBE2]/10 pb-3">
                      <div className="flex items-center gap-2.5 text-sm font-semibold text-[#F2EBE2]">
                        <FaComments className="text-[#C9957A]" /> Design Editors Circle
                      </div>
                      <span className="text-[11px] font-mono text-[#A69D93]">Sample preview</span>
                    </div>
                    <div className="space-y-3 text-xs leading-relaxed">
                      <div className="max-w-xs rounded-2xl rounded-tl-sm bg-[#211A1E] border border-[#F2EBE2]/10 px-4 py-3 text-[#F2EBE2]">
                        Shared the updated master cut for tonight&apos;s listening premiere.
                      </div>
                      <div className="ml-auto max-w-xs rounded-2xl rounded-tr-sm bg-[#8B1E2B] border border-[#C9957A]/35 px-4 py-3 text-[#F2EBE2]">
                        Queued for 7:00 PM IST with cover notes attached.
                      </div>
                      <div className="max-w-[260px] rounded-2xl rounded-tl-sm bg-[#211A1E] border border-[#F2EBE2]/10 px-4 py-2.5 text-[#CEC7BE] flex items-center gap-2.5">
                        <FaMicrophone className="text-[#C9957A] shrink-0" />
                        <div className="flex items-end gap-0.5 h-3.5 flex-1">
                          {[35, 75, 50, 95, 65, 40, 80, 55, 70, 30, 60, 45].map((h, i) => (
                            <span
                              key={i}
                              className="w-1 rounded-full bg-[#C9957A]/80"
                              style={{ height: `${h}%` }}
                            />
                          ))}
                        </div>
                        <span className="font-mono text-[11px] tabular-nums">0:18</span>
                      </div>
                    </div>
                  </motion.div>
                )}

                {previewTab === 'spaces' && (
                  <motion.div
                    key="spaces"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.22, ease: EDITORIAL_EASE }}
                    className="rounded-xl border border-[#C9957A]/25 bg-gradient-to-br from-[#1C1418] via-[#140F12] to-[#1D1215] p-6 space-y-5 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-mono text-[#C9957A]">
                        <FaBroadcastTower /> Night Lounge Preview
                      </div>
                      <span className="rounded-full bg-[#1A5E57]/30 border border-[#2E7D73]/50 px-3 py-1 text-[11px] font-mono text-[#F2EBE2] tabular-nums">
                        Stage Layout
                      </span>
                    </div>

                    <div>
                      <h2 className="font-serif text-3xl text-[#F2EBE2] leading-tight">
                        After-Hours Film &amp; Sound Roundtable
                      </h2>
                      <p className="text-xs text-[#CEC7BE] mt-2 leading-relaxed">
                        Host speakers, promote raised hands with one tap, and monitor real microphone waveform levels in a quiet nocturnal room.
                      </p>
                    </div>

                    {/* Acoustic waveform visual */}
                    <div className="flex items-center justify-center gap-1 h-12 rounded-lg border border-[#F2EBE2]/10 bg-[#0C090B]/60 px-4">
                      {[18, 34, 62, 48, 86, 70, 95, 58, 76, 44, 88, 60, 38, 72, 52, 82, 40, 26, 54, 30].map((h, i) => (
                        <span
                          key={i}
                          className="w-1.5 rounded-full bg-gradient-to-t from-[#8B1E2B] to-[#DFB197]"
                          style={{ height: `${h}%`, opacity: 0.72 + (h / 400) }}
                        />
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      </main>

      {/* Clean Grounded Legal Footer */}
      <footer className="relative z-10 mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 border-t border-[#F2EBE2]/10 px-6 md:px-10 py-5 text-xs text-[#A69D93]">
        <span>SocialVerse &copy; {new Date().getFullYear()} All Rights Reserved</span>
        <div className="flex flex-wrap items-center gap-4">
          <Link to="/terms" className="hover:text-[#F2EBE2] transition-colors">Terms of Service</Link>
          <Link to="/privacy" className="hover:text-[#F2EBE2] transition-colors">Privacy Policy</Link>
          <Link to="/guidelines" className="hover:text-[#F2EBE2] transition-colors">Community Guidelines</Link>
          <Link to="/grievance" className="hover:text-[#F2EBE2] transition-colors">Grievance Officer</Link>
        </div>
      </footer>
    </div>
  );
}
