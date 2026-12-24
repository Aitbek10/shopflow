import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { tokenStore } from '../api/tokenStore';
import { reloadLang } from '../i18n/store';
import { reloadTheme } from '../lib/theme';

// jsdom gaps
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  });
}
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
if (!window.requestAnimationFrame) {
  window.requestAnimationFrame = (cb: FrameRequestCallback) => window.setTimeout(() => cb(Date.now()), 0);
  window.cancelAnimationFrame = (id: number) => window.clearTimeout(id);
}

// The tests run in a "Russian browser" (jsdom reports en-US), so the UI language is ru by default.
// English: renderWithProviders(ui, { lang: 'en' }) or setLang('en').
Object.defineProperty(window.navigator, 'language', { configurable: true, get: () => 'ru-RU' });
reloadLang();

afterEach(() => {
  cleanup();
  tokenStore.set(null);
  window.localStorage.clear();
  window.sessionStorage.clear();
  reloadLang();
  reloadTheme();
});
