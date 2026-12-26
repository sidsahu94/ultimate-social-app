// frontend/src/pages/auth/Register.jsx
import React, { useState, useEffect } from 'react';
import API from '../../services/api';
import { useNavigate, Link } from 'react-router-dom';
import Spinner from '../../components/common/Spinner';
import { useToast } from '../../components/ui/ToastProvider';
import GoogleLoginButton from '../../components/auth/GoogleLoginButton';
import { motion } from 'framer-motion';
import AppIcon from '../../components/ui/AppIcon';
import { FaUser, FaAt, FaEnvelope, FaLock, FaEye, FaEyeSlash, FaCheckCircle, FaTimesCircle } from 'react-icons/fa';

export default function Register() {
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '', dateOfBirth: '' });
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);

  // Username live availability
  const [usernameStatus, setUsernameStatus] = useState(null); // 'checking' | 'available' | 'taken' | 'too_short' | null
  const [usernameMessage, setUsernameMessage] = useState('');

  // Password strength
  const [strengthScore, setStrengthScore] = useState(0);

  const { add: addToast } = useToast();
  const nav = useNavigate();

  // Debounced Username Availability Checker
  useEffect(() => {
    const raw = form.username.trim().toLowerCase();
    if (!raw) {
      setUsernameStatus(null);
      setUsernameMessage('');
      return;
    }

    if (raw.length < 3) {
      setUsernameStatus('too_short');
      setUsernameMessage('At least 3 characters');
      return;
    }

    setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const res = await API.get(`/auth/check-username?username=${encodeURIComponent(raw)}`);
        if (res.data?.available) {
          setUsernameStatus('available');
          setUsernameMessage(`@${raw} is available!`);
        } else {
          setUsernameStatus('taken');
          setUsernameMessage(`@${raw} is already taken`);
        }
      } catch (err) {
        setUsernameStatus(null);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [form.username]);

  // Compute Password Strength
  useEffect(() => {
    const pass = form.password;
    let score = 0;
    if (pass.length >= 8) score += 1;
    if (/[A-Z]/.test(pass)) score += 1;
    if (/[0-9]/.test(pass)) score += 1;
    if (/[^A-Za-z0-9]/.test(pass)) score += 1;
    setStrengthScore(score);
  }, [form.password]);

  const submit = async (e) => {
    e.preventDefault();
    if (!agreeTerms) {
      addToast('Please accept the Terms of Service to proceed', { type: 'error' });
      return;
    }
    if (usernameStatus === 'taken') {
      addToast('Please choose an available username', { type: 'error' });
      return;
    }

    setLoading(true);
    try {
      await API.post('/auth/register', form);
      addToast('Account created! Please verify your email.', { type: 'success' });
      nav('/verify-account', { state: { email: form.email } });
    } catch (err) {
      addToast(err.response?.data?.message || 'Registration failed', { type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const strengthLabels = ['Weak', 'Fair', 'Good', 'Strong'];
  const strengthColors = ['bg-red-500', 'bg-amber-500', 'bg-blue-500', 'bg-emerald-500'];

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0A0C] px-4 py-8 font-sans text-[#EFE7DC]">
      <div className="w-full max-w-md bg-[#1A1518] border border-[#C9CED6]/15 rounded p-7 md:p-9">
        <div className="text-center mb-6">
          <div className="inline-flex justify-center mb-3">
            <AppIcon size={60} />
          </div>
          <h1 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-[#EFE7DC]">
            Join SocialVerse
          </h1>
          <p className="text-xs text-[#C9957A] font-mono mt-1 font-medium">
            SocialVerse Editorial Network
          </p>
        </div>

        <div className="space-y-4">
          <GoogleLoginButton />

          <div className="relative flex items-center py-0.5">
            <div className="flex-grow border-t border-[#C9CED6]/15"></div>
            <span className="flex-shrink-0 mx-3 text-[#9E968E] text-[11px] font-medium">
              Or register with email
            </span>
            <div className="flex-grow border-t border-[#C9CED6]/15"></div>
          </div>

          <form onSubmit={submit} className="space-y-3.5">
            {/* Full Name */}
            <div className="relative group">
              <FaUser className="absolute left-4 top-3.5 text-[#9E968E] group-focus-within:text-[#C9957A] transition-colors" />
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full Name"
                required
                className="w-full bg-[#141013] border border-[#C9CED6]/15 rounded pl-11 pr-4 py-3 focus:outline-none focus:border-[#C9957A] text-[#EFE7DC] transition-colors placeholder-[#9E968E] text-sm"
              />
            </div>

            {/* Username with Live Availability Indicator */}
            <div className="relative group">
              <FaAt className="absolute left-4 top-3.5 text-[#9E968E] group-focus-within:text-[#C9957A] transition-colors" />
              <input
                type="text"
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value.toLowerCase().replace(/[^a-z0-9_.]/g, '') })
                }
                placeholder="Unique Username"
                required
                className={`w-full bg-[#141013] border rounded pl-11 pr-10 py-3 focus:outline-none transition-colors placeholder-[#9E968E] text-sm ${
                  usernameStatus === 'available'
                    ? 'border-[#23827A] focus:border-[#23827A]'
                    : usernameStatus === 'taken'
                    ? 'border-[#8B1E2B] focus:border-[#8B1E2B]'
                    : 'border-[#C9CED6]/15 focus:border-[#C9957A]'
                }`}
              />
              <div className="absolute right-3.5 top-3.5">
                {usernameStatus === 'checking' && <Spinner className="w-4 h-4 text-[#1E3F66]" />}
                {usernameStatus === 'available' && <FaCheckCircle className="text-emerald-400" size={16} />}
                {usernameStatus === 'taken' && <FaTimesCircle className="text-red-400" size={16} />}
              </div>
            </div>
            {usernameMessage && (
              <p
                className={`text-[11px] px-1 font-medium ${
                  usernameStatus === 'available' ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {usernameMessage}
              </p>
            )}

            {/* Email Address */}
            <div className="relative group">
              <FaEnvelope className="absolute left-4 top-3.5 text-[#9E968E] group-focus-within:text-[#C9957A] transition-colors" />
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="Email Address"
                required
                className="w-full bg-[#141013] border border-[#C9CED6]/15 rounded pl-11 pr-4 py-3 focus:outline-none focus:border-[#C9957A] text-[#EFE7DC] transition-colors placeholder-[#9E968E] text-sm"
              />
            </div>

            {/* Date of Birth (Age Verification 13+) */}
            <div className="relative group">
              <label htmlFor="reg-dob" className="block text-[11px] font-medium text-[#C9CED6] mb-1 px-1">
                Date of birth (13+ required)
              </label>
              <input
                id="reg-dob"
                type="date"
                max={new Date(new Date().setFullYear(new Date().getFullYear() - 13)).toISOString().split('T')[0]}
                value={form.dateOfBirth}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                className="w-full bg-[#141013] border border-[#C9CED6]/15 rounded px-4 py-2.5 focus:outline-none focus:border-[#C9957A] text-[#EFE7DC] transition-colors text-sm"
              />
            </div>

            {/* Password */}
            <div className="relative group">
              <FaLock className="absolute left-4 top-3.5 text-[#9E968E] group-focus-within:text-[#C9957A] transition-colors" />
              <input
                type={showPass ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Password (Min 8 chars, 1 uppercase, 1 number)"
                required
                className="w-full bg-[#141013] border border-[#C9CED6]/15 rounded pl-11 pr-11 py-3 focus:outline-none focus:border-[#C9957A] text-[#EFE7DC] transition-colors placeholder-[#9E968E] text-sm"
              />
              <button
                type="button"
                aria-label={showPass ? 'Hide password' : 'Show password'}
                onClick={() => setShowPass(!showPass)}
                className="absolute right-3.5 top-3.5 text-[#9E968E] hover:text-[#C9957A] transition-colors cursor-pointer"
              >
                {showPass ? <FaEyeSlash size={16} /> : <FaEye size={16} />}
              </button>
            </div>

            {/* Password Strength Meter */}
            {form.password && (
              <div className="space-y-1 px-1">
                <div className="flex justify-between items-center text-[11px] text-[#9E968E]">
                  <span>Password Strength</span>
                  <span className="font-semibold">{strengthLabels[strengthScore - 1] || 'Weak'}</span>
                </div>
                <div className="flex gap-1 h-1.5 w-full bg-[#EFE7DC]/10 rounded-full overflow-hidden">
                  {[1, 2, 3, 4].map((level) => (
                    <div
                      key={level}
                      className={`h-full flex-1 transition-colors duration-300 ${
                        level <= strengthScore ? strengthColors[strengthScore - 1] : 'bg-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Terms and Conditions Checkbox */}
            <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="mt-0.5 rounded border-[#C9CED6]/25 text-[#C9957A] focus:ring-0 bg-[#141013]"
              />
              <span className="text-[11px] text-[#9E968E] leading-tight">
                I agree to the SocialVerse{' '}
                <Link to="/terms" className="text-[#C9957A] hover:underline">
                  Terms of Service
                </Link>
                ,{' '}
                <Link to="/guidelines" className="text-[#C9957A] hover:underline">
                  Community Guidelines
                </Link>
                , and{' '}
                <Link to="/privacy" className="text-[#C9957A] hover:underline">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={loading || (usernameStatus && usernameStatus !== 'available') || !agreeTerms}
              className="w-full py-3.5 px-6 rounded bg-[#C9957A] hover:bg-[#D6A68D] text-[#140F12] font-semibold transition-colors flex items-center justify-center gap-2 text-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              <span>{loading ? <Spinner className="border-current" /> : 'Create SocialVerse Account'}</span>
            </button>
          </form>

          <div className="text-center text-sm text-[#9E968E] pt-1">
            Already have an account?{' '}
            <Link to="/login" className="text-[#C9957A] font-semibold hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
