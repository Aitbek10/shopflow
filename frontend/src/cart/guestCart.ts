/**
 * Guest cart (not logged in): pure functions over a list of items persisted in localStorage
 * ("shopflow.guestCart"). Each item stores a product snapshot so the cart renders offline.
 */
import { ApiError } from '../api/client';
import type { CartRead, ProductRead, ProductShort } from '../api/types';
import { msg, type PlainKey } from '../i18n';
import { multiplyMoney, sumMoney } from '../lib/format';
import { STORAGE_KEYS, storage } from '../lib/storage';

/** Backend limit per cart line (CartItemAdd.quantity <= 100, MAX_QUANTITY_PER_ITEM). */
export const MAX_ITEM_QUANTITY = 100;

export interface GuestCartProduct {
  id: number;
  name: string;
  name_en?: string | null;
  slug: string;
  /** Decimal string, e.g. "24990.00". */
  price: string;
  stock: number;
  image_url: string | null;
  category_slug: string | null;
  is_active: boolean;
}

export interface GuestCartItem {
  product: GuestCartProduct;
  quantity: number;
}

/** Anything the UI may add to the cart: a full product, a cart ProductShort or a snapshot. */
export type CartProductInput =
  | ProductRead
  | GuestCartProduct
  | (ProductShort & { category_slug?: string | null; category?: { slug: string } | null });

export function toGuestProduct(product: CartProductInput): GuestCartProduct {
  let categorySlug: string | null = null;
  if ('category_slug' in product && product.category_slug) categorySlug = product.category_slug;
  else if ('category' in product && product.category) categorySlug = product.category.slug;
  return {
    id: product.id,
    name: product.name,
    // Snapshots saved by an older version have no English name.
    name_en: typeof product.name_en === 'string' ? product.name_en : null,
    slug: product.slug,
    price: String(product.price),
    stock: Math.max(0, Math.trunc(product.stock)),
    image_url: product.image_url ?? null,
    category_slug: categorySlug,
    is_active: product.is_active ?? true,
  };
}

/** Max quantity of one product in the cart: min(stock, 100). */
export function maxQuantityFor(stock: number): number {
  return Math.max(0, Math.min(Math.trunc(stock), MAX_ITEM_QUANTITY));
}

export interface AddOutcome {
  items: GuestCartItem[];
  /** How many units were actually added (may be less than requested). */
  added: number;
  /** The resulting quantity of that line. */
  quantity: number;
  /** True when the request was reduced because of stock / the 100 limit. */
  limited: boolean;
}

const LIMIT_ERRORS = {
  out_of_stock: 'errors.cartOutOfStock',
  max_reached: 'errors.cartMaxReached',
  inactive: 'errors.cartInactive',
} as const satisfies Record<string, PlainKey>;

/** Errors of the local (guest) cart validation, shaped like API errors. */
export function cartLimitError(kind: keyof typeof LIMIT_ERRORS): ApiError {
  return new ApiError({ status: 400, detail: 'Not enough stock', message: msg(LIMIT_ERRORS[kind]) });
}

/**
 * Adds `quantity` units, clamped to min(stock, 100) for the whole line.
 * Throws ApiError when nothing can be added.
 */
export function addGuestItem(items: GuestCartItem[], input: CartProductInput, quantity = 1): AddOutcome {
  const product = toGuestProduct(input);
  if (!product.is_active) throw cartLimitError('inactive');
  const max = maxQuantityFor(product.stock);
  if (max === 0) throw cartLimitError('out_of_stock');
  const requested = Math.max(1, Math.trunc(quantity));
  const existing = items.find((i) => i.product.id === product.id);
  const current = existing?.quantity ?? 0;
  if (current >= max) throw cartLimitError('max_reached');
  const next = Math.min(current + requested, max);
  const added = next - current;
  const updated = existing
    ? items.map((i) => (i.product.id === product.id ? { product, quantity: next } : i))
    : [...items, { product, quantity: next }];
  return { items: updated, added, quantity: next, limited: added < requested };
}

/** Sets the quantity (clamped to 1..min(stock,100)); quantity <= 0 removes the line. */
export function setGuestQuantity(items: GuestCartItem[], productId: number, quantity: number): GuestCartItem[] {
  if (quantity <= 0) return removeGuestItem(items, productId);
  return items.map((i) => {
    if (i.product.id !== productId) return i;
    const max = Math.max(1, maxQuantityFor(i.product.stock));
    return { ...i, quantity: Math.min(Math.max(1, Math.trunc(quantity)), max) };
  });
}

export function removeGuestItem(items: GuestCartItem[], productId: number): GuestCartItem[] {
  return items.filter((i) => i.product.id !== productId);
}

export function guestTotals(items: GuestCartItem[]): { totalQuantity: number; totalAmount: number } {
  return {
    totalQuantity: items.reduce((acc, i) => acc + i.quantity, 0),
    totalAmount: sumMoney(items.map((i) => multiplyMoney(i.product.price, i.quantity))),
  };
}

function isGuestItem(value: unknown): value is GuestCartItem {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<GuestCartItem>;
  const p = v.product as Partial<GuestCartProduct> | undefined;
  return (
    typeof v.quantity === 'number' &&
    Number.isFinite(v.quantity) &&
    v.quantity > 0 &&
    !!p &&
    typeof p.id === 'number' &&
    typeof p.name === 'string' &&
    typeof p.slug === 'string' &&
    (typeof p.price === 'string' || typeof p.price === 'number') &&
    typeof p.stock === 'number'
  );
}

/** Reads and validates the persisted guest cart (drops malformed entries, merges duplicates). */
export function loadGuestCart(): GuestCartItem[] {
  const raw = storage.getJSON<unknown>(STORAGE_KEYS.guestCart, []);
  if (!Array.isArray(raw)) return [];
  const result: GuestCartItem[] = [];
  for (const entry of raw) {
    if (!isGuestItem(entry)) continue;
    const product = toGuestProduct(entry.product);
    const max = Math.max(1, maxQuantityFor(product.stock));
    const existing = result.find((i) => i.product.id === product.id);
    if (existing) existing.quantity = Math.min(existing.quantity + Math.trunc(entry.quantity), max);
    else result.push({ product, quantity: Math.min(Math.trunc(entry.quantity), max) });
  }
  return result;
}

export function saveGuestCart(items: GuestCartItem[]): void {
  if (items.length === 0) storage.remove(STORAGE_KEYS.guestCart);
  else storage.setJSON(STORAGE_KEYS.guestCart, items);
}

// ---------- Merge into the server cart (on login) ----------

export interface MergeFailure {
  item: GuestCartItem;
  error: unknown;
}

export interface MergeResult {
  /** The server cart after the last successful request (null if none succeeded / no request). */
  cart: CartRead | null;
  merged: GuestCartItem[];
  /** Items added with a reduced quantity (stock / 100 limit / already in the server cart). */
  limited: GuestCartItem[];
  failed: MergeFailure[];
}

export interface MergeDeps {
  getCart: () => Promise<CartRead>;
  addItem: (productId: number, quantity: number) => Promise<CartRead>;
}

/**
 * Moves guest items into the server cart: POST /cart/items per item, with quantities clamped so
 * that server quantity + guest quantity <= min(stock, 100). Never throws; reports failures.
 */
export async function mergeGuestItems(items: GuestCartItem[], deps: MergeDeps): Promise<MergeResult> {
  const result: MergeResult = { cart: null, merged: [], limited: [], failed: [] };
  if (items.length === 0) return result;

  let serverCart: CartRead | null = null;
  try {
    serverCart = await deps.getCart();
    result.cart = serverCart;
  } catch {
    // Still try to add: the backend validates stock anyway.
  }

  for (const item of items) {
    const serverLine = serverCart?.items.find((l) => l.product_id === item.product.id);
    const inServer = serverLine?.quantity ?? 0;
    const stock = serverLine ? serverLine.product.stock : item.product.stock;
    const allowed = Math.min(item.quantity, maxQuantityFor(stock) - inServer);
    if (allowed <= 0) {
      if (inServer > 0) result.limited.push(item);
      else result.failed.push({ item, error: cartLimitError('out_of_stock') });
      continue;
    }
    try {
      result.cart = await deps.addItem(item.product.id, allowed);
      if (allowed < item.quantity) result.limited.push(item);
      else result.merged.push(item);
    } catch (error) {
      result.failed.push({ item, error });
    }
  }
  return result;
}
