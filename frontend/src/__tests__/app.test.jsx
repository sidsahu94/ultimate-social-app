import React from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from '../contexts/ThemeProvider';
import { ToastProvider } from '../components/ui/ToastProvider';
import CookieConsentBanner from '../components/common/CookieConsentBanner';
import LegalPages from '../pages/legal/LegalPages';
import Onboarding from '../pages/intro/Onboarding';
import { PageSkeleton } from '../components/common/Skeleton';

describe('SocialVerse UI & Compliance Components', () => {
  beforeEach(() => {
    if (!globalThis.localStorage || typeof globalThis.localStorage.clear !== 'function') {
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
    globalThis.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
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

  it('renders Onboarding asymmetric preview with TOS and Privacy links', () => {
    render(
      <MemoryRouter>
        <ThemeProvider>
          <Onboarding />
        </ThemeProvider>
      </MemoryRouter>
    );
    expect(screen.getByText(/Live App Preview/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Direct Chat/i }));
    expect(screen.getByText(/Design Editors Group/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Terms of Service/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Privacy Policy/i })).toBeInTheDocument();
  });

  it('renders PageSkeleton loading blocks', () => {
    const { container } = render(<PageSkeleton count={2} />);
    expect(container.querySelectorAll('.animate-pulse').length).toBe(2);
  });
});
