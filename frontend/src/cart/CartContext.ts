import { createContext, useContext } from 'react';
import type { CartProductInput } from './guestCart';

/** One cart line, same shape for the guest and the server cart. */
export interface CartLine {
  productId: number;
  quantity: number;
  product: {
    id: number;
    name: string;
    slug: string;
    /** Decimal string. */
    price: string;
    stock: number;
    is_active: boolean;
    image_url: string | null;
    /** For the ProductImage placeholder (may be null for server lines added elsewhere). */
    category_slug: string | null;
  };
  /** price * quantity (number, currency units). */
  subtotal: number;
  /** min(stock, 100) - use as QuantityStepper max. */
  maxQuantity: number;
  /** False when the product is inactive or out of stock (checkout would fail). */
  available: boolean;
}

export interface AddToCartResult {
  /** Resulting quantity of the line. */
  quantity: number;
  /** Units actually added. */
  added: number;
  /** True when the requested quantity was reduced (stock / 100 limit). */
  limited: boolean;
}

export interface CartContextValue {
  /** 'guest' (localStorage) or 'server' (logged in, /cart). */
  mode: 'guest' | 'server';
  items: CartLine[];
  totalQuantity: number;
  /** Sum in currency units (number) - format with formatMoney / <Price>. */
  totalAmount: number;
  isEmpty: boolean;
  /** Server cart initial loading. */
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: () => void;
  /** Guest items are being merged into the server cart after login. */
  isMerging: boolean;
  /** True while a mutation for this product is in flight. */
  isPending: (productId: number) => boolean;
  /** Quantity of a product currently in the cart (0 if absent). */
  getQuantity: (productId: number) => number;
  /** Adds units (clamped to min(stock,100) for the line). Rejects with ApiError (Russian message). */
  add: (product: CartProductInput, quantity?: number) => Promise<AddToCartResult>;
  /** Sets the quantity (1..min(stock,100)); 0 removes. Rejects with ApiError. */
  setQuantity: (productId: number, quantity: number) => Promise<void>;
  remove: (productId: number) => Promise<void>;
  clear: () => Promise<void>;
}

export const CartContext = createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
