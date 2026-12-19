import { STORAGE_KEYS, storage } from '../lib/storage';

type Listener = (token: string | null) => void;

let current: string | null = storage.get(STORAGE_KEYS.token);
const listeners = new Set<Listener>();

/**
 * Single source of truth for the bearer token (persisted in localStorage "shopflow.token").
 * The API client reads it for every request; AuthProvider writes it.
 */
export const tokenStore = {
  get(): string | null {
    return current;
  },
  set(token: string | null): void {
    current = token;
    if (token) storage.set(STORAGE_KEYS.token, token);
    else storage.remove(STORAGE_KEYS.token);
    listeners.forEach((l) => l(token));
  },
  /** Re-reads localStorage (e.g. after another tab changed it). */
  reload(): string | null {
    current = storage.get(STORAGE_KEYS.token);
    return current;
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
