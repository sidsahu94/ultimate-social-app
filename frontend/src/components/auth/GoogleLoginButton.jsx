// frontend/src/components/auth/GoogleLoginButton.jsx
import React from 'react';
import { GoogleOAuthProvider, useGoogleLogin } from '@react-oauth/google';
import { FaGoogle } from 'react-icons/fa';
import { useDispatch } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { setUser } from '../../redux/slices/authSlice';
import API from '../../services/api';
import { useToast } from '../ui/ToastProvider';

function GoogleLoginInner() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { add: addToast } = useToast();

  const login = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      try {
        const res = await API.post('/auth/google-login', {
          token: tokenResponse.access_token,
        });

        const payload = res.data.data || res.data;
        const { token, user } = payload;

        if (!user || !user._id) {
          throw new Error('Invalid user data received');
        }

        localStorage.setItem('token', token);
        localStorage.removeItem('refreshToken');
        localStorage.setItem('meId', user._id);

        dispatch(setUser(user));
        addToast(`Welcome back, ${user.name}!`, { type: 'success' });
        navigate('/', { replace: true });
      } catch (error) {
        console.error('Google Login Error', error);
        addToast('Login failed. Please try again.', { type: 'error' });
      }
    },
    onError: () => {
      addToast('Google popup closed or failed.', { type: 'error' });
    },
  });

  return (
    <button
      type="button"
      onClick={() => login()}
      className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-lg bg-[#1A1518] hover:bg-[#231C20] text-[#ECEDF0] transition-colors border border-white/10 hover:border-white/25 cursor-pointer"
    >
      <FaGoogle className="text-[#B8914B]" />
      <span className="font-semibold text-sm tracking-wide text-[#CBD5E1]">Continue with Google</span>
    </button>
  );
}

export default function GoogleLoginButton() {
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  const { add: addToast } = useToast();

  if (!clientId) {
    return (
      <button
        type="button"
        onClick={() => addToast('Google Sign-In is not configured for this environment.', { type: 'info' })}
        className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-lg bg-[#1A1518] text-[#8B92A3] border border-white/10 cursor-not-allowed"
      >
        <FaGoogle />
        <span className="font-semibold text-sm tracking-wide">Continue with Google</span>
      </button>
    );
  }

  return (
    <GoogleOAuthProvider clientId={clientId}>
      <GoogleLoginInner />
    </GoogleOAuthProvider>
  );
}
