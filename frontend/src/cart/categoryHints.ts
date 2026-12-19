/**
 * productId -> category slug, remembered when products are added to the cart, so server cart
 * lines (ProductShort has no category) can still render the right ProductImage placeholder.
 */
import { STORAGE_KEYS, storage } from '../lib/storage';

const MAX_ENTRIES = 300;
let hints: Record<string, string> | null = null;

function load(): Record<string, string> {
  if (hints === null) {
    const raw = storage.getJSON<unknown>(STORAGE_KEYS.cartCategoryHints, {});
    hints = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, string>) : {};
  }
  return hints;
}

export function getCategoryHint(productId: number): string | null {
  return load()[String(productId)] ?? null;
}

export function rememberCategoryHint(productId: number, slug: string | null | undefined): void {
  if (!slug) return;
  const map = load();
  if (map[String(productId)] === slug) return;
  map[String(productId)] = slug;
  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) {
    for (const key of keys.slice(0, keys.length - MAX_ENTRIES)) delete map[key];
  }
  storage.setJSON(STORAGE_KEYS.cartCategoryHints, map);
}
