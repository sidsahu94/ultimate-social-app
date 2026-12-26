// frontend/src/pages/auth/ResetPassword.jsx
import React, { useState } from 'react';
import API from '../../services/api';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useToast } from '../../components/ui/ToastProvider';
import { FaLock, FaKey, FaArrowLeft } from 'react-icons/fa';

export default function ResetPassword() {
  const { state } = useLocation();
  const [form, setForm] = useState({ email: state?.email || '', otp: '', newPassword: '' });
  const [loading, setLoading] = useState(false);
  const { add } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await API.post('/auth/reset-password', form);
      add('Password reset successful. Please sign in.', { type: 'success' });
      navigate('/login');
    } catch (err) {
      add(err.userMessage || 'Failed to reset password', { type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0A0C] p-4 font-sans text-[#EFE7DC]">
      <div className="w-full max-w-md bg-[#1A1518] p-8 md:p-10 rounded border border-[#C9CED6]/15">
        <Link to="/login" className="inline-flex items-center gap-2 text-[#9E968E] hover:text-[#C9957A] mb-6 text-sm font-medium transition-colors">
          <FaArrowLeft /> Back to Sign In
        </Link>

        <h1 className="text-3xl font-semibold font-display tracking-tight mb-2 text-[#EFE7DC]">Reset Password</h1>
        <p className="text-[#9E968E] text-sm mb-8">Enter the verification code sent to your email.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <input
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="Email Address"
            className="w-full px-4 py-3.5 bg-[#141013] border border-[#C9CED6]/15 rounded outline-none focus:border-[#C9957A] focus:ring-1 focus:ring-[#C9957A] text-[#EFE7DC] placeholder-[#9E968E] text-sm transition-colors"
          />
          <div className="relative">
            <FaKey className="absolute left-4 top-4 text-[#9E968E]" />
            <input
              type="text"
              required
              value={form.otp}
              onChange={(e) => setForm({ ...form, otp: e.target.value })}
              placeholder="OTP Code"
              className="w-full pl-12 pr-4 py-3.5 bg-[#141013] border border-[#C9CED6]/15 rounded outline-none focus:border-[#C9957A] focus:ring-1 focus:ring-[#C9957A] text-[#EFE7DC] placeholder-[#9E968E] text-sm transition-colors"
            />
          </div>
          <div className="relative">
            <FaLock className="absolute left-4 top-4 text-[#9E968E]" />
            <input
              type="password"
              required
              value={form.newPassword}
              onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
              placeholder="New Password"
              className="w-full pl-12 pr-4 py-3.5 bg-[#141013] border border-[#C9CED6]/15 rounded outline-none focus:border-[#C9957A] focus:ring-1 focus:ring-[#C9957A] text-[#EFE7DC] placeholder-[#9E968E] text-sm transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded bg-[#C9957A] hover:bg-[#D6A68D] text-[#140F12] font-semibold transition-colors text-sm cursor-pointer disabled:opacity-70"
          >
            {loading ? 'Processing...' : 'Reset Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
