import { request } from './client';
import type {
  Page,
  PromoCodeCreate,
  PromoCodeListParams,
  PromoCodeQuote,
  PromoCodeRead,
  PromoCodeUpdate,
} from './types';

/**
 * POST /cart/promo-code/check (auth): what the code would do to the current server cart.
 * 404 "Promo code not found", 400 not active yet / expired / usage limit / already used /
 * below the minimum / "Cart is empty", 429 after 10 unknown codes in a row (Retry-After).
 */
export function checkPromoCode(code: string, signal?: AbortSignal): Promise<PromoCodeQuote> {
  return request<PromoCodeQuote>('/cart/promo-code/check', { method: 'POST', json: { code }, signal });
}

/** Admin: GET /promo-codes (Page). */
export function listPromoCodes(
  params: PromoCodeListParams = {},
  signal?: AbortSignal,
): Promise<Page<PromoCodeRead>> {
  return request<Page<PromoCodeRead>>('/promo-codes', { query: params, signal });
}

/** Admin: GET /promo-codes/{id}. 404 "Promo code not found". */
export function getPromoCode(id: number, signal?: AbortSignal): Promise<PromoCodeRead> {
  return request<PromoCodeRead>(`/promo-codes/${id}`, { signal });
}

/** Admin: POST /promo-codes -> 201. 409 "Promo code already exists", 422 invalid input. */
export function createPromoCode(data: PromoCodeCreate): Promise<PromoCodeRead> {
  return request<PromoCodeRead>('/promo-codes', { method: 'POST', json: data });
}

/** Admin: PATCH /promo-codes/{id} (the code itself cannot be renamed). */
export function updatePromoCode(id: number, data: PromoCodeUpdate): Promise<PromoCodeRead> {
  return request<PromoCodeRead>(`/promo-codes/${id}`, { method: 'PATCH', json: data });
}

/** Admin: DELETE /promo-codes/{id} -> 204; 409 when it was already used (deactivate it instead). */
export function deletePromoCode(id: number): Promise<void> {
  return request<void>(`/promo-codes/${id}`, { method: 'DELETE' });
}
