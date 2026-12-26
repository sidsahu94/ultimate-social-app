// frontend/src/pages/auth/ForgotPassword.jsx
import React, { useState } from 'react';
import API from '../../services/api';
import { Link, useNavigate } from 'react-router-dom';
import { useToast } from '../../components/ui/ToastProvider';
import { FaArrowLeft, FaEnvelope } from 'react-icons/fa';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const { add } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await API.post('/auth/request-reset', { email });
      add('OTP sent to your email', { type: 'success' });
      navigate('/reset-password', { state: { email } });
    } catch (err) {
      add(err.userMessage || 'Failed to send OTP', { type: 'error' });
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

        <h1 className="text-3xl font-semibold font-display tracking-tight mb-2 text-[#EFE7DC]">Forgot Password</h1>
        <p className="text-[#9E968E] text-sm mb-8">Enter your email to receive a reset verification code.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="relative">
            <FaEnvelope className="absolute left-4 top-4 text-[#9E968E]" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full pl-12 pr-4 py-3.5 bg-[#141013] border border-[#C9CED6]/15 rounded outline-none focus:border-[#C9957A] focus:ring-1 focus:ring-[#C9957A] text-[#EFE7DC] placeholder-[#9E968E] text-sm transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 rounded bg-[#C9957A] hover:bg-[#D6A68D] text-[#140F12] font-semibold transition-colors text-sm cursor-pointer disabled:opacity-70"
          >
            {loading ? 'Sending...' : 'Send Reset Code'}
          </button>
        </form>
      </div>
    </div>
  );
}
