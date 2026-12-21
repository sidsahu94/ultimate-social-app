// frontend/src/components/profile/ScanQR.jsx
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaTimes, FaQrcode } from 'react-icons/fa';

export default function ScanQR({ onClose }) {
  const navigate = useNavigate();
  const videoRef = useRef(null);
  const [manualValue, setManualValue] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [hasDetector] = useState(
    typeof window !== 'undefined' && 'BarcodeDetector' in window
  );

  const scannedHandlerRef = useRef(null);

  const handleScannedText = (rawText) => {
    const val = String(rawText || '').trim();
    if (!val) return;
    try {
      const url = new URL(val);
      if (url.origin === window.location.origin) {
        navigate(url.pathname);
        if (onClose) onClose();
        return;
      }
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        window.open(url.href, '_blank', 'noopener,noreferrer');
        if (onClose) onClose();
      }
    } catch {
      if (val.startsWith('/')) {
        navigate(val);
      } else {
        navigate(`/profile/${encodeURIComponent(val.replace(/^@/, ''))}`);
      }
      if (onClose) onClose();
    }
  };
  scannedHandlerRef.current = handleScannedText;

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    let stream = null;
    let rafId = null;
    let cancelled = false;

    const startScanner = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera unavailable on this device.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        if (hasDetector) {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          const scanFrame = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes.length > 0 && codes[0]?.rawValue) {
                scannedHandlerRef.current?.(codes[0].rawValue);
                return;
              }
            } catch (_) {}
            rafId = requestAnimationFrame(scanFrame);
          };
          rafId = requestAnimationFrame(scanFrame);
        }
      } catch {
        setCameraError('Camera permission denied or unavailable.');
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [hasDetector]);

  return (
    <div
      className="fixed inset-0 z-[110] bg-black/85 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-xl border border-white/10 bg-[#070B14]/95 p-6 text-center animate-in fade-in zoom-in duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full text-[#CBD5E1]/60 hover:text-white hover:bg-white/10 transition"
          title="Close scanner"
        >
          <FaTimes size={16} />
        </button>

        <h3 className="text-base font-bold text-white mb-4 flex items-center justify-center gap-2">
          <FaQrcode className="text-[#2563EB]" /> Scan QR Nametag
        </h3>

        <div className="overflow-hidden rounded-2xl border border-white/15 bg-black/60 aspect-square flex items-center justify-center">
          {cameraError ? (
            <p className="px-4 text-xs text-[#CBD5E1]/70">{cameraError}</p>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover"
            />
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleScannedText(manualValue);
          }}
          className="mt-4 flex gap-2"
        >
          <input
            type="text"
            value={manualValue}
            onChange={(e) => setManualValue(e.target.value)}
            placeholder="Or enter @username / profile link"
            className="flex-1 rounded-xl bg-[#04070D] border border-white/15 px-3 py-2 text-xs text-white placeholder-[#CBD5E1]/40 outline-none focus:border-[#2563EB]"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-bold text-[#04070D]"
          >
            Go
          </button>
        </form>
      </div>
    </div>
  );
}
