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
} as const;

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
