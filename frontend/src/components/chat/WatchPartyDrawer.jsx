import React, { useEffect, useRef, useState } from "react";
import { FaFilm, FaPlay, FaPause, FaTimes, FaSyncAlt } from "react-icons/fa";
import socket from "../../services/socket";
import { useToast } from "../ui/ToastProvider";

/**
 * Synchronized in-chat Watch Party drawer driven by Socket.io watchparty events.
 */
export default function WatchPartyDrawer({ isOpen, onClose, roomId, myName = "Participant" }) {
  const { add: addToast } = useToast();
  const [videoUrlInput, setVideoUrlInput] = useState("");
  const [activeUrl, setActiveUrl] = useState("");
  const [startedBy, setStartedBy] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const videoRef = useRef(null);
  const isRemoteSyncRef = useRef(false);

  useEffect(() => {
    setActiveUrl("");
    setVideoUrlInput("");
    setStartedBy("");
    setIsPlaying(false);
  }, [roomId]);

  useEffect(() => {
    if (!isOpen || !roomId) return undefined;

    socket.emit("watchparty:request_state", { roomId });

    const onStart = ({ roomId: incomingRoom, videoUrl, hostName }) => {
      if (incomingRoom !== roomId || !videoUrl) return;
      setActiveUrl(videoUrl);
      setStartedBy(hostName || "Peer");
      setIsPlaying(false);
      addToast(`${hostName || "Someone"} started a Watch Party`, { type: "info" });
    };

    const onSync = ({ roomId: incomingRoom, action, currentTime }) => {
      if (incomingRoom !== roomId || !videoRef.current) return;
      isRemoteSyncRef.current = true;
      try {
        if (typeof currentTime === "number" && Math.abs(videoRef.current.currentTime - currentTime) > 1.2) {
          videoRef.current.currentTime = currentTime;
        }
        if (action === "play") {
          videoRef.current.play().catch(() => {});
          setIsPlaying(true);
        } else if (action === "pause") {
          videoRef.current.pause();
          setIsPlaying(false);
        }
      } finally {
        setTimeout(() => {
          isRemoteSyncRef.current = false;
        }, 250);
      }
    };

    socket.on("watchparty:start", onStart);
    socket.on("watchparty:sync", onSync);
    return () => {
      socket.off("watchparty:start", onStart);
      socket.off("watchparty:sync", onSync);
    };
  }, [isOpen, roomId, addToast]);

  if (!isOpen) return null;

  const handleLoadStream = (e) => {
    e.preventDefault();
    const cleaned = videoUrlInput.trim();
    if (!/^https?:\/\//i.test(cleaned)) {
      addToast("Please enter a valid http(s) MP4/WebM video URL", { type: "error" });
      return;
    }
    setActiveUrl(cleaned);
    setStartedBy(myName);
    socket.emit("watchparty:start", { roomId, videoUrl: cleaned, hostName: myName });
  };

  const emitSync = (action) => {
    if (isRemoteSyncRef.current || !videoRef.current) return;
    socket.emit("watchparty:sync", {
      roomId,
      action,
      currentTime: videoRef.current.currentTime || 0,
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <div className="w-full max-w-xl rounded-3xl border border-white/15 bg-[#070B14] p-5 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <FaFilm className="text-[#00F2FE]" />
            <h3 className="text-sm font-black uppercase tracking-wider">Synchronized Watch Party</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white transition"
          >
            <FaTimes />
          </button>
        </div>

        <form onSubmit={handleLoadStream} className="flex gap-2 mb-4">
          <input
            type="url"
            value={videoUrlInput}
            onChange={(e) => setVideoUrlInput(e.target.value)}
            placeholder="Paste direct MP4 / WebM stream URL..."
            className="flex-1 rounded-xl border border-white/15 bg-[#04070D] px-3.5 py-2 text-xs text-white placeholder:text-white/40 outline-none focus:border-[#00F2FE]"
          />
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-[#1D4ED8] to-[#00F2FE] px-4 py-2 text-xs font-bold text-white shadow-md hover:opacity-95"
          >
            Load Stream
          </button>
        </form>

        {activeUrl ? (
          <div className="space-y-3">
            <video
              ref={videoRef}
              src={activeUrl}
              controls
              playsInline
              onPlay={() => {
                setIsPlaying(true);
                emitSync("play");
              }}
              onPause={() => {
                setIsPlaying(false);
                emitSync("pause");
              }}
              onSeeked={() => emitSync(videoRef.current?.paused ? "pause" : "play")}
              onError={() => {
                setIsPlaying(false);
                addToast("Could not load stream URL. Use a direct public MP4 or WebM link.", { type: "error" });
              }}
              className="w-full max-h-72 rounded-2xl bg-black border border-white/10"
            />
            <div className="flex items-center justify-between text-xs text-white/70">
              <span>Hosted by <strong className="text-[#00F2FE]">{startedBy || myName}</strong></span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!videoRef.current) return;
                    if (videoRef.current.paused) videoRef.current.play().catch(() => {});
                    else videoRef.current.pause();
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-white hover:bg-white/10"
                >
                  {isPlaying ? <FaPause size={10} /> : <FaPlay size={10} />}
                  <span>{isPlaying ? "Pause All" : "Play All"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => emitSync(videoRef.current?.paused ? "pause" : "play")}
                  className="flex items-center gap-1.5 rounded-lg border border-[#00F2FE]/30 bg-[#00F2FE]/10 px-3 py-1.5 text-[#00F2FE] hover:bg-[#00F2FE]/20"
                >
                  <FaSyncAlt size={10} /> Resync Time
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-white/15 bg-black/40 p-10 text-center text-xs text-white/50">
            Paste a public MP4/WebM link above to watch together in real time. Play, pause, and seek events sync automatically across everyone in this chat.
          </div>
        )}
      </div>
    </div>
  );
}
