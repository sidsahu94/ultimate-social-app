import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { ThemeProvider } from '../contexts/ThemeProvider';
import { ToastProvider } from '../components/ui/ToastProvider';
import CookieConsentBanner from '../components/common/CookieConsentBanner';
import LegalPages from '../pages/legal/LegalPages';
import Onboarding from '../pages/intro/Onboarding';
import ProtectedRoute from '../components/common/ProtectedRoute';
import ErrorBoundary from '../components/common/ErrorBoundary';
import { PageSkeleton } from '../components/common/Skeleton';
import AiAvatar from '../pages/profile/AiAvatar';
import MainLayout from '../components/layouts/MainLayout';
import NewsPage from '../pages/apps/NewsPage';
import API from '../services/api';
import authReducer, { logout } from '../redux/slices/authSlice';
import notificationReducer, {
  setUnreadCount,
  incrementUnread,
  decrementUnread,
  clearUnread,
} from '../redux/slices/notificationSlice';

vi.hoisted(() => {
  if (!globalThis.localStorage || typeof globalThis.localStorage.getItem !== 'function') {
    const store = new Map();
    const memStorage = {
      getItem: (k) => (store.has(String(k)) ? store.get(String(k)) : null),
      setItem: (k, v) => { store.set(String(k), String(v)); },
      removeItem: (k) => { store.delete(String(k)); },
      clear: () => { store.clear(); },
    };
    Object.defineProperty(globalThis, 'localStorage', { value: memStorage, configurable: true, writable: true });
    if (typeof window !== 'undefined') {
      Object.defineProperty(window, 'localStorage', { value: memStorage, configurable: true, writable: true });
    }
  }
});

describe('SocialVerse UI, Compliance & State Management', () => {
  beforeEach(() => {
    if (!globalThis.localStorage || typeof globalThis.localStorage.clear !== 'function') {
      const store = new Map();
      const memStorage = {
        getItem: (k) => (store.has(String(k)) ? store.get(String(k)) : null),
        setItem: (k, v) => {
          store.set(String(k), String(v));
        },
        removeItem: (k) => {
          store.delete(String(k));
        },
        clear: () => {
          store.clear();
        },
      };
      Object.defineProperty(globalThis, 'localStorage', { value: memStorage, configurable: true, writable: true });
      if (typeof window !== 'undefined') {
        Object.defineProperty(window, 'localStorage', { value: memStorage, configurable: true, writable: true });
      }
    }
    globalThis.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('renders CookieConsentBanner until choice is saved', () => {
    render(
      <MemoryRouter>
        <CookieConsentBanner />
      </MemoryRouter>
    );
    expect(screen.getByRole('region', { name: /cookie/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /essential only/i }));
    expect(screen.queryByRole('region', { name: /cookie/i })).not.toBeInTheDocument();
    expect(localStorage.getItem('socialverse_cookie_consent_v1')).toContain('essential');
  });

  it('renders LegalPages routes (/privacy and /terms) with navigation links', () => {
    render(
      <MemoryRouter initialEntries={['/privacy']}>
        <ToastProvider>
          <Routes>
            <Route path="/privacy" element={<LegalPages />} />
            <Route path="/terms" element={<LegalPages />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: /Privacy Policy/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Terms of Service/i })).toHaveAttribute('href', '/terms');
  });

  it('renders Onboarding asymmetric preview with TOS and Privacy links', async () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <Onboarding />
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/Live App Preview/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Direct Desk/i }));
    expect(await screen.findByText(/Design Editors Circle/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Terms of Service/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Privacy Policy/i })).toBeInTheDocument();
  });

  it('renders PageSkeleton loading blocks', () => {
    const { container } = render(<PageSkeleton count={2} />);
    expect(container.querySelectorAll('.animate-pulse').length).toBe(2);
  });

  it('redirects unauthenticated users from ProtectedRoute to /login and renders when authenticated', () => {
    const unauthStore = configureStore({
      reducer: { auth: authReducer },
      preloadedState: { auth: { user: null, loading: false, checkingAuth: false, isLoading: false, error: null } },
    });

    const { unmount } = render(
      <Provider store={unauthStore}>
        <MemoryRouter initialEntries={['/saved']}>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route
              path="/saved"
              element={
                <ProtectedRoute>
                  <div>Protected Content</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    unmount();

    const authStore = configureStore({
      reducer: { auth: authReducer },
      preloadedState: { auth: { user: { _id: 'u1', name: 'Ada' }, loading: false, checkingAuth: false, isLoading: false, error: null } },
    });

    render(
      <Provider store={authStore}>
        <MemoryRouter initialEntries={['/saved']}>
          <Routes>
            <Route
              path="/saved"
              element={
                <ProtectedRoute>
                  <div>Protected Content</div>
                </ProtectedRoute>
              }
            />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByText('Protected Content')).toBeInTheDocument();
  });

  it('captures component errors inside ErrorBoundary fallback UI', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = () => {
      throw new Error('Render test boom');
    };
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>
    );
    expect(screen.getByText(/Something went wrong/i)).toBeInTheDocument();
    expect(screen.getByText(/Render test boom/i)).toBeInTheDocument();
  });

  it('tracks notification unread count transitions consistently in notificationSlice', () => {
    let state = notificationReducer(undefined, { type: '@@INIT' });
    expect(state.unreadCount).toBe(0);
    state = notificationReducer(state, setUnreadCount(4));
    expect(state.unreadCount).toBe(4);
    state = notificationReducer(state, incrementUnread());
    expect(state.unreadCount).toBe(5);
    state = notificationReducer(state, decrementUnread());
    expect(state.unreadCount).toBe(4);
    state = notificationReducer(state, clearUnread());
    expect(state.unreadCount).toBe(0);
    state = notificationReducer(state, decrementUnread());
    expect(state.unreadCount).toBe(0);
  });

  it('preserves UI preferences while clearing auth keys on logout', () => {
    localStorage.setItem('token', 'jwt_tok');
    localStorage.setItem('meId', 'u_123');
    localStorage.setItem('socialverse_theme_mode', 'dark');
    localStorage.setItem('hasSeenOnboarding', 'true');

    const next = authReducer({ user: { _id: 'u_123' }, loading: false, isLoading: false, checkingAuth: false, error: null }, logout());
    expect(next.user).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
    expect(localStorage.getItem('meId')).toBeNull();
    expect(localStorage.getItem('socialverse_theme_mode')).toBe('dark');
    expect(localStorage.getItem('hasSeenOnboarding')).toBe('true');
  });

  it('renders honest Portrait Avatar Studio copy without fake Neural Synthesis claims', () => {
    render(<AiAvatar />);
    expect(screen.getByRole('heading', { name: /Portrait Avatar Studio/i })).toBeInTheDocument();
    expect(screen.queryByText(/Neural Synthesis/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Aurora Noir/i)).not.toBeInTheDocument();
  });

  it('skips RightSidebar and HeaderTopBar on unauthenticated root route in MainLayout', () => {
    const unauthStore = configureStore({
      reducer: { auth: authReducer },
      preloadedState: { auth: { user: null, loading: false, checkingAuth: false, isLoading: false, error: null } },
    });
    render(
      <Provider store={unauthStore}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route element={<MainLayout />}>
              <Route path="/" element={<div>Root Redirect Stub</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByText('Root Redirect Stub')).toBeInTheDocument();
    expect(screen.queryByText(/Trending Now/i)).not.toBeInTheDocument();
  });

  it('displays explicit fallback notice on NewsPage when x-data-source is fallback', async () => {
    vi.spyOn(API, 'get').mockResolvedValueOnce({
      headers: { 'x-data-source': 'fallback' },
      data: [
        {
          title: 'Sample Editorial Wire',
          link: 'https://example.com/wire',
          source: 'SampleWire',
          description: 'Fallback headline description',
        },
      ],
    });
    render(<NewsPage />);
    expect(await screen.findByText(/sample editorial headlines/i)).toBeInTheDocument();
    expect(screen.getByText('Sample Editorial Wire')).toBeInTheDocument();
  });
});
