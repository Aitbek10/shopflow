import { useSyncExternalStore } from 'react';
import { STORAGE_KEYS, storage } from './storage';

/**
 * The light or dark theme: <html data-theme>, which styles/tokens.css turns into colours.
 *
 * Choice: the saved value ("shopflow.theme"), otherwise the theme of the system, also when that
 * changes in the evening. public/theme.js does the same before the first paint: keep them in step.
 */
export type Theme = 'light' | 'dark';

const SYSTEM_DARK = '(prefers-color-scheme: dark)';

export function detectTheme(): Theme {
  const saved = storage.get(STORAGE_KEYS.theme);
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia(SYSTEM_DARK).matches ? 'dark' : 'light';
}

const listeners = new Set<() => void>();
let current: Theme = detectTheme();
/** Kept here as well: the choice counts for this visit even when the browser saves nothing. */
let chosen = false;
paint();

function paint(): void {
  document.documentElement.dataset.theme = current;
  // The colour of the browser's own bar on phones: index.html has one <meta> per theme.
  document.querySelectorAll<HTMLMetaElement>('meta[data-theme-color]').forEach((meta) => {
    meta.setAttribute('media', meta.dataset.themeColor === current ? 'all' : 'not all');
  });
}

function apply(theme: Theme): void {
  if (theme === current) return;
  current = theme;
  paint();
  for (const listener of [...listeners]) listener();
}

export function getTheme(): Theme {
  return current;
}

/** Changes the theme at once and remembers the choice in this browser. */
export function setTheme(theme: Theme): void {
  chosen = true;
  storage.set(STORAGE_KEYS.theme, theme);
  apply(theme);
}

/** Starts over from what is saved (another tab changed it), or else from the system theme. */
export function reloadTheme(): void {
  chosen = false;
  apply(detectTheme());
}

function followSystem(): void {
  if (!chosen) apply(detectTheme());
}

export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  // Other tabs: `key` is null when the whole storage was cleared.
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEYS.theme || event.key === null) reloadTheme();
  };
  const system = window.matchMedia(SYSTEM_DARK);
  window.addEventListener('storage', onStorage);
  system.addEventListener('change', followSystem);
  // The system may have changed while the page was loading, before anybody listened.
  followSystem();
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
    system.removeEventListener('change', followSystem);
  };
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribeTheme, getTheme);
}
