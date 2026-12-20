import { request } from './client';
import type { FavoriteListParams, Page, ProductRead } from './types';

/** GET /favorites - the current user's favorite products, newest first (inactive ones hidden). */
export function listFavorites(params: FavoriteListParams = {}, signal?: AbortSignal): Promise<Page<ProductRead>> {
  return request<Page<ProductRead>>('/favorites', { query: params, signal });
}

/** GET /favorites/ids - ids of the favorite (active) products, to draw the hearts. */
export function getFavoriteIds(signal?: AbortSignal): Promise<number[]> {
  return request<number[]>('/favorites/ids', { signal });
}

/**
 * PUT /favorites/{product_id} -> 204 (idempotent).
 * 404 "Product not found" (missing or inactive), 409 "Favorites limit reached..." (max 200).
 */
export function addFavorite(productId: number): Promise<void> {
  return request<void>(`/favorites/${productId}`, { method: 'PUT' });
}

/** DELETE /favorites/{product_id} -> 204 (idempotent). */
export function removeFavorite(productId: number): Promise<void> {
  return request<void>(`/favorites/${productId}`, { method: 'DELETE' });
}
