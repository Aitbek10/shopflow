/**
 * The current UI language, shared by React (I18nProvider subscribes to it) and by plain modules
 * (formatting, API errors) that need the language outside of components.
 *
 * Choice: the saved value ("shopflow.lang"), otherwise the browser language (ru* -> ru, else en).
 */
import { STORAGE_KEYS, storage } from '../lib/storage';

export const LANGS = ['ru', 'en'] as const;
export type Lang = (typeof LANGS)[number];

/** Intl locale of each UI language. */
export const LOCALES: Record<Lang, string> = { ru: 'ru-RU', en: 'en-US' };

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

/** Saved choice -> it; no (or a broken) choice -> the browser language. */
export function detectLang(
  saved: string | null = storage.get(STORAGE_KEYS.lang),
  browserLanguage: string | undefined = typeof navigator === 'undefined' ? undefined : navigator.language,
): Lang {
  if (isLang(saved)) return saved;
  return /^ru\b/i.test(browserLanguage ?? '') ? 'ru' : 'en';
}

let current: Lang = detectLang();
const listeners = new Set<() => void>();

function apply(lang: Lang): void {
  if (lang === current) return;
  current = lang;
  for (const listener of [...listeners]) listener();
}

export function getLang(): Lang {
  return current;
}

/** Switches the language everywhere and remembers the choice in this browser. */
export function setLang(lang: Lang): void {
  storage.set(STORAGE_KEYS.lang, lang);
  apply(lang);
}

/** Re-reads the saved / browser language (e.g. after another tab changed it). */
export function reloadLang(): void {
  apply(detectLang());
}

export function subscribeLang(listener: () => void): () => void {
  listeners.add(listener);
  // Other tabs: `key` is null when the whole storage was cleared.
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEYS.lang || event.key === null) reloadLang();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}
