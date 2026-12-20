// frontend/src/components/common/AdminCyberGateway.jsx
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { setUser } from '../../redux/slices/authSlice';
import API from '../../services/api';
import { useToast } from '../ui/ToastProvider';
import {
  FaShieldAlt,
  FaFingerprint,
  FaTimes,
  FaKey,
  FaLock,
} from 'react-icons/fa';
import { playCyberClick, playQuantumScan } from '../../utils/soundEffects';

export default function AdminCyberGateway({ isOpen, onClose }) {
  const [passkey, setPasskey] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [scanProgress, setScanProgress] = useState(0);
  const [isScanning, setIsScanning] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [statusNote, setStatusNote] = useState('Verify administrator session or passkey to continue.');

  const scanTimerRef = useRef(null);
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { add: addToast } = useToast();
  const currentUser = useSelector((s) => s.auth?.user);

  useEffect(() => {
    if (!isOpen) {
      if (scanTimerRef.current) clearInterval(scanTimerRef.current);
      setPasskey('');
      setScanProgress(0);
      setIsScanning(false);
      setIsAuthenticating(false);
      setStatusNote('Verify administrator session or passkey to continue.');
    }

    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (scanTimerRef.current) clearInterval(scanTimerRef.current);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleAdminAuth = async (enteredKey = null) => {
    setIsAuthenticating(true);
    setStatusNote('Checking credentials with server...');

    try {
      let authUser = null;

      if (enteredKey) {
        const emailToTry = currentUser?.email || adminEmail.trim();
        if (!emailToTry) {
          throw new Error('Admin email address is required.');
        }
        const res = await API.post('/auth/login', {
          email: emailToTry,
          password: enteredKey,
        });

        const payload = res.data?.data || res.data;
        if (payload?.requires2FA) {
          addToast('2FA code required to enter admin console.', { type: 'info' });
          onClose?.();
          navigate('/verify-account', {
            state: { email: payload.email || emailToTry, next: '/admin/dashboard' },
          });
          return;
        }
        const { token, user: rawUser } = payload || {};
        if (token) localStorage.setItem('token', token);
        localStorage.removeItem('refreshToken');
        if (rawUser?._id) localStorage.setItem('meId', rawUser._id);
        authUser = rawUser;
      } else {
        const res = await API.get('/admin/stats');
        if (!res.data) throw new Error('Administrator verification failed');
        authUser = currentUser;
      }

      const isFounder = authUser?.role === 'admin' || authUser?.isFounder === true;
      if (!isFounder) {
        throw new Error('Only authorized administrator accounts may enter.');
      }

      if (authUser) {
        dispatch(setUser(authUser));
      }

      addToast('Clearance verified. Opening Admin Dashboard', { type: 'success' });
      onClose();
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      const errMsg = err?.response?.data?.message || err.message || 'Verification failed';
      setStatusNote(errMsg);
      addToast(errMsg, { type: 'error' });
      setIsAuthenticating(false);
      setPasskey('');
    }
  };

  const startBiometricHold = () => {
    if (isAuthenticating) return;
    setIsScanning(true);
    playCyberClick();
    setStatusNote('Hold to confirm active admin session...');

    let p = 0;
    scanTimerRef.current = setInterval(() => {
      p += 20;
      setScanProgress(p);
      if (p >= 100) {
        clearInterval(scanTimerRef.current);
        setIsScanning(false);
        handleAdminAuth(null);
      }
    }, 80);
  };

  const stopBiometricHold = () => {
    if (scanTimerRef.current && scanProgress < 100) {
      clearInterval(scanTimerRef.current);
      setIsScanning(false);
      setScanProgress(0);
      setStatusNote('Verification cancelled.');
    }
  };

  const submitPasskey = (e) => {
    e.preventDefault();
    if (!passkey.trim()) return;
    playQuantumScan();
    handleAdminAuth(passkey.trim());
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Administrator Verification"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl border border-white/10 bg-[#12151C] p-6 text-[#ECEDF0]"
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#181C26] border border-white/10 text-[#2563EB]">
              <FaShieldAlt size={18} />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-[#ECEDF0]">
                Administrator Access
              </h2>
              <p className="text-xs text-[#6E7482]">
                Signed in as {currentUser?.name || 'Guest'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playCyberClick();
              onClose();
            }}
            aria-label="Close administrator modal"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#181C26] text-[#A1A7B3] hover:text-[#ECEDF0] cursor-pointer"
          >
            <FaTimes size={14} />
          </button>
        </div>

        <p className="mt-4 rounded-lg border border-white/[0.08] bg-[#0B0D11] px-3.5 py-2.5 text-xs text-[#A1A7B3]">
          {statusNote}
        </p>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#0B0D11] p-5 text-center">
            <span className="text-xs font-medium text-[#A1A7B3] mb-3">
              Active Session Verification
            </span>

            <button
              type="button"
              onMouseDown={startBiometricHold}
              onMouseUp={stopBiometricHold}
              onMouseLeave={stopBiometricHold}
              onTouchStart={startBiometricHold}
              onTouchEnd={stopBiometricHold}
              aria-label="Hold to verify admin session"
              className={`relative flex h-20 w-20 cursor-pointer items-center justify-center rounded-full border-2 transition-colors select-none ${
                isScanning
                  ? 'border-[#2563EB] bg-[#2563EB]/15'
                  : 'border-white/15 bg-[#12151C] hover:border-white/30'
              }`}
            >
              <FaFingerprint size={36} className={isScanning ? 'text-[#2563EB]' : 'text-[#A1A7B3]'} />
            </button>

            <span className="mt-3 text-xs text-[#6E7482] tabular-nums">
              {isScanning ? `Verifying: ${scanProgress}%` : 'Hold to verify current session'}
            </span>
          </div>

          <form
            onSubmit={submitPasskey}
            className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#0B0D11] p-5 text-left"
          >
            <div>
              <span className="block text-xs font-medium text-[#A1A7B3] mb-2">
                Admin Credentials
              </span>
              {!currentUser?.email && (
                <div className="mb-2">
                  <input
                    type="email"
                    placeholder="Admin Email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    className="w-full rounded-lg bg-[#12151C] border border-white/10 px-3 py-2 text-xs text-[#ECEDF0] placeholder-[#6E7482] focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              )}
              <div className="relative">
                <input
                  type="password"
                  placeholder="Enter admin password"
                  value={passkey}
                  onChange={(e) => setPasskey(e.target.value)}
                  className="w-full rounded-lg bg-[#12151C] border border-white/10 px-3 py-2 pr-8 text-xs text-[#ECEDF0] placeholder-[#6E7482] focus:border-[#2563EB] focus:outline-none"
                />
                <FaKey className="absolute right-3 top-2.5 text-[#6E7482] text-xs" />
              </div>
            </div>

            <button
              type="submit"
              disabled={isAuthenticating || !passkey.trim()}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] py-2.5 text-xs font-semibold text-[#F8FAFC] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <FaLock size={11} /> Verify and Enter
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
