import { useSyncExternalStore } from 'react';
import { parseIdList, sanitizeIdList, storage, writeIdList } from './storage';

/**
 * A list of product ids kept in localStorage and shared by every component that reads it
 * (useSyncExternalStore): same-tab updates notify subscribers directly, other tabs through the
 * `storage` event. Corrupted storage reads as an empty list; when the browser refuses to store
 * anything (disabled or full storage), the list lives in memory until the page is closed.
 */
export interface IdListStore {
  readonly key: string;
  readonly max: number;
  /** Current ids (a stable reference while the stored value does not change). */
  get: () => readonly number[];
  set: (ids: readonly number[]) => void;
  /** Applies `updater` to the current ids, stores and returns the result. */
  update: (updater: (ids: readonly number[]) => readonly number[]) => readonly number[];
  subscribe: (listener: () => void) => () => void;
}

const EMPTY: readonly number[] = Object.freeze([]);

export function createIdListStore(key: string, max: number): IdListStore {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null = null;
  let cached: readonly number[] = EMPTY;
  /** The last list the storage did not keep; dropped as soon as the stored value changes. */
  let unsaved: { raw: string | null; ids: readonly number[] } | null = null;

  const get = (): readonly number[] => {
    const raw = storage.get(key);
    if (unsaved) {
      if (unsaved.raw === raw) return unsaved.ids;
      unsaved = null;
    }
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      const parsed = parseIdList(raw, max);
      cached = parsed.length === 0 ? EMPTY : parsed;
    }
    return cached;
  };

  const set = (ids: readonly number[]) => {
    const next = sanitizeIdList(ids, max);
    writeIdList(key, next);
    const raw = storage.get(key);
    const saved = parseIdList(raw, max);
    const isSaved = saved.length === next.length && saved.every((id, index) => id === next[index]);
    unsaved = isSaved ? null : { raw, ids: next };
    for (const listener of [...listeners]) listener();
  };

  const update = (updater: (ids: readonly number[]) => readonly number[]) => {
    set(updater(get()));
    return get();
  };

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    // Other tabs: `key` is null when the whole storage was cleared.
    const onStorage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) listener();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener('storage', onStorage);
    };
  };

  return { key, max, get, set, update, subscribe };
}

/** Subscribes a component to an id list store. */
export function useIdList(store: IdListStore): readonly number[] {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
