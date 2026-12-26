// frontend/src/services/api.js
import axios from 'axios';
import { updateSocketAuth } from './socket';

// Use environment variable or fallback to /api/v1
const API_URL = import.meta.env.VITE_API_URL || '/api/v1';

const getOrCreateDeviceId = () => {
  try {
    let id = localStorage.getItem('sv_device_id');
    if (!id) {
      id = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
        ? crypto.randomUUID()
        : `sv_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem('sv_device_id', id);
    }
    return id;
  } catch (_) {
    return '';
  }
};

const API = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // Crucial: Allows sending/receiving HTTP-Only Cookies
});

// --- REQUEST INTERCEPTOR ---
// Attaches the short-lived Access Token & persistent Device ID and sanitizes loop keys
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    const deviceId = getOrCreateDeviceId();
    if (deviceId) {
      config.headers['X-Device-Id'] = deviceId;
    }

    // Automatically strip continuous loop suffixes (_loop_\d+_\d+) so backend always gets pure ObjectIds
    if (config.url && config.url.includes('_loop_')) {
      config.url = config.url.replace(/_loop_[^/?#&]+/g, '');
    }
    if (config.params) {
      for (const key of Object.keys(config.params)) {
        if (typeof config.params[key] === 'string' && config.params[key].includes('_loop_')) {
          config.params[key] = config.params[key].replace(/_loop_[^/?#&]+/g, '');
        }
      }
    }
    // Allow browser / XMLHttpRequest to automatically set multipart/form-data boundary for FormData
    if (config.data instanceof FormData) {
      if (config.headers) {
        delete config.headers['Content-Type'];
        if (typeof config.headers.delete === 'function') {
          config.headers.delete('Content-Type');
        }
      }
    }

    if (config.data && typeof config.data === 'object' && !(config.data instanceof FormData)) {
      for (const key of Object.keys(config.data)) {
        if (typeof config.data[key] === 'string' && config.data[key].includes('_loop_')) {
          config.data[key] = config.data[key].replace(/_loop_[^/?#&]+/g, '');
        }
      }
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// --- RESPONSE INTERCEPTOR ---
// Handles Token Refresh and Error Queueing
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

API.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // --- AUTOMATIC TRANSIENT ERROR RETRY (Idempotent GET/HEAD only - prevents duplicate mutations) ---
    const method = (originalRequest?.method || 'get').toLowerCase();
    const isIdempotentMethod = method === 'get' || method === 'head';
    const isTransient = isIdempotentMethod && (!error.response || (error.response.status >= 502 && error.response.status <= 504));
    const isAuthRoute = originalRequest?.url && (
      originalRequest.url.includes('/auth/login') ||
      originalRequest.url.includes('/auth/refresh')
    );

    if (originalRequest && isTransient && !isAuthRoute && (!originalRequest._retryCount || originalRequest._retryCount < 2)) {
      originalRequest._retryCount = (originalRequest._retryCount || 0) + 1;
      const backoffDelay = originalRequest._retryCount * 1200; // 1.2s, 2.4s progressive delay
      await new Promise((resolve) => setTimeout(resolve, backoffDelay));
      return API(originalRequest);
    }

    // Global 5xx Error Handling (Debounced, never misleads users about automatic mutation retries)
    if (error.response?.status >= 500) {
      const now = Date.now();
      const method = (originalRequest?.method || 'get').toLowerCase();
      if (typeof window !== 'undefined' && method !== 'get' && (!window._lastApiErrorTime || now - window._lastApiErrorTime > 15000)) {
        window._lastApiErrorTime = now;
        window.dispatchEvent(
          new CustomEvent('api:error', {
            detail: 'Something went wrong on our server. Please try again.',
          })
        );
      }
    }

    // Prevent infinite loops on auth routes
    if (
      originalRequest.url.includes('/auth/login') ||
      originalRequest.url.includes('/auth/refresh') ||
      originalRequest.url.includes('/auth/2fa/totp/challenge') ||
      originalRequest.url.includes('/auth/verify-otp')
    ) {
      return Promise.reject(error);
    }

    // Handle 401 Unauthorized (Access Token Expired)
    if (error.response?.status === 401 && !originalRequest._retry) {
      if (isRefreshing) {
        // If already refreshing, queue this request
        return new Promise(function (resolve, reject) {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers['Authorization'] = 'Bearer ' + token;
            return API(originalRequest);
          })
          .catch((err) => {
            return Promise.reject(err);
          });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Attempt refresh strictly using the HttpOnly cookie (never store refreshToken in localStorage)
        const { data } = await axios.post(
          `${API_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        );

        // Backend returns the new Access Token
        const payload = data.data || data;
        const newToken = payload.token;

        if (!newToken) throw new Error('Invalid refresh response');

        // Update Local Storage with new short-lived Access Token
        localStorage.setItem('token', newToken);
        localStorage.removeItem('refreshToken');

        // Update default headers & live Socket.IO auth for future requests
        API.defaults.headers.common['Authorization'] = 'Bearer ' + newToken;
        originalRequest.headers['Authorization'] = 'Bearer ' + newToken;
        updateSocketAuth(newToken);

        // Process the queue of failed requests
        processQueue(null, newToken);

        // Retry the original request
        return API(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);

        const refreshStatus = refreshError?.response?.status;
        // Only force logout on a real 401/403 from /auth/refresh - never on 429, 5xx cold-starts, or offline errors
        if (refreshStatus === 401 || refreshStatus === 403) {
          localStorage.removeItem('token');
          localStorage.removeItem('refreshToken');
          localStorage.removeItem('meId');
          window.dispatchEvent(new Event('auth:logout'));
        }

        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default API;