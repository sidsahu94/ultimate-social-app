// frontend/src/pages/auth/VerifyAccount.jsx
import React, { useState, useEffect, useRef } from 'react';
import API from '../../services/api';
import { useLocation, useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useToast } from '../../components/ui/ToastProvider';
import { useDispatch } from 'react-redux';
import { setUser } from '../../redux/slices/authSlice';
import { FaKey, FaShieldAlt } from 'react-icons/fa';
import { motion } from 'framer-motion';

export default function VerifyAccount() {
  const { state } = useLocation();
  const [searchParams] = useSearchParams();
  const { add } = useToast();
  const navigate = useNavigate();
  const dispatch = useDispatch();

  // Get email/code from URL (Magic Link) or Navigation State (Manual Entry)
  const email = searchParams.get('email') || state?.email;
  const urlCode = searchParams.get('code');
  const isLogin = state?.isLogin;

  const [otp, setOtp] = useState(urlCode || '');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleResendOtp = async () => {
    if (!email || resending || cooldown > 0) return;
    setResending(true);
    try {
      const res = await API.post('/auth/resend-otp', { email });
      add(res.data?.message || 'Verification code sent!', { type: 'success' });
      setCooldown(60);
    } catch (err) {
      add(err.response?.data?.message || 'Could not resend code right now', { type: 'error' });
    } finally {
      setResending(false);
    }
  };

  const verifyRef = useRef(null);

  // Auto-submit if opened via Magic Link
  useEffect(() => {
    if (urlCode && urlCode.length === 6 && email) {
        setOtp(urlCode);
        verifyRef.current?.(null, urlCode); // Auto trigger
    }
  }, [urlCode, email]);

  const handleVerify = async (e, codeOverride) => {
    e?.preventDefault();
    const codeToSubmit = codeOverride || otp;
    
    if (!codeToSubmit || codeToSubmit.length !== 6) {
        return add("Please enter a 6-digit code", { type: "info" });
    }
    
    setLoading(true);
    try {
      const res = await API.post('/auth/verify-otp', { email, otp: codeToSubmit });
      
      // Handle the response (unified format)
      const payload = res.data.data || res.data;
      const { token, user } = payload;
      
      if (!token || !user) throw new Error("Invalid response from server");

      // 1. Store Session (refresh token kept strictly in HttpOnly cookie)
      localStorage.setItem('token', token);
      localStorage.removeItem('refreshToken');
      localStorage.setItem('meId', user._id);
      
      // 2. Update Redux State
      dispatch(setUser(user));
      
      add(isLogin ? 'Welcome back!' : 'Account verified! Welcome.', { type: 'success' });
      
      // 3. Smooth Redirect to Home
      setTimeout(() => {
          navigate('/', { replace: true }); 
      }, 300);
      
    } catch (err) {
      console.error("Verification error:", err);
      const msg = err.response?.data?.message || 'Verification failed';
      add(msg, { type: 'error' });
    } finally {
      setLoading(false);
    }
  };
  verifyRef.current = handleVerify;

  if (!email) {
      return (
          <div className="min-h-screen flex items-center justify-center bg-[#0D0A0C] text-center p-4">
              <div className="bg-[#1A1518] border border-[#C9CED6]/15 rounded p-8 max-w-sm">
                  <p className="text-[#C9CED6] mb-4">No email provided. Session expired.</p>
                  <Link to="/login" className="btn-primary">Go to Sign In</Link>
              </div>
          </div>
      );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0A0C] p-4 font-sans text-[#EFE7DC]">
      <div className="relative z-10 w-full max-w-md bg-[#1A1518] border border-[#C9CED6]/15 rounded p-8 md:p-10 text-center">
        <div className="mb-8">
            <div className="inline-flex p-4 rounded bg-[#141013] border border-[#C9957A]/30 text-[#C9957A] mb-4">
                <FaShieldAlt size={32} />
            </div>
            <h1 className="text-3xl font-semibold font-display tracking-tight text-[#EFE7DC]">
                {isLogin ? "Two-Factor Auth" : "Verify Account"}
            </h1>
            <p className="text-[#9E968E] text-sm mt-2">
                Enter the 6-digit code sent to <br/>
                <span className="font-semibold text-[#C9957A]">{email}</span>
            </p>
        </div>

        <form onSubmit={(e) => handleVerify(e)} className="space-y-6">
          <div className="relative group">
            <FaKey className="absolute left-4 top-1/2 -translate-y-1/2 text-[#9E968E] group-focus-within:text-[#C9957A] transition-colors" />
            <input
              type="text"
              inputMode="numeric"
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="000000"
              className="w-full bg-[#141013] border border-[#C9CED6]/15 rounded pl-12 pr-4 py-4 text-center font-mono text-2xl tracking-[0.35em] font-semibold text-[#EFE7DC] focus:outline-none focus:border-[#C9957A] focus:ring-1 focus:ring-[#C9957A] transition-colors"
              maxLength={6}
              autoFocus
              autoComplete="one-time-code"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded bg-[#C9957A] hover:bg-[#D6A68D] text-[#140F12] font-semibold transition-colors text-base flex justify-center items-center cursor-pointer disabled:opacity-70"
          >
            {loading ? <div className="w-5 h-5 border-2 border-[#140F12]/30 border-t-[#140F12] rounded-full animate-spin" /> : 'Verify Code'}
          </button>
        </form>

        <div className="mt-6 flex flex-col items-center gap-3 text-center">
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resending || cooldown > 0}
              className="text-xs font-semibold text-[#C9957A] hover:text-[#EFE7DC] disabled:text-[#9E968E]/50 transition-colors cursor-pointer"
            >
              {resending
                ? 'Sending new code...'
                : cooldown > 0
                  ? `Resend Code in ${cooldown}s`
                  : "Didn't receive the code? Resend OTP"}
            </button>
            <Link to="/login" className="text-xs font-semibold text-[#9E968E] hover:text-[#EFE7DC] transition-colors">
                Back to Sign In
            </Link>
        </div>
      </div>
    </div>
  );
}