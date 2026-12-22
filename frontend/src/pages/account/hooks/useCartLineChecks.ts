import { useQueries } from '@tanstack/react-query';
import { ApiError, catalogApi, type ProductRead } from '../../../api';
import type { CartLine } from '../../../cart/CartContext';
import { MAX_ITEM_QUANTITY } from '../../../cart/guestCart';
import type { PlainKey } from '../../../i18n';
import { toNumber } from '../../../lib/format';
import { queryKeys } from '../../../lib/queryKeys';

export type LineProblem = 'unavailable' | 'out_of_stock' | 'insufficient';

export interface LineCheck {
  problem: LineProblem | null;
  /** Current stock (fresh data when known, otherwise the cart's). */
  stock: number;
  /** min(stock, 100), at least 1 (QuantityStepper max). */
  maxQuantity: number;
  /** Current unit price (decimal string). */
  price: string;
  /** Guest cart only: the catalog price differs from the price saved in the cart. */
  priceChanged: boolean;
}

export interface CartLineChecks {
  checks: Map<number, LineCheck>;
  /** Lines that block checkout. */
  problemLines: CartLine[];
  hasProblems: boolean;
  /** Guest mode: some products are still being re-checked against the catalog. */
  checking: boolean;
  anyPriceChanged: boolean;
}

function evaluate(quantity: number, isActive: boolean, stock: number): LineProblem | null {
  if (!isActive) return 'unavailable';
  if (stock <= 0) return 'out_of_stock';
  if (quantity > stock) return 'insufficient';
  return null;
}

/**
 * Finds cart lines that would make checkout fail: inactive / out of stock products and quantities
 * above the current stock. The server cart already carries fresh product data; the guest cart
 * stores snapshots, so for guests every product is re-fetched from the public catalog.
 */
export function useCartLineChecks(items: CartLine[], mode: 'guest' | 'server'): CartLineChecks {
  const guestLines = mode === 'guest' ? items : [];
  const results = useQueries({
    queries: guestLines.map((line) => ({
      queryKey: queryKeys.products.detail(line.productId),
      queryFn: ({ signal }: { signal: AbortSignal }) => catalogApi.getProduct(line.productId, signal),
      staleTime: 60 * 1000,
    })),
  });

  const checks = new Map<number, LineCheck>();
  let checking = false;
  items.forEach((line) => {
    let isActive = line.product.is_active;
    let stock = line.product.stock;
    let price = line.product.price;
    let priceChanged = false;

    if (mode === 'guest') {
      const result = results[guestLines.indexOf(line)];
      const fresh: ProductRead | undefined = result?.data;
      if (fresh) {
        isActive = fresh.is_active;
        stock = fresh.stock;
        priceChanged = toNumber(fresh.price) !== toNumber(line.product.price);
        price = fresh.price;
      } else if (result?.error instanceof ApiError && result.error.status === 404) {
        // Deleted or deactivated product.
        isActive = false;
      } else if (result?.isPending) {
        checking = true;
      }
    }

    checks.set(line.productId, {
      problem: evaluate(line.quantity, isActive, stock),
      stock,
      maxQuantity: Math.max(1, Math.min(stock, MAX_ITEM_QUANTITY)),
      price,
      priceChanged,
    });
  });

  const problemLines = items.filter((l) => checks.get(l.productId)?.problem);
  return {
    checks,
    problemLines,
    hasProblems: problemLines.length > 0,
    checking,
    anyPriceChanged: [...checks.values()].some((c) => c.priceChanged),
  };
}

/** Texts of the cart line problems. */
export const LINE_PROBLEM_KEYS = {
  unavailable: 'cart.problemUnavailable',
  out_of_stock: 'cart.problemOutOfStock',
  insufficient: 'cart.problemInsufficient',
} as const satisfies Record<LineProblem, PlainKey>;
