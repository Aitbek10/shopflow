import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as cartApi from '../api/cart';
import { errorMessage } from '../api/client';
import type { CartRead } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { translate } from '../i18n';
import { multiplyMoney, toDecimalString, toNumber } from '../lib/format';
import { queryKeys } from '../lib/queryKeys';
import { STORAGE_KEYS } from '../lib/storage';
import { localName } from '../lib/localized';
import { useToast } from '../ui/toastContext';
import { CartContext, type AddToCartResult, type CartContextValue, type CartLine } from './CartContext';
import { getCategoryHint, rememberCategoryHint } from './categoryHints';
import {
  addGuestItem,
  cartLimitError,
  loadGuestCart,
  maxQuantityFor,
  mergeGuestItems,
  removeGuestItem,
  saveGuestCart,
  setGuestQuantity,
  toGuestProduct,
  type CartProductInput,
  type GuestCartItem,
} from './guestCart';

/** Recomputes subtotals/totals after an optimistic change of a server cart. */
function recomputeCart(items: CartRead['items']): CartRead {
  const withSubtotals = items.map((i) => ({
    ...i,
    subtotal: toDecimalString(multiplyMoney(i.product.price, i.quantity)),
  }));
  return {
    items: withSubtotals,
    total_quantity: withSubtotals.reduce((acc, i) => acc + i.quantity, 0),
    total_amount: toDecimalString(withSubtotals.reduce((acc, i) => acc + toNumber(i.subtotal), 0)),
  };
}

function names(items: GuestCartItem[]): string {
  return items.map((i) => translate('common.quoted', { text: localName(i.product) })).join(', ');
}

export interface CartProviderProps {
  children: ReactNode;
  /** Initial guest items (tests). Defaults to localStorage. */
  initialGuestItems?: GuestCartItem[];
}

/**
 * One cart API for guests (localStorage "shopflow.guestCart") and logged-in users (server /cart).
 * After login, guest items are merged into the server cart and the guest cart is cleared.
 */
export function CartProvider({ children, initialGuestItems }: CartProviderProps) {
  const { status, isDemoAdmin } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const isServer = status === 'authenticated';
  // The read-only demo admin cannot change a cart: keep the guest cart for a later login.
  const canMerge = isServer && !isDemoAdmin;

  const [guestItems, setGuestItems] = useState<GuestCartItem[]>(() => initialGuestItems ?? loadGuestCart());
  const [pending, setPending] = useState<ReadonlySet<number>>(() => new Set());
  const mutationSeq = useRef(0);
  const mergeInFlight = useRef(false);

  const updateGuest = useCallback((updater: (items: GuestCartItem[]) => GuestCartItem[]) => {
    setGuestItems((prev) => {
      const next = updater(prev);
      saveGuestCart(next);
      return next;
    });
  }, []);

  const cartQuery = useQuery({
    queryKey: queryKeys.cart,
    queryFn: ({ signal }) => cartApi.getCart(signal),
    enabled: isServer,
    staleTime: 30 * 1000,
  });
  const serverCart = isServer ? cartQuery.data : undefined;
  const { isPending: cartPending, isError: cartIsError, error: cartError, refetch: refetchCart } = cartQuery;

  // ---- merge guest cart after login ----
  useEffect(() => {
    if (!canMerge || guestItems.length === 0 || mergeInFlight.current) return;
    mergeInFlight.current = true;
    const items = guestItems;
    void mergeGuestItems(items, {
      getCart: () => cartApi.getCart(),
      addItem: (productId, quantity) => cartApi.addCartItem({ product_id: productId, quantity }),
    })
      .then((result) => {
        for (const item of items) rememberCategoryHint(item.product.id, item.product.category_slug);
        if (result.cart) queryClient.setQueryData(queryKeys.cart, result.cart);
        void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        setGuestItems([]);
        saveGuestCart([]);
        if (result.failed.length > 0) {
          const first = result.failed[0];
          const reason = first ? errorMessage(first.error) : '';
          toast.show({
            tone: 'warning',
            title: translate('cart.mergeFailedTitle'),
            message: translate('cart.mergeFailed', { names: names(result.failed.map((f) => f.item)), reason }).trim(),
          });
        }
        if (result.limited.length > 0) {
          toast.show({
            tone: 'info',
            message: translate('cart.mergeLimited', { names: names(result.limited) }),
          });
        }
      })
      .finally(() => {
        mergeInFlight.current = false;
      });
  }, [canMerge, guestItems, queryClient, toast]);

  // ---- cross-tab sync of the guest cart ----
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.guestCart) setGuestItems(loadGuestCart());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const markPending = useCallback((productId: number, value: boolean) => {
    setPending((prev) => {
      const next = new Set(prev);
      if (value) next.add(productId);
      else next.delete(productId);
      return next;
    });
  }, []);

  /** Runs a server cart mutation; applies the returned cart unless a newer mutation started. */
  const runServer = useCallback(
    async (productId: number | null, call: () => Promise<CartRead | void>, optimistic?: (c: CartRead) => CartRead) => {
      const seq = ++mutationSeq.current;
      const previous = queryClient.getQueryData<CartRead>(queryKeys.cart);
      if (optimistic && previous) queryClient.setQueryData(queryKeys.cart, optimistic(previous));
      if (productId !== null) markPending(productId, true);
      try {
        const result = await call();
        if (seq === mutationSeq.current) {
          queryClient.setQueryData(queryKeys.cart, result ?? recomputeCart([]));
        }
        return result;
      } catch (error) {
        if (optimistic && previous && seq === mutationSeq.current) {
          queryClient.setQueryData(queryKeys.cart, previous);
        }
        void queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        throw error;
      } finally {
        if (productId !== null) markPending(productId, false);
      }
    },
    [queryClient, markPending],
  );

  const add = useCallback(
    async (input: CartProductInput, quantity = 1): Promise<AddToCartResult> => {
      const snapshot = toGuestProduct(input);
      rememberCategoryHint(snapshot.id, snapshot.category_slug);
      if (!isServer) {
        // Validate against the current state so errors reach the caller synchronously...
        const outcome = addGuestItem(guestItems, input, quantity);
        // ...then apply to the latest state (rapid double clicks).
        updateGuest((items) => {
          try {
            return addGuestItem(items, input, quantity).items;
          } catch {
            return items;
          }
        });
        return { quantity: outcome.quantity, added: outcome.added, limited: outcome.limited };
      }

      if (!snapshot.is_active) throw cartLimitError('inactive');
      const cart = queryClient.getQueryData<CartRead>(queryKeys.cart);
      const line = cart?.items.find((i) => i.product_id === snapshot.id);
      const current = line?.quantity ?? 0;
      const max = maxQuantityFor(line ? line.product.stock : snapshot.stock);
      if (max === 0) throw cartLimitError('out_of_stock');
      if (current >= max) throw cartLimitError('max_reached');
      const requested = Math.max(1, Math.trunc(quantity));
      const toAdd = Math.min(requested, max - current);
      const result = await runServer(snapshot.id, () =>
        cartApi.addCartItem({ product_id: snapshot.id, quantity: toAdd }),
      );
      const newQuantity =
        (result || undefined)?.items.find((i) => i.product_id === snapshot.id)?.quantity ?? current + toAdd;
      return { quantity: newQuantity, added: toAdd, limited: toAdd < requested };
    },
    [isServer, guestItems, updateGuest, queryClient, runServer],
  );

  const setQuantity = useCallback(
    async (productId: number, quantity: number): Promise<void> => {
      if (!isServer) {
        updateGuest((items) => setGuestQuantity(items, productId, quantity));
        return;
      }
      if (quantity <= 0) {
        await runServer(
          productId,
          () => cartApi.removeCartItem(productId),
          (c) => recomputeCart(c.items.filter((i) => i.product_id !== productId)),
        );
        return;
      }
      const cart = queryClient.getQueryData<CartRead>(queryKeys.cart);
      const line = cart?.items.find((i) => i.product_id === productId);
      const max = line ? Math.max(1, maxQuantityFor(line.product.stock)) : 100;
      const next = Math.min(Math.max(1, Math.trunc(quantity)), max);
      await runServer(
        productId,
        () => cartApi.updateCartItem(productId, next),
        (c) => recomputeCart(c.items.map((i) => (i.product_id === productId ? { ...i, quantity: next } : i))),
      );
    },
    [isServer, updateGuest, queryClient, runServer],
  );

  const remove = useCallback(
    async (productId: number): Promise<void> => {
      if (!isServer) {
        updateGuest((items) => removeGuestItem(items, productId));
        return;
      }
      await runServer(
        productId,
        () => cartApi.removeCartItem(productId),
        (c) => recomputeCart(c.items.filter((i) => i.product_id !== productId)),
      );
    },
    [isServer, updateGuest, runServer],
  );

  const clear = useCallback(async (): Promise<void> => {
    if (!isServer) {
      updateGuest(() => []);
      return;
    }
    await runServer(
      null,
      () => cartApi.clearCart(),
      () => recomputeCart([]),
    );
  }, [isServer, updateGuest, runServer]);

  const value = useMemo<CartContextValue>(() => {
    let items: CartLine[];
    let totalQuantity: number;
    let totalAmount: number;
    if (isServer) {
      const lines = serverCart?.items ?? [];
      items = lines.map((l) => ({
        productId: l.product_id,
        quantity: l.quantity,
        product: { ...l.product, category_slug: getCategoryHint(l.product_id) },
        subtotal: toNumber(l.subtotal),
        maxQuantity: Math.max(1, maxQuantityFor(l.product.stock)),
        available: l.product.is_active && l.product.stock > 0,
      }));
      totalQuantity = serverCart?.total_quantity ?? 0;
      totalAmount = toNumber(serverCart?.total_amount);
    } else {
      items = guestItems.map((g) => ({
        productId: g.product.id,
        quantity: g.quantity,
        product: g.product,
        subtotal: multiplyMoney(g.product.price, g.quantity),
        maxQuantity: Math.max(1, maxQuantityFor(g.product.stock)),
        available: g.product.is_active && g.product.stock > 0,
      }));
      totalQuantity = items.reduce((acc, i) => acc + i.quantity, 0);
      totalAmount = Math.round(items.reduce((acc, i) => acc + i.subtotal * 100, 0)) / 100;
    }
    const byId = new Map(items.map((i) => [i.productId, i.quantity]));
    return {
      mode: isServer ? 'server' : 'guest',
      items,
      totalQuantity,
      totalAmount,
      isEmpty: items.length === 0,
      isLoading: isServer && cartPending,
      isError: isServer && cartIsError,
      error: isServer ? cartError : null,
      refetch: () => void refetchCart(),
      isMerging: canMerge && guestItems.length > 0,
      isPending: (productId) => pending.has(productId),
      getQuantity: (productId) => byId.get(productId) ?? 0,
      add,
      setQuantity,
      remove,
      clear,
    };
  }, [
    isServer,
    canMerge,
    serverCart,
    guestItems,
    cartPending,
    cartIsError,
    cartError,
    refetchCart,
    pending,
    add,
    setQuantity,
    remove,
    clear,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
