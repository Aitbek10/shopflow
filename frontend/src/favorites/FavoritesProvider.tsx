import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import * as favoritesApi from '../api/favorites';
import { FAVORITES_LIMIT } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { translate } from '../i18n';
import { queryKeys } from '../lib/queryKeys';
import { STORAGE_KEYS } from '../lib/storage';
import { useToast } from '../ui/toastContext';
import { FavoritesContext, type FavoritesContextValue } from './FavoritesContext';
import { loadGuestFavorites, saveGuestFavorites, toggleGuestFavorite } from './guestFavorites';

const LIMIT_DETAIL = 'Favorites limit reached: remove some products first';

export interface FavoritesProviderProps {
  children: ReactNode;
  /** Initial guest ids (tests). Defaults to localStorage. */
  initialGuestIds?: number[];
}

/**
 * Favorites for guests (localStorage) and logged-in users (/favorites). Toggles are optimistic
 * and rolled back on errors. After login the guest favorites are moved into the account.
 * Must be inside AuthProvider, QueryClientProvider and ToastProvider.
 */
export function FavoritesProvider({ children, initialGuestIds }: FavoritesProviderProps) {
  const { status, isDemoAdmin } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const isServer = status === 'authenticated';
  // The read-only demo admin cannot store anything: keep the guest favorites for a later login.
  const canMerge = isServer && !isDemoAdmin;

  const [guestIds, setGuestIds] = useState<number[]>(() => initialGuestIds ?? loadGuestFavorites());
  const [pending, setPending] = useState<ReadonlySet<number>>(() => new Set());
  const pendingRef = useRef(new Set<number>());
  const mergeInFlight = useRef(false);

  const idsQuery = useQuery({
    queryKey: queryKeys.favorites.ids(),
    queryFn: ({ signal }) => favoritesApi.getFavoriteIds(signal),
    enabled: isServer,
    staleTime: 60 * 1000,
  });

  const updateGuest = useCallback((updater: (ids: number[]) => number[]) => {
    setGuestIds((prev) => {
      const next = updater(prev);
      if (next !== prev) saveGuestFavorites(next);
      return next;
    });
  }, []);

  // ---- move guest favorites into the account after login ----
  useEffect(() => {
    if (!canMerge || guestIds.length === 0 || mergeInFlight.current) return;
    mergeInFlight.current = true;
    const ids = guestIds;
    void (async () => {
      let added = 0;
      let limitReached = false;
      // Oldest first, so the most recent guest favorite ends up first in the account too.
      for (const id of [...ids].reverse()) {
        try {
          await favoritesApi.addFavorite(id);
          added += 1;
        } catch (error) {
          if (error instanceof ApiError && error.status === 409) {
            limitReached = true;
            break;
          }
          // 404: the product is gone or hidden - nothing to keep. Other errors: skip the item.
        }
      }
      setGuestIds([]);
      saveGuestFavorites([]);
      void queryClient.invalidateQueries({ queryKey: queryKeys.favorites.all });
      if (limitReached) {
        toast.show({
          tone: 'warning',
          title: translate('favorites.mergeLimitTitle'),
          message: translate('favorites.mergeLimitText', { limit: FAVORITES_LIMIT }),
        });
      } else if (added > 0) {
        toast.info(translate('favorites.merged', { items: translate('common.productCount', { count: added }) }));
      }
    })().finally(() => {
      mergeInFlight.current = false;
    });
  }, [canMerge, guestIds, queryClient, toast]);

  // ---- cross-tab sync of the guest favorites ----
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEYS.guestFavorites) setGuestIds(loadGuestFavorites());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const markPending = useCallback((productId: number, value: boolean) => {
    if (value) pendingRef.current.add(productId);
    else pendingRef.current.delete(productId);
    setPending(new Set(pendingRef.current));
  }, []);

  const serverIds = isServer ? idsQuery.data : undefined;

  const toggle = useCallback(
    async (productId: number): Promise<boolean> => {
      if (!isServer) {
        const add = !guestIds.includes(productId);
        if (add && guestIds.length >= FAVORITES_LIMIT) {
          throw new ApiError({ status: 409, detail: LIMIT_DETAIL });
        }
        updateGuest((ids) => toggleGuestFavorite(ids, productId, add));
        return add;
      }

      const key = queryKeys.favorites.ids();
      const current = queryClient.getQueryData<number[]>(key) ?? [];
      const wasFavorite = current.includes(productId);
      if (pendingRef.current.has(productId)) return wasFavorite; // ignore double clicks
      const add = !wasFavorite;
      const apply = (value: boolean) =>
        queryClient.setQueryData<number[]>(key, (ids = []) => {
          const has = ids.includes(productId);
          if (value === has) return ids;
          return value ? [productId, ...ids] : ids.filter((id) => id !== productId);
        });

      await queryClient.cancelQueries({ queryKey: key });
      apply(add);
      markPending(productId, true);
      try {
        if (add) await favoritesApi.addFavorite(productId);
        else await favoritesApi.removeFavorite(productId);
        void queryClient.invalidateQueries({ queryKey: [...queryKeys.favorites.all, 'list'] });
        return add;
      } catch (error) {
        apply(wasFavorite); // roll back only this product
        void queryClient.invalidateQueries({ queryKey: key });
        throw error;
      } finally {
        markPending(productId, false);
      }
    },
    [isServer, guestIds, updateGuest, queryClient, markPending],
  );

  const value = useMemo<FavoritesContextValue>(() => {
    const ids = isServer ? (serverIds ?? []) : guestIds;
    const set = new Set(ids);
    return {
      mode: isServer ? 'server' : 'guest',
      ids,
      count: ids.length,
      isLoading: isServer && idsQuery.isPending,
      isMerging: canMerge && guestIds.length > 0,
      isFavorite: (productId) => set.has(productId),
      isPending: (productId) => pending.has(productId),
      toggle,
    };
  }, [isServer, canMerge, serverIds, guestIds, idsQuery.isPending, pending, toggle]);

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}
