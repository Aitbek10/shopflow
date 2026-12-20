/**
 * Guest favorites: product ids kept in localStorage ("shopflow.guestFavorites"), newest first.
 * Pure helpers (unit-tested); merged into the server favorites after login.
 */
import { FAVORITES_LIMIT } from '../api/types';
import { STORAGE_KEYS, storage } from '../lib/storage';

function isProductId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= 2_147_483_647;
}

/** Reads the ids (invalid entries and duplicates dropped, at most FAVORITES_LIMIT). */
export function loadGuestFavorites(): number[] {
  const raw = storage.getJSON<unknown>(STORAGE_KEYS.guestFavorites, []);
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.filter(isProductId))].slice(0, FAVORITES_LIMIT);
}

export function saveGuestFavorites(ids: number[]): void {
  if (ids.length === 0) storage.remove(STORAGE_KEYS.guestFavorites);
  else storage.setJSON(STORAGE_KEYS.guestFavorites, ids);
}

/** Adds (to the front) or removes an id. Returns the same array when nothing changes. */
export function toggleGuestFavorite(ids: number[], productId: number, add: boolean): number[] {
  const has = ids.includes(productId);
  if (add === has) return ids;
  if (!add) return ids.filter((id) => id !== productId);
  return [productId, ...ids];
}
