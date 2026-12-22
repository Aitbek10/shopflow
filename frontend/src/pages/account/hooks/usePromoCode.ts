import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { ApiError, errorMessage, promoCodesApi } from '../../../api';
import type { PromoCodeQuote } from '../../../api/types';
import { useCart, type CartLine } from '../../../cart/CartContext';
import { translate } from '../../../i18n';
import { formatRetryAfter } from '../../../lib/format';
import { queryKeys } from '../../../lib/queryKeys';
import { STORAGE_KEYS, sessionStore } from '../../../lib/storage';

/** Backend details of an unusable promo code (check endpoint and POST /orders). */
export const PROMO_ERROR_DETAILS = new Set([
  'Promo code not found',
  'Promo code is not active yet',
  'Promo code has expired',
  'Promo code usage limit reached',
  'You have already used this promo code',
  'Order total is below the minimum for this promo code',
]);

const TOO_MANY_ATTEMPTS = 'Too many failed attempts, please try again later';
export const PROMO_CODE_MAX = 64;

/** True for errors about the promo code itself (not about the cart or the address). */
export function isPromoError(error: unknown): error is ApiError {
  if (!(error instanceof ApiError)) return false;
  const detail = error.detailText ?? '';
  return PROMO_ERROR_DETAILS.has(detail) || (error.status === 429 && detail === TOO_MANY_ATTEMPTS);
}

/** Message (current language) for a promo code error (429 is about wrong codes here, not about logins). */
export function promoErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) {
    return error.retryAfter
      ? translate('cart.promoTooManyWait', { wait: formatRetryAfter(error.retryAfter) })
      : translate('cart.promoTooMany');
  }
  return errorMessage(error);
}

/** Changes whenever the cart contents (and therefore the discount) may change. */
export function promoCartKey(items: CartLine[]): string {
  return items.map((i) => `${i.productId}x${i.quantity}@${i.product.price}`).join(',');
}

export interface PromoCodeState {
  /** Promo codes need the server cart (logged-in users). */
  available: boolean;
  /** The applied code (kept in sessionStorage between the cart and checkout), or null. */
  code: string | null;
  /** Fresh quote for the current cart; undefined while loading or when the code stopped working. */
  quote: PromoCodeQuote | undefined;
  /** Why the applied code does not work for the current cart any more. */
  quoteError: unknown;
  isChecking: boolean;
  /** Checks a code and applies it on success. */
  apply: (raw: string) => void;
  isApplying: boolean;
  applyError: unknown;
  resetApplyError: () => void;
  remove: () => void;
}

/** Promo code shared by the cart and checkout pages. */
export function usePromoCode(): PromoCodeState {
  const cart = useCart();
  const queryClient = useQueryClient();
  const [code, setCodeState] = useState<string | null>(() => sessionStore.get(STORAGE_KEYS.promoCode));
  const available = cart.mode === 'server';
  const cartKey = promoCartKey(cart.items);

  const setCode = useCallback((next: string | null) => {
    setCodeState(next);
    if (next) sessionStore.set(STORAGE_KEYS.promoCode, next);
    else sessionStore.remove(STORAGE_KEYS.promoCode);
  }, []);

  const enabled = available && code !== null && !cart.isEmpty && !cart.isLoading && !cart.isMerging;
  const quoteQuery = useQuery({
    queryKey: queryKeys.promoCodes.quote(code ?? '', cartKey),
    queryFn: ({ signal }) => promoCodesApi.checkPromoCode(code ?? '', signal),
    enabled,
    staleTime: 30 * 1000,
    retry: false,
    refetchOnWindowFocus: false,
  });

  const applyMutation = useMutation({
    mutationFn: (raw: string) => promoCodesApi.checkPromoCode(raw),
    onSuccess: (quote) => {
      queryClient.setQueryData(queryKeys.promoCodes.quote(quote.code, cartKey), quote);
      setCode(quote.code);
    },
  });

  const remove = useCallback(() => {
    setCode(null);
    applyMutation.reset();
  }, [setCode, applyMutation]);

  return {
    available,
    code: available ? code : null,
    quote: enabled && !quoteQuery.isError ? quoteQuery.data : undefined,
    quoteError: enabled && quoteQuery.isError ? quoteQuery.error : null,
    isChecking: enabled && quoteQuery.isFetching,
    apply: (raw: string) => applyMutation.mutate(raw.trim()),
    isApplying: applyMutation.isPending,
    applyError: applyMutation.error,
    resetApplyError: applyMutation.reset,
    remove,
  };
}
