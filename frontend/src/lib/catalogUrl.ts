import type { ProductSort } from '../api/types';

/**
 * Catalog URL contract (shared by Header, Home and CatalogPage):
 *   /catalog?q=<text>&category=<slug>&min_price=<n>&max_price=<n>&in_stock=1&sort=<ProductSort>&page=<n>
 * All params optional; page is 1-based; sort defaults to "newest".
 */
export interface CatalogUrlParams {
  q?: string | null;
  category?: string | null;
  min_price?: string | number | null;
  max_price?: string | number | null;
  in_stock?: boolean | null;
  sort?: ProductSort | null;
  page?: number | null;
}

export function catalogUrl(params: CatalogUrlParams = {}): string {
  const sp = new URLSearchParams();
  const q = params.q?.trim();
  if (q) sp.set('q', q);
  if (params.category) sp.set('category', params.category);
  if (params.min_price !== undefined && params.min_price !== null && params.min_price !== '') {
    sp.set('min_price', String(params.min_price));
  }
  if (params.max_price !== undefined && params.max_price !== null && params.max_price !== '') {
    sp.set('max_price', String(params.max_price));
  }
  if (params.in_stock) sp.set('in_stock', '1');
  if (params.sort && params.sort !== 'newest') sp.set('sort', params.sort);
  if (params.page && params.page > 1) sp.set('page', String(params.page));
  const qs = sp.toString();
  return qs ? `/catalog?${qs}` : '/catalog';
}

export function productUrl(slug: string): string {
  return `/product/${encodeURIComponent(slug)}`;
}

export function orderUrl(id: number): string {
  return `/account/orders/${id}`;
}
