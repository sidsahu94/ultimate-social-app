// frontend/src/components/chat/VoiceMessage.jsx
import React, { useEffect, useRef, useState } from 'react';
import { FaPlay, FaPause, FaBrain } from 'react-icons/fa';
import { getImageUrl } from '../../utils/imageUtils';

let activeVoiceAudio = null;

const formatTime = (secs) => {
  if (!secs || !Number.isFinite(secs)) return '0:00';
  const mins = Math.floor(secs / 60);
  const rem = Math.floor(secs % 60);
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
};

export default function VoiceMessage({ src, isMe }) {
  const resolvedSrc = getImageUrl(src);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [speed, setSpeed] = useState(1);
  const audioRef = useRef(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcriptText, setTranscriptText] = useState('');
  const [playbackError, setPlaybackError] = useState(false);

  const toggleTranscript = (e) => {
    e.stopPropagation();
    const nextOpen = !showTranscript;
    setShowTranscript(nextOpen);
    if (nextOpen && !transcriptText) {
      const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRec) {
        setTranscriptText('Live browser speech transcription is unavailable on this device.');
        return;
      }
      setTranscribing(true);
      try {
        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        rec.onresult = (ev) => {
          const text = ev?.results?.[0]?.[0]?.transcript || '';
          setTranscriptText(text || 'No speech detected in audio.');
          setTranscribing(false);
        };
        rec.onerror = () => {
          setTranscriptText('Browser speech recognition could not capture audio.');
          setTranscribing(false);
        };
        rec.onend = () => setTranscribing(false);
        rec.start();
        if (!playing) togglePlay();
      } catch (_) {
        setTranscriptText('Speech recognition blocked or unavailable.');
        setTranscribing(false);
      }
    }
  };

  const toggleSpeed = (e) => {
    e.stopPropagation();
    const speeds = [1, 1.5, 2];
    const nextIdx = (speeds.indexOf(speed) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;

    const updateProgress = () => {
      if (!audio.duration || Number.isNaN(audio.duration)) return;
      setDurationSec(audio.duration);
      setCurrentSec(audio.currentTime || 0);
      setProgress((audio.currentTime / audio.duration) * 100);
    };

    const onLoadedMeta = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setDurationSec(audio.duration);
      }
    };

    const onPause = () => {
      setPlaying(false);
    };

    const onEnd = () => {
      setPlaying(false);
      setProgress(0);
      setCurrentSec(0);
      if (activeVoiceAudio === audio) activeVoiceAudio = null;
    };

    audio.addEventListener('timeupdate', updateProgress);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnd);

    return () => {
      audio.removeEventListener('timeupdate', updateProgress);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnd);
      if (activeVoiceAudio === audio) {
        try { audio.pause(); } catch (_) {}
        activeVoiceAudio = null;
      }
    };
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      if (activeVoiceAudio === audio) activeVoiceAudio = null;
      return;
    }
    try {
      if (activeVoiceAudio && activeVoiceAudio !== audio) {
        activeVoiceAudio.pause();
      }
      activeVoiceAudio = audio;
      audio.playbackRate = speed;
      setPlaybackError(false);
      await audio.play();
      setPlaying(true);
    } catch (_) {
      setPlaying(false);
      setPlaybackError(true);
    }
  };

  const handleScrub = (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !audio.duration || !Number.isFinite(audio.duration)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    audio.currentTime = ratio * audio.duration;
    setCurrentSec(audio.currentTime);
    setProgress(ratio * 100);
  };

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <div className={`flex min-w-[215px] items-center gap-3 p-2 ${isMe ? 'flex-row-reverse' : ''}`}>
        <button
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
          className={`grid h-10 w-10 place-items-center rounded-full shadow-md transition-transform active:scale-90 ${
            isMe
              ? 'bg-white text-[#1D4ED8] shadow-[0_0_12px_rgba(255,255,255,0.4)]'
              : 'bg-gradient-to-tr from-[#1D4ED8] to-[#00F2FE] text-white shadow-sapphireGlow'
          }`}
        >
          {playing ? <FaPause size={12} /> : <FaPlay size={12} className="ml-0.5" />}
        </button>

        <div className="flex-1">
          <div
            onClick={handleScrub}
            role="slider"
            aria-label="Voice message seek bar"
            aria-valuenow={Math.round(progress)}
            className="mb-1 flex h-6 cursor-pointer items-center gap-[2px] opacity-90"
          >
            {Array.from({ length: 18 }).map((_, i) => (
              <div
                key={i}
                className={`w-1 rounded-full transition-all duration-300 ${
                  isMe ? 'bg-white' : 'bg-gradient-to-t from-[#0F766E] to-[#00F2FE]'
                }`}
                style={{
                  height: playing ? `${25 + ((i * 13) % 70)}%` : '30%',
                  opacity: i / 18 < progress / 100 ? 1 : 0.4,
                }}
              />
            ))}
          </div>
          <div className={`text-[10px] font-mono ${isMe ? 'text-white/75' : 'text-[#CBD5E1]/70'}`}>
            {playbackError ? 'Audio unavailable' : `${formatTime(currentSec)} / ${formatTime(durationSec)}`}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTranscript}
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border transition active:scale-90 flex items-center gap-1 ${
              showTranscript
                ? 'border-[#D4AF37] text-[#F4D49A] bg-[#D4AF37]/20'
                : isMe
                ? 'border-white/30 text-white bg-white/10 hover:bg-white/20'
                : 'border-white/15 text-[#CBD5E1]/70 bg-[#070B14]/80 hover:bg-white/10'
            }`}
            title="AI Neural Speech-to-Text Transcription"
          >
            <FaBrain size={10} className={showTranscript ? "text-[#F4D49A]" : ""} />
            <span>AI</span>
          </button>

          <button
            type="button"
            onClick={toggleSpeed}
            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border transition active:scale-90 ${
              isMe 
                ? 'border-white/30 text-white bg-white/10 hover:bg-white/20' 
                : 'border-white/15 text-[#00F2FE] bg-[#070B14]/80 hover:bg-white/10'
            }`}
            title="Toggle playback speed"
          >
            {speed}x
          </button>
        </div>
      </div>

      {showTranscript && (
        <div className={`text-xs px-3 py-2 rounded-xl border backdrop-blur-md transition-all ${
          isMe
            ? 'bg-white/10 border-white/20 text-white'
            : 'bg-[#070B14]/90 border-white/10 text-[#CBD5E1]'
        }`}>
          <div className="flex items-center gap-1.5 text-[10px] text-[#00F2FE] font-mono font-bold mb-1">
            <FaBrain size={11} className="text-[#00F2FE]" />
            <span>AI Neural Transcription:</span>
          </div>
          {transcribing ? (
            <div className="flex items-center gap-2 text-white/60 italic text-[11px]">
              <div className="w-3 h-3 border-2 border-[#00F2FE] border-t-transparent rounded-full animate-spin" />
              <span>Transcribing voice note...</span>
            </div>
          ) : (
            <p className="italic text-[11px] leading-relaxed">
              {transcriptText || "Voice message recorded."}
            </p>
          )}
        </div>
      )}

      <audio ref={audioRef} src={resolvedSrc} className="hidden" />
    </div>
  );
}
