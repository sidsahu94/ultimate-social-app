// src/components/chat/AudioSpace.jsx
import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import { motion, AnimatePresence } from 'framer-motion';
import Peer from 'simple-peer';
import { FaMicrophone, FaMicrophoneSlash, FaTimes, FaHeadphones, FaMusic, FaUserFriends, FaVolumeMute, FaVolumeUp } from 'react-icons/fa';
import UserAvatar from '../ui/UserAvatar';
import AudioSpaceModal from '../spaces/AudioSpaceModal';
import API from '../../services/api';
import { useSocket } from '../../contexts/SocketContext';
import { useToast } from '../ui/ToastProvider';

const VISUALIZER_HEIGHTS = [40, 75, 55, 90, 35, 80, 65, 95, 50, 85, 60, 70, 45, 90, 60];
const ICE_SERVERS = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

export default function AudioSpace() {
  const user = useSelector((s) => s.auth?.user);
  const [isOpen, setIsOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isDeafened, setIsDeafened] = useState(false);
  const [speakers, setSpeakers] = useState([]);
  const [liveSpaces, setLiveSpaces] = useState([]);
  const [remoteStreams, setRemoteStreams] = useState({});
  const [activeSpaceModalId, setActiveSpaceModalId] = useState(null);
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
    }
  };

  const bindPeerStream = (peerKey, peer) => {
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
  };

  const connectPeer = (targetSocketId, initiator) => {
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
  };

  // Handle Join/Leave & WebRTC audio lounge signaling
  useEffect(() => {
    if (!socket || !user) return undefined;

    if (isOpen) {
      socket.emit('lounge:join');
      API.get('/spaces')
        .then((res) => {
          const list = res.data?.spaces || res.data?.data || res.data || [];
          if (Array.isArray(list)) setLiveSpaces(list.slice(0, 3));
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
      const onForceLeave = () => {
        setIsOpen(false);
      };
      const onBeforeUnload = () => {
        stopMicStream();
      };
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
  }, [isOpen, socket, user]);

  // Handle Mute Toggle with live microphone capture + peer broadcast
  const toggleMute = async () => {
    if (isMuted) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        localStreamRef.current = stream;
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

  if (!user) return null;

  return (
    <>
      {!isDeafened && Object.entries(remoteStreams).map(([peerId, stream]) => (
        <audio
          key={peerId}
          autoPlay
          playsInline
          ref={(el) => {
            if (el && el.srcObject !== stream) el.srcObject = stream;
          }}
        />
      ))}
      {/* Floating Trigger (positioned cleanly above mobile bottom dock) */}
      <motion.button 
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        onClick={() => setIsOpen(true)}
        className="fixed bottom-36 md:bottom-8 right-4 md:right-8 w-14 h-14 bg-gradient-to-r from-[#1D4ED8] via-[#0F766E] to-[#00F2FE] rounded-full flex items-center justify-center text-white shadow-[0_8px_30px_rgba(29,78,216,0.4)] z-40 border-2 border-white/20 group"
      >
        {isOpen ? <FaMusic className="animate-spin text-[#F4D49A]" /> : <FaHeadphones className="text-xl text-[#F7F7FC] group-hover:scale-110 transition-transform" />}
        {/* Live Count Badge */}
        {speakers.length > 0 && !isOpen && (
            <span className="absolute -top-1 -right-1 bg-[#052E24] text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full border border-white/20 shadow-md">
                {speakers.length}
            </span>
        )}
      </motion.button>

      {/* The Space Sheet */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="fixed bottom-0 left-0 right-0 bg-[#04070D]/95 text-[#F7F7FC] rounded-t-[2.5rem] shadow-[0_-10px_40px_rgba(0,0,0,0.8)] z-50 p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] min-h-[50vh] border-t border-white/10 backdrop-blur-2xl flex flex-col"
          >
            <div className="w-12 h-1.5 bg-white/20 rounded-full mx-auto mb-6" />
            
            <div className="flex justify-between items-center mb-8">
              <div className="flex items-center gap-3">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#14B8A6] opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-3 w-3 bg-[#14B8A6]"></span>
                </span>
                <div>
                    <h3 className="font-bold text-xl tracking-tight leading-none text-[#F7F7FC] font-serif">Late Night Lounge 🌙</h3>
                    <p className="text-xs text-[#CBD5E1]/70 mt-1">{speakers.length} online • {speakers.filter(s => !s.isMuted).length} speaking</p>
                </div>
              </div>
              <button onClick={() => setIsOpen(false)} className="bg-[#0A111E] p-2.5 rounded-full hover:bg-white/10 text-[#CBD5E1] border border-white/10 transition"><FaTimes /></button>
            </div>

            {/* Active Creator Spaces */}
            {liveSpaces.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-2">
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
                    className="rounded-full border border-[#00F2FE]/30 bg-[#00F2FE]/10 px-3 py-1 text-[11px] font-bold text-[#00F2FE] hover:bg-[#00F2FE]/20 transition"
                  >
                    🎙️ {sp.title}
                  </button>
                ))}
              </div>
            )}

            {/* Visualizer */}
            <div className="flex items-center justify-center gap-1.5 h-8 mb-6 opacity-60">
                {[...Array(15)].map((_, i) => (
                    <div key={i} className="w-1 bg-gradient-to-t from-[#1D4ED8] to-[#00F2FE] rounded-full animate-music-bar" style={{ height: `${VISUALIZER_HEIGHTS[i % VISUALIZER_HEIGHTS.length]}%`, animationDelay: `${i * 0.1}s` }} />
                ))}
            </div>

            {/* Grid of Real Users */}
            <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-6 mb-8 overflow-y-auto max-h-[40vh] custom-scrollbar p-2">
              {speakers.map((s) => (
                <div key={s._id} className="flex flex-col items-center gap-2 relative">
                  <div className={`relative p-1 rounded-full transition-all duration-300 ${!s.isMuted ? 'bg-gradient-to-tr from-[#14B8A6] to-[#00F2FE] scale-110 shadow-[0_0_15px_rgba(100,223,223,0.4)]' : 'bg-transparent'}`}>
                    <div className="w-16 h-16 rounded-full bg-[#070B14] border-2 border-white/10 overflow-hidden relative">
                        <UserAvatar src={s.avatar} name={s.name} className="w-full h-full" />
                        <div className="absolute inset-0 bg-black/10" />
                    </div>
                    {/* Status Icon Overlay */}
                    <div className={`absolute -bottom-1 -right-1 p-1.5 rounded-full border border-white/20 ${s.isMuted ? 'bg-[#0A111E] text-[#CBD5E1]/50' : 'bg-[#14B8A6] text-white'}`}>
                        {s.isMuted ? <FaMicrophoneSlash size={8} /> : <FaMicrophone size={8} />}
                    </div>
                  </div>
                  <span className="text-xs font-medium text-[#CBD5E1] truncate max-w-[80px] text-center">
                      {s.name}
                  </span>
                </div>
              ))}
              
              {speakers.length === 0 && (
                  <div className="col-span-full text-center text-[#CBD5E1]/40 py-10">
                      <FaUserFriends className="mx-auto text-3xl mb-2 opacity-50 text-[#D4AF37]"/>
                      <p>Joining room...</p>
                  </div>
              )}
            </div>

            {/* Controls */}
            <div className="flex justify-center gap-6 mt-auto pt-6 border-t border-white/10">
              <button
                type="button"
                onClick={() => setIsDeafened((d) => !d)}
                title={isDeafened ? 'Undeafen audio' : 'Deafen room audio'}
                className={`w-14 h-14 rounded-full flex items-center justify-center text-lg transition shadow-lg border border-white/20 ${isDeafened ? 'bg-rose-900/60 text-rose-300' : 'bg-[#0A111E] text-[#CBD5E1] hover:bg-white/10'}`}
              >
                {isDeafened ? <FaVolumeMute /> : <FaVolumeUp />}
              </button>
              <button 
                onClick={toggleMute}
                title={isMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl transition shadow-lg transform hover:scale-105 active:scale-95 border border-white/20 ${isMuted ? 'bg-[#0A111E] text-[#F7F7FC] hover:bg-[#250E1A]' : 'bg-gradient-to-r from-[#14B8A6] to-[#00F2FE] text-black hover:opacity-90'}`}
              >
                {isMuted ? <FaMicrophoneSlash /> : <FaMicrophone />}
              </button>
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
