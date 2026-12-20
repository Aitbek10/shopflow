import { createContext, useContext } from 'react';

export interface FavoritesContextValue {
  /** 'guest' (localStorage) or 'server' (logged in, /favorites). */
  mode: 'guest' | 'server';
  /** Favorite product ids (guests: newest first). */
  ids: number[];
  count: number;
  /** Server ids are loading for the first time. */
  isLoading: boolean;
  /** Guest favorites are being moved into the account after login. */
  isMerging: boolean;
  isFavorite: (productId: number) => boolean;
  /** A request for this product is in flight. */
  isPending: (productId: number) => boolean;
  /**
   * Adds or removes (optimistic; rolled back on error). Resolves with the new state,
   * rejects with an ApiError that has a Russian `message`.
   */
  toggle: (productId: number) => Promise<boolean>;
}

export const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites must be used inside <FavoritesProvider>');
  return ctx;
}
