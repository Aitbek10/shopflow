/**
 * Minimal fetch mock for API tests.
 *
 *   const api = mockFetch([
 *     { method: 'GET', path: '/products', body: page(products) },
 *     { method: 'POST', path: '/cart/items', status: 400, body: { detail: 'Not enough stock' } },
 *     { method: 'GET', path: /^\/products\/slug\//, body: (req) => products.find(...) },
 *   ]);
 *   ...
 *   expect(api.calls).toContainEqual(expect.objectContaining({ method: 'POST', path: '/cart/items' }));
 *
 * `path` is matched against the URL path WITHOUT the "/api/v1" prefix and without the query string.
 * Unmatched requests get 500 {"detail": "Unhandled mock request: ..."}.
 */
import { vi } from 'vitest';
import { API_BASE } from '../api/client';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface MockRequest {
  method: HttpMethod;
  url: string;
  /** Path without API_BASE and query, e.g. "/products/1". */
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  /** Parsed JSON body, URLSearchParams for form bodies, or undefined. */
  body: unknown;
}

export interface MockRoute {
  method?: HttpMethod;
  path: string | RegExp;
  status?: number;
  /** JSON payload, or a function computing it from the request. */
  body?: ((req: MockRequest) => unknown) | object | string | number | boolean | null;
  headers?: Record<string, string>;
  /** Use only for the first matching request. */
  once?: boolean;
  /** Delay in ms before responding. */
  delay?: number;
}

function normalizeHeaders(init?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!init) return out;
  new Headers(init).forEach((value, key) => {
    out[key.toLowerCase()] = value;
  });
  return out;
}

export function mockFetch(routes: MockRoute[] = []) {
  const active = [...routes];
  const calls: MockRequest[] = [];

  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const url = new URL(rawUrl, 'http://localhost');
    const method = ((init?.method ?? 'GET').toUpperCase()) as HttpMethod;
    const path = url.pathname.startsWith(API_BASE) ? url.pathname.slice(API_BASE.length) || '/' : url.pathname;
    const headers = normalizeHeaders(init?.headers);
    let body: unknown;
    if (typeof init?.body === 'string') {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    } else if (init?.body instanceof URLSearchParams) {
      body = init.body;
    }
    const req: MockRequest = { method, url: url.pathname + url.search, path, query: url.searchParams, headers, body };
    calls.push(req);

    const index = active.findIndex(
      (r) => (r.method ?? 'GET') === method && (typeof r.path === 'string' ? r.path === path : r.path.test(path)),
    );
    if (index === -1) {
      return new Response(JSON.stringify({ detail: `Unhandled mock request: ${method} ${path}` }), {
        status: 500,
        headers: { 'content-type': 'application/json' },
      });
    }
    const route = active[index];
    if (route.once) active.splice(index, 1);
    if (route.delay) await new Promise((r) => setTimeout(r, route.delay));
    const status = route.status ?? 200;
    const payload = typeof route.body === 'function' ? (route.body as (r: MockRequest) => unknown)(req) : route.body;
    const noBody = status === 204 || payload === undefined;
    return new Response(noBody ? null : JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json', ...route.headers },
    });
  });

  return {
    calls,
    spy,
    /** Add more routes later (they take precedence over earlier ones). */
    use(...more: MockRoute[]) {
      active.unshift(...more);
    },
    /** Calls filtered by method + path. */
    callsTo(method: HttpMethod, path: string | RegExp) {
      return calls.filter((c) => c.method === method && (typeof path === 'string' ? c.path === path : path.test(c.path)));
    },
  };
}
