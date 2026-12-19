import type { ProductRead } from '../../api/types';
import { MAX_ITEM_QUANTITY } from '../../cart/guestCart';

/** "Осталось N" is shown when stock is at or below this number. */
export const LOW_STOCK_THRESHOLD = 5;

/** Product can be added to the cart (active and in stock). */
export function isPurchasable(product: Pick<ProductRead, 'is_active' | 'stock'>): boolean {
  return product.is_active && product.stock > 0;
}

/** Max units of one product per cart line: min(stock, 100). */
export function maxOrderQuantity(stock: number): number {
  return Math.max(0, Math.min(Math.trunc(stock), MAX_ITEM_QUANTITY));
}
