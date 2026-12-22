import { useCallback } from 'react';
import { createIdListStore, useIdList } from './idListStore';
import { STORAGE_KEYS, pushRecentId } from './storage';

/** How many recently viewed products are remembered (newest first). */
export const RECENTLY_VIEWED_MAX = 12;

export const recentlyViewedStore = createIdListStore(STORAGE_KEYS.recentlyViewed, RECENTLY_VIEWED_MAX);

/** Remembers that a product page was shown (moves it to the front, de-duplicated). */
export function recordRecentlyViewed(productId: number): void {
  recentlyViewedStore.update((ids) => pushRecentId(ids, productId, RECENTLY_VIEWED_MAX));
}

export function clearRecentlyViewed(): void {
  recentlyViewedStore.set([]);
}

export interface RecentlyViewedApi {
  /** Product ids, newest first. */
  ids: readonly number[];
  record: (productId: number) => void;
  clear: () => void;
}

/** Recently viewed products of this browser (localStorage, synced across tabs). */
export function useRecentlyViewed(): RecentlyViewedApi {
  const ids = useIdList(recentlyViewedStore);
  const record = useCallback((productId: number) => recordRecentlyViewed(productId), []);
  const clear = useCallback(() => clearRecentlyViewed(), []);
  return { ids, record, clear };
}
