import { request } from './client';
import type {
  AdminReviewListParams,
  Page,
  ProductReviews,
  ReviewAdminRead,
  ReviewCreate,
  ReviewListParams,
  ReviewRead,
  ReviewUpdate,
} from './types';

/**
 * GET /products/{id}/reviews (public; admins also see inactive products): newest first, with the
 * rating summary and the caller's own review (`my_review`). 404 "Product not found".
 */
export function listProductReviews(
  productId: number,
  params: ReviewListParams = {},
  signal?: AbortSignal,
): Promise<ProductReviews> {
  return request<ProductReviews>(`/products/${productId}/reviews`, { query: params, signal });
}

/** POST /products/{id}/reviews -> 201. 409 "You have already reviewed this product", 404 for inactive products. */
export function createReview(productId: number, data: ReviewCreate): Promise<ReviewRead> {
  return request<ReviewRead>(`/products/${productId}/reviews`, { method: 'POST', json: data });
}

/** PATCH /reviews/{id} (author only: 403 "You can only change your own reviews", admins included). */
export function updateReview(id: number, data: ReviewUpdate): Promise<ReviewRead> {
  return request<ReviewRead>(`/reviews/${id}`, { method: 'PATCH', json: data });
}

/** DELETE /reviews/{id} -> 204 (the author or an admin). */
export function deleteReview(id: number): Promise<void> {
  return request<void>(`/reviews/${id}`, { method: 'DELETE' });
}

/** Admin: GET /reviews (moderation list, newest first; filters product_id, rating). */
export function listAllReviews(
  params: AdminReviewListParams = {},
  signal?: AbortSignal,
): Promise<Page<ReviewAdminRead>> {
  return request<Page<ReviewAdminRead>>('/reviews', { query: params, signal });
}
