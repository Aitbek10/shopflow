import { request } from './client';
import type { CartItemAdd, CartRead } from './types';

/** GET /cart (auth). */
export function getCart(signal?: AbortSignal): Promise<CartRead> {
  return request<CartRead>('/cart', { signal });
}

/** POST /cart/items - quantities ADD UP with the existing line; 400 "Not enough stock". */
export function addCartItem(data: CartItemAdd): Promise<CartRead> {
  return request<CartRead>('/cart/items', { method: 'POST', json: data });
}

/** PATCH /cart/items/{product_id} - sets the quantity (1..100). */
export function updateCartItem(productId: number, quantity: number): Promise<CartRead> {
  return request<CartRead>(`/cart/items/${productId}`, { method: 'PATCH', json: { quantity } });
}

/** DELETE /cart/items/{product_id} -> CartRead. */
export function removeCartItem(productId: number): Promise<CartRead> {
  return request<CartRead>(`/cart/items/${productId}`, { method: 'DELETE' });
}

/** DELETE /cart -> 204. */
export function clearCart(): Promise<void> {
  return request<void>('/cart', { method: 'DELETE' });
}
