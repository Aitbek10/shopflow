/** localStorage wrapper that never throws (private mode, quota, disabled storage, SSR/tests). */

function getStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export const storage = {
  get(key: string): string | null {
    try {
      return getStorage()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      getStorage()?.setItem(key, value);
    } catch {
      /* ignore quota / disabled storage */
    }
  },
  remove(key: string): void {
    try {
      getStorage()?.removeItem(key);
    } catch {
      /* ignore */
    }
  },
  getJSON<T>(key: string, fallback: T): T {
    const raw = this.get(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  setJSON(key: string, value: unknown): void {
    try {
      this.set(key, JSON.stringify(value));
    } catch {
      /* ignore non-serializable values */
    }
  },
};

export const STORAGE_KEYS = {
  token: 'shopflow.token',
  guestCart: 'shopflow.guestCart',
  demoBannerCollapsed: 'shopflow.demoBannerCollapsed',
  cartCategoryHints: 'shopflow.cartCategoryHints',
  guestFavorites: 'shopflow.guestFavorites',
  promoCode: 'shopflow.promoCode',
  /** Recently viewed product ids, newest first (max 12). */
  recentlyViewed: 'shopflow.recentlyViewed.v1',
  /** Product ids picked for comparison, in the order they were added (max 4). */
  compare: 'shopflow.compare.v1',
  /** Chosen UI language: "ru" | "en" (absent = follow the browser language). */
  lang: 'shopflow.lang',
  /** Chosen theme: "light" | "dark" (absent = follow the system). Also read by public/theme.js. */
  theme: 'shopflow.theme',
} as const;

// ---------- Lists of product ids ----------

/** Largest id the API accepts (PostgreSQL integer): a bigger one would fail the whole request. */
const MAX_PRODUCT_ID = 2_147_483_647;

export function isProductId(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= MAX_PRODUCT_ID;
}

/**
 * Normalizes anything read from storage into a list of product ids (positive 32-bit integers): drops junk entries,
 * collapses duplicates (the first occurrence wins) and keeps at most `max` items.
 * Corrupted values (not an array, invalid JSON) become [].
 */
export function sanitizeIdList(value: unknown, max: number): number[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>();
  const ids: number[] = [];
  for (const item of value) {
    if (ids.length >= max) break;
    if (!isProductId(item) || seen.has(item)) continue;
    seen.add(item);
    ids.push(item);
  }
  return ids;
}

/** Parses a raw storage value (JSON array) into a sanitized id list. */
export function parseIdList(raw: string | null, max: number): number[] {
  if (raw === null) return [];
  try {
    return sanitizeIdList(JSON.parse(raw) as unknown, max);
  } catch {
    return [];
  }
}

/** Puts `id` first (moving it up if present) and trims the list to `max` (most recent first). */
export function pushRecentId(ids: readonly number[], id: number, max: number): number[] {
  if (!isProductId(id)) return [...ids].slice(0, max);
  return [id, ...ids.filter((x) => x !== id)].slice(0, max);
}

/** Reads a sanitized id list from localStorage. */
export function readIdList(key: string, max: number): number[] {
  return parseIdList(storage.get(key), max);
}

/** Writes an id list (an empty list removes the key). */
export function writeIdList(key: string, ids: readonly number[]): void {
  if (ids.length === 0) storage.remove(key);
  else storage.setJSON(key, ids);
}

function getSession(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** sessionStorage wrapper that never throws (per-tab, cleared when the tab closes). */
export const sessionStore = {
  get(key: string): string | null {
    try {
      return getSession()?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      getSession()?.setItem(key, value);
    } catch {
      /* ignore */
    }
  },
  remove(key: string): void {
    try {
      getSession()?.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};
