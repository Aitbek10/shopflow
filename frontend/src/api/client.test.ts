import { describe, expect, it, vi } from 'vitest';
import { mockFetch } from '../test/fetchMock';
import { ApiError, request } from './client';
import { onUnauthorized } from './events';
import { login } from './auth';
import { tokenStore } from './tokenStore';

describe('api client', () => {
  it('sends JSON with the bearer token and parses the response', async () => {
    tokenStore.set('abc');
    const api = mockFetch([{ method: 'POST', path: '/cart/items', body: { ok: true } }]);
    const data = await request<{ ok: boolean }>('/cart/items', { method: 'POST', json: { product_id: 1 } });
    expect(data).toEqual({ ok: true });
    const call = api.calls[0];
    expect(call.headers.authorization).toBe('Bearer abc');
    expect(call.headers['content-type']).toBe('application/json');
    expect(call.body).toEqual({ product_id: 1 });
  });

  it('sends the login as an OAuth2 form without a token', async () => {
    tokenStore.set('old');
    const api = mockFetch([{ method: 'POST', path: '/auth/login', body: { access_token: 't', token_type: 'bearer' } }]);
    await login('a@example.com', 'secret123');
    const call = api.calls[0];
    expect(call.headers.authorization).toBeUndefined();
    expect(call.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(String(call.body)).toBe('username=a%40example.com&password=secret123');
  });

  it('builds query strings skipping empty values', async () => {
    const api = mockFetch([{ path: '/products', body: { items: [], total: 0, limit: 20, offset: 0 } }]);
    await request('/products', { query: { q: 'тест', category_slug: undefined, in_stock: false, min_price: '' } });
    expect(api.calls[0].url).toBe('/api/v1/products?q=%D1%82%D0%B5%D1%81%D1%82&in_stock=false');
  });

  it('throws ApiError with a Russian message and field errors on 422', async () => {
    mockFetch([
      {
        method: 'POST',
        path: '/auth/register',
        status: 422,
        body: {
          detail: [
            { loc: ['body', 'email'], msg: 'value is not a valid email address', type: 'value_error' },
            { loc: ['body', 'password'], msg: 'String should have at least 8 characters', type: 'string_too_short', ctx: { min_length: 8 } },
          ],
        },
      },
    ]);
    const error = await request('/auth/register', { method: 'POST', json: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(422);
    expect(apiError.fieldErrors).toEqual({ email: 'Введите корректный email.', password: 'Минимум 8 симв.' });
    expect(apiError.message).toBe('Проверьте правильность заполнения полей.');
  });

  it('exposes Retry-After on 429', async () => {
    mockFetch([
      {
        method: 'POST',
        path: '/auth/login',
        status: 429,
        headers: { 'Retry-After': '30' },
        body: { detail: 'Too many failed attempts, please try again later' },
      },
    ]);
    const error = (await login('a@example.com', 'x').catch((e: unknown) => e)) as ApiError;
    expect(error.retryAfter).toBe(30);
    expect(error.message).toBe('Слишком много неудачных попыток входа. Попробуйте позже. Повторите через 30 сек.');
  });

  it('emits "unauthorized" only for authenticated requests that get 401', async () => {
    const listener = vi.fn();
    const off = onUnauthorized(listener);
    mockFetch([
      { path: '/users/me', status: 401, body: { detail: 'Could not validate credentials' } },
      { method: 'POST', path: '/auth/login', status: 401, body: { detail: 'Incorrect email or password' } },
    ]);
    await login('a@example.com', 'bad').catch(() => undefined);
    expect(listener).not.toHaveBeenCalled();
    tokenStore.set('expired');
    const error = (await request('/users/me').catch((e: unknown) => e)) as ApiError;
    expect(error.message).toBe('Сессия истекла или недействительна. Войдите снова.');
    expect(listener).toHaveBeenCalledWith({ method: 'GET', path: '/users/me' });
    off();
  });

  it('maps network failures to status 0', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    const error = (await request('/products').catch((e: unknown) => e)) as ApiError;
    expect(error.status).toBe(0);
    expect(error.isNetworkError).toBe(true);
    expect(error.message).toMatch(/Не удалось связаться с сервером/);
  });

  it('returns undefined for 204', async () => {
    mockFetch([{ method: 'DELETE', path: '/cart', status: 204 }]);
    await expect(request('/cart', { method: 'DELETE' })).resolves.toBeUndefined();
  });
});
