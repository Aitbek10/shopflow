import { describe, expect, it } from 'vitest';
import { mockFetch } from '../test/fetchMock';
import { makeProduct } from '../test/fixtures';
import * as authApi from './auth';
import * as catalogApi from './catalog';
import * as favoritesApi from './favorites';
import * as promoCodesApi from './promoCodes';
import * as reviewsApi from './reviews';
import * as statsApi from './stats';
import { tokenStore } from './tokenStore';

describe('new API functions', () => {
  it('uploads a product image as the raw body with its content type', async () => {
    tokenStore.set('admin-token');
    const api = mockFetch([
      { method: 'PUT', path: '/products/7/image', body: makeProduct({ id: 7, image_url: '/api/v1/products/7/image?v=abc' }) },
    ]);
    const file = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const product = await catalogApi.uploadProductImage(7, file);
    expect(product.image_url).toContain('/image?v=');
    const call = api.callsTo('PUT', '/products/7/image')[0];
    expect(call.headers['content-type']).toBe('image/png');
    expect(call.headers.authorization).toBe('Bearer admin-token');
    const init = api.spy.mock.calls[0][1];
    expect(init?.body).toBe(file);
  });

  it('calls the favorites, reviews, promo and stats endpoints', async () => {
    const api = mockFetch([
      { method: 'PUT', path: '/favorites/5', status: 204 },
      { method: 'DELETE', path: '/favorites/5', status: 204 },
      { path: '/favorites/ids', body: [5] },
      { path: '/products/5/reviews', body: { items: [], total: 0, limit: 5, offset: 0, summary: {}, my_review: null } },
      { method: 'POST', path: '/products/5/reviews', status: 201, body: { id: 1 } },
      { method: 'PATCH', path: '/reviews/1', body: { id: 1 } },
      { method: 'DELETE', path: '/reviews/1', status: 204 },
      { method: 'POST', path: '/cart/promo-code/check', body: { code: 'DEMO10' } },
      { path: '/stats/sales', body: { days: [] } },
    ]);
    await favoritesApi.addFavorite(5);
    await favoritesApi.removeFavorite(5);
    expect(await favoritesApi.getFavoriteIds()).toEqual([5]);
    await reviewsApi.listProductReviews(5, { limit: 5, offset: 5 });
    await reviewsApi.createReview(5, { rating: 4, text: null });
    await reviewsApi.updateReview(1, { rating: 5 });
    await reviewsApi.deleteReview(1);
    await promoCodesApi.checkPromoCode('demo10');
    await statsApi.getSalesStats(7);

    expect(api.callsTo('GET', '/products/5/reviews')[0].query.get('offset')).toBe('5');
    expect(api.callsTo('POST', '/products/5/reviews')[0].body).toEqual({ rating: 4, text: null });
    expect(api.callsTo('POST', '/cart/promo-code/check')[0].body).toEqual({ code: 'demo10' });
    expect(api.callsTo('GET', '/stats/sales')[0].query.get('days')).toBe('7');
  });

  it('sends password reset requests without the stored token', async () => {
    tokenStore.set('some-token');
    const api = mockFetch([
      { method: 'POST', path: '/auth/password-reset/request', status: 202, body: { detail: 'ok' } },
      { method: 'POST', path: '/auth/password-reset/confirm', status: 204 },
    ]);
    await authApi.requestPasswordReset('  user@example.com ');
    await authApi.confirmPasswordReset('t'.repeat(43), 'new-password-1');
    const [req, confirm] = api.calls;
    expect(req.body).toEqual({ email: 'user@example.com' });
    expect(req.headers.authorization).toBeUndefined();
    expect(confirm.body).toEqual({ token: 't'.repeat(43), new_password: 'new-password-1' });
    expect(confirm.headers.authorization).toBeUndefined();
  });
});
