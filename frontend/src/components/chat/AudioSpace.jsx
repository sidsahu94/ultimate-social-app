// src/components/chat/AudioSpace.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSelector } from 'react-redux';
import { motion, AnimatePresence } from 'framer-motion';
import Peer from 'simple-peer';
import {
  FaMicrophone,
  FaMicrophoneSlash,
  FaTimes,
  FaHeadphones,
  FaMusic,
  FaUserFriends,
  FaVolumeMute,
  FaVolumeUp,
} from 'react-icons/fa';
import UserAvatar from '../ui/UserAvatar';
import AudioSpaceModal from '../spaces/AudioSpaceModal';
import API from '../../services/api';
import { useSocket } from '../../contexts/SocketContext';
import { useToast } from '../ui/ToastProvider';

const ICE_SERVERS = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

function LiveAcousticWaveform({ stream, isMuted }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = null;
    let audioCtx = null;
    let analyser = null;
    let source = null;
    let dataArray = null;

    if (stream && !isMuted && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioCtor();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);
        dataArray = new Uint8Array(analyser.frequencyBinCount);
      } catch (_) {
        audioCtx = null;
      }
    }

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bars = 28;
      const gap = 4;
      const barW = Math.max(3, Math.floor((w - gap * (bars - 1)) / bars));
      const startX = (w - (barW * bars + gap * (bars - 1))) / 2;

      if (analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray);
      }

      for (let i = 0; i < bars; i++) {
        let amp = 0.08; // honest calm idle line when muted or silent
        if (analyser && dataArray) {
          const val = dataArray[i % dataArray.length] / 255;
          amp = Math.max(0.08, val);
        }
        const barH = Math.max(3, amp * (h - 8));
        const x = startX + i * (barW + gap);
        const y = (h - barH) / 2;

        const grad = ctx.createLinearGradient(x, y + barH, x, y);
        grad.addColorStop(0, '#8B1E2B');
        grad.addColorStop(1, '#DFB197');
        ctx.fillStyle = isMuted ? 'rgba(201, 149, 122, 0.25)' : grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, 3);
        ctx.fill();
      }

      if (analyser && !isMuted) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      try { source?.disconnect(); } catch (_) {}
      try { audioCtx?.close(); } catch (_) {}
    };
  }, [stream, isMuted]);

  return (
    <div className="rounded-xl border border-[#F2EBE2]/10 bg-[#0C090B]/70 px-4 py-3 flex flex-col items-center gap-1.5">
      <canvas ref={canvasRef} width={340} height={44} className="w-full max-w-[340px] h-11" />
      <span className="text-[11px] font-mono text-[#A69D93]">
        {isMuted ? 'Microphone muted — unmute to transmit live waveform' : 'Live microphone signal active'}
      </span>
    </div>
  );
}

export default function AudioSpace() {
  const user = useSelector((s) => s.auth?.user);
  const [isOpen, setIsOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isDeafened, setIsDeafened] = useState(false);
  const [speakers, setSpeakers] = useState([]);
  const [liveSpaces, setLiveSpaces] = useState([]);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [activeSpaceModalId, setActiveSpaceModalId] = useState(null);
  const [localStreamState, setLocalStreamState] = useState(null);
  const { socket } = useSocket();
  const { add: addToast } = useToast();
  const localStreamRef = useRef(null);
  const peersRef = useRef(new Map());

  const cleanupPeers = () => {
    peersRef.current.forEach((p) => {
      try { p.destroy(); } catch (_) {}
    });
    peersRef.current.clear();
    setRemoteStreams({});
  };

  const stopMicStream = () => {
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setLocalStreamState(null);
    }
  };

  const bindPeerStream = useCallback((peerKey, peer) => {
    peer.on('stream', (remoteStream) => {
      setRemoteStreams((prev) => ({ ...prev, [peerKey]: remoteStream }));
    });
    peer.on('close', () => {
      peersRef.current.delete(peerKey);
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[peerKey];
        return next;
      });
    });
    peer.on('error', () => {
      peersRef.current.delete(peerKey);
    });
  }, []);

  const connectPeer = useCallback((targetSocketId, initiator) => {
    if (!targetSocketId || targetSocketId === socket?.id || peersRef.current.has(targetSocketId)) return null;
    const peer = new Peer({
      initiator,
      trickle: false,
      config: ICE_SERVERS,
      ...(localStreamRef.current ? { stream: localStreamRef.current } : {}),
    });
    peer.on('signal', (signal) => {
      socket?.emit('lounge:signal', { to: targetSocketId, signal });
    });
    bindPeerStream(targetSocketId, peer);
    peersRef.current.set(targetSocketId, peer);
    return peer;
  }, [socket, bindPeerStream]);

  useEffect(() => {
    if (!socket || !user) return undefined;

    if (isOpen) {
      socket.emit('lounge:join');
      API.get('/spaces')
        .then((res) => {
          const list = res.data?.spaces || res.data?.data || res.data || [];
          if (Array.isArray(list)) setLiveSpaces(list.slice(0, 4));
        })
        .catch(() => {});

      const onUpdate = (users) => {
        if (!Array.isArray(users)) {
          setSpeakers([]);
          return;
        }
        const uniqueMap = new Map();
        for (const u of users) {
          if (u?._id) uniqueMap.set(String(u._id), u);
        }
        setSpeakers(Array.from(uniqueMap.values()));
      };
      const onForceLeave = () => setIsOpen(false);
      const onBeforeUnload = () => stopMicStream();
      window.addEventListener('lounge:force_leave', onForceLeave);
      window.addEventListener('beforeunload', onBeforeUnload);

      const onUserJoined = (joined) => {
        if (joined?.socketId && joined.socketId !== socket.id && localStreamRef.current) {
          connectPeer(joined.socketId, true);
        }
      };
      const onUserLeft = (leftUserId) => {
        setSpeakers((prev) => {
          const leftEntry = prev.find((s) => String(s._id) === String(leftUserId));
          if (leftEntry?.socketId && peersRef.current.has(leftEntry.socketId)) {
            try { peersRef.current.get(leftEntry.socketId).destroy(); } catch (_) {}
            peersRef.current.delete(leftEntry.socketId);
          }
          return prev;
        });
      };
      const onSignal = ({ signal, from }) => {
        if (!from || !signal) return;
        let peer = peersRef.current.get(from);
        if (!peer) {
          peer = connectPeer(from, false);
        }
        try { peer?.signal(signal); } catch (_) {}
      };
      const onSpaceEnded = ({ spaceId }) => {
        setLiveSpaces((prev) => prev.filter((s) => String(s._id) !== String(spaceId)));
      };

      socket.on('lounge:update', onUpdate);
      socket.on('lounge:user_joined', onUserJoined);
      socket.on('lounge:user_left', onUserLeft);
      socket.on('lounge:signal', onSignal);
      socket.on('space:ended', onSpaceEnded);

      return () => {
        cleanupPeers();
        stopMicStream();
        setIsMuted(true);
        socket.emit('lounge:leave');
        window.removeEventListener('lounge:force_leave', onForceLeave);
        window.removeEventListener('beforeunload', onBeforeUnload);
        socket.off('lounge:update', onUpdate);
        socket.off('lounge:user_joined', onUserJoined);
        socket.off('lounge:user_left', onUserLeft);
        socket.off('lounge:signal', onSignal);
        socket.off('space:ended', onSpaceEnded);
      };
    }
    return undefined;
  }, [isOpen, socket, user, connectPeer]);

  const toggleMute = async () => {
    if (isMuted) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
        setLocalStreamState(stream);
        setIsMuted(false);
        setIsDeafened(false);
        socket?.emit('lounge:toggle_mute', { isMuted: false });
        speakers.forEach((s) => {
          if (s.socketId && s.socketId !== socket?.id) {
            if (peersRef.current.has(s.socketId)) {
              try { peersRef.current.get(s.socketId).addStream(stream); } catch (_) {}
            } else {
              connectPeer(s.socketId, true);
            }
          }
        });
      } catch (_) {
        addToast('Microphone permission denied', { type: 'error' });
      }
    } else {
      stopMicStream();
      setIsMuted(true);
      socket?.emit('lounge:toggle_mute', { isMuted: true });
    }
  };

  useEffect(() => {
    const onToggle = () => setIsOpen((prev) => !prev);
    window.addEventListener('toggleAudioLounge', onToggle);
    return () => window.removeEventListener('toggleAudioLounge', onToggle);
  }, []);

  if (!user) return null;

  const activeSpeakerCount = speakers.filter((s) => !s.isMuted).length;

  return (
    <>
      {!isDeafened &&
        Object.entries(remoteStreams).map(([peerId, stream]) => (
          <audio
            key={peerId}
            autoPlay
            playsInline
            ref={(el) => {
              if (el && el.srcObject !== stream) el.srcObject = stream;
            }}
          />
        ))}

      {/* Mobile Floating Trigger */}
      <button
        type="button"
        aria-label="Open Night Lounge"
        onClick={() => setIsOpen(true)}
        className="md:hidden fixed bottom-24 right-4 w-12 h-12 bg-[#181316]/95 backdrop-blur-md rounded-full flex items-center justify-center text-[#F2EBE2] z-40 border border-[#C9957A]/45 shadow-[0_12px_28px_-8px_rgba(0,0,0,0.85)] cursor-pointer"
      >
        {isOpen ? <FaMusic className="text-[#C9957A]" /> : <FaHeadphones className="text-lg text-[#C9957A]" />}
        {speakers.length > 0 && !isOpen && (
          <span className="absolute -top-1 -right-1 bg-[#8B1E2B] text-[#F2EBE2] text-[10px] font-semibold px-1.5 py-0.5 rounded-full border border-[#F2EBE2]/15 tabular-nums">
            {speakers.length}
          </span>
        )}
      </button>

      {/* Nocturnal Acoustic Stage Sheet */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            className="fixed bottom-0 left-0 right-0 text-[#F2EBE2] rounded-t-3xl z-50 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] min-h-[54vh] border-t border-[#C9957A]/25 flex flex-col overflow-hidden shadow-[0_-24px_80px_-20px_rgba(0,0,0,0.9)]"
            style={{
              background:
                'radial-gradient(60% 80% at 50% 0%, rgba(139,30,43,0.22) 0%, #141013 55%, #0C090B 100%)',
            }}
          >
            <div className="w-12 h-1 bg-[#F2EBE2]/20 rounded-full mx-auto mb-5" />

            <div className="flex justify-between items-start gap-4 mb-6">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-mono text-[#C9957A] mb-1">
                  <span className="h-2 w-2 rounded-full bg-[#2E7D73]" />
                  Night Lounge &bull; Acoustic Stage
                </div>
                <h3 className="font-serif text-3xl text-[#F2EBE2] leading-tight">
                  Late Night Listening Room
                </h3>
                <p className="text-xs text-[#A69D93] mt-1 font-mono tabular-nums">
                  {speakers.length} present &bull; {activeSpeakerCount} unmuted
                </p>
              </div>
              <button
                type="button"
                aria-label="Close Night Lounge"
                onClick={() => setIsOpen(false)}
                className="bg-[#181316] p-2.5 rounded-full hover:bg-[#211A1E] text-[#CEC7BE] border border-[#F2EBE2]/12 transition-colors cursor-pointer"
              >
                <FaTimes />
              </button>
            </div>

            {liveSpaces.length > 0 && (
              <div className="mb-5 flex flex-wrap gap-2">
                {liveSpaces.map((sp) => (
                  <button
                    key={sp._id}
                    type="button"
                    onClick={async () => {
                      try {
                        await API.post(`/spaces/${sp._id}/join`);
                        setActiveSpaceModalId(sp);
                        setIsOpen(false);
                      } catch (_) {
                        addToast(`Could not join ${sp.title}`, { type: 'error' });
                      }
                    }}
                    className="rounded-full border border-[#C9957A]/35 bg-[#C9957A]/10 px-3.5 py-1.5 text-xs font-medium text-[#DFB197] hover:bg-[#C9957A]/20 transition-colors cursor-pointer"
                  >
                    Join: {sp.title}
                  </button>
                ))}
              </div>
            )}

            {/* Honest real-time Web Audio waveform canvas */}
            <div className="mb-6">
              <LiveAcousticWaveform stream={localStreamState} isMuted={isMuted} />
            </div>

            {/* Spatial Participant Stage */}
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-6 mb-8 overflow-y-auto max-h-[36vh] p-2">
              {speakers.map((s) => (
                <div key={s._id} className="flex flex-col items-center gap-2 relative">
                  <div
                    className={`relative p-1 rounded-full transition-colors duration-200 ${
                      !s.isMuted
                        ? 'bg-gradient-to-tr from-[#8B1E2B] via-[#C9957A] to-[#DFB197] shadow-[0_0_24px_-4px_rgba(201,149,122,0.55)]'
                        : 'bg-[#F2EBE2]/10'
                    }`}
                  >
                    <div className="w-16 h-16 rounded-full bg-[#120E11] overflow-hidden relative">
                      <UserAvatar src={s.avatar} name={s.name} className="w-full h-full" />
                    </div>
                    <div
                      className={`absolute -bottom-0.5 -right-0.5 p-1.5 rounded-full border-2 border-[#120E11] ${
                        s.isMuted ? 'bg-[#211A1E] text-[#A69D93]' : 'bg-[#2E7D73] text-[#F2EBE2]'
                      }`}
                    >
                      {s.isMuted ? <FaMicrophoneSlash size={9} /> : <FaMicrophone size={9} />}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#CEC7BE] truncate max-w-[88px] text-center">
                    {s.name}
                  </span>
                </div>
              ))}

              {speakers.length === 0 && (
                <div className="col-span-full text-center text-[#A69D93] py-8">
                  <FaUserFriends className="mx-auto text-3xl mb-2 text-[#C9957A]/60" />
                  <p className="font-serif text-xl text-[#F2EBE2]">Opening your seat in the room...</p>
                  <p className="text-xs mt-1">Real participants appear here as soon as Socket.IO connects.</p>
                </div>
              )}
            </div>

            {/* Tactile Studio Controls */}
            <div className="flex justify-center items-center gap-5 mt-auto pt-5 border-t border-[#F2EBE2]/10">
              <button
                type="button"
                onClick={() => setIsDeafened((d) => !d)}
                aria-label={isDeafened ? 'Undeafen audio' : 'Deafen room audio'}
                title={isDeafened ? 'Undeafen audio' : 'Deafen room audio'}
                className={`w-13 h-13 p-4 rounded-full flex items-center justify-center text-lg transition-colors border cursor-pointer ${
                  isDeafened
                    ? 'bg-[#8B1E2B]/30 border-[#8B1E2B]/60 text-[#F2EBE2]'
                    : 'bg-[#181316] border-[#F2EBE2]/15 text-[#CEC7BE] hover:border-[#C9957A]/45'
                }`}
              >
                {isDeafened ? <FaVolumeMute /> : <FaVolumeUp />}
              </button>

              <motion.button
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl transition-colors border cursor-pointer ${
                  isMuted
                    ? 'bg-[#181316] border-[#F2EBE2]/20 text-[#F2EBE2] hover:border-[#C9957A]/60'
                    : 'bg-[#C9957A] border-[#DFB197]/60 text-[#140F12] shadow-[0_12px_32px_-10px_rgba(201,149,122,0.7)]'
                }`}
              >
                {isMuted ? <FaMicrophoneSlash /> : <FaMicrophone />}
              </motion.button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {activeSpaceModalId && (
        <AudioSpaceModal
          space={activeSpaceModalId}
          isOpen={Boolean(activeSpaceModalId)}
          onClose={() => setActiveSpaceModalId(null)}
          onSpaceEnded={() => setActiveSpaceModalId(null)}
        />
      )}
    </>
  );
}
