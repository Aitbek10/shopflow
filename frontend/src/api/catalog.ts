import type { Lang } from '../i18n';
import { request } from './client';
import type {
  CategoryCreate,
  CategoryRead,
  CategoryUpdate,
  HealthResponse,
  Page,
  ProductCreate,
  ProductListParams,
  ProductRead,
  ProductUpdate,
  SearchSuggestions,
} from './types';

// ---------- Categories (public read, admin write) ----------

/** GET /categories (all categories, not paginated). */
export function listCategories(signal?: AbortSignal): Promise<CategoryRead[]> {
  return request<CategoryRead[]>('/categories', { signal });
}

/** GET /categories/{id} */
export function getCategory(id: number, signal?: AbortSignal): Promise<CategoryRead> {
  return request<CategoryRead>(`/categories/${id}`, { signal });
}

/** Admin: POST /categories -> 201. 409 on duplicate name/slug. */
export function createCategory(data: CategoryCreate): Promise<CategoryRead> {
  return request<CategoryRead>('/categories', { method: 'POST', json: data });
}

/** Admin: PATCH /categories/{id} */
export function updateCategory(id: number, data: CategoryUpdate): Promise<CategoryRead> {
  return request<CategoryRead>(`/categories/${id}`, { method: 'PATCH', json: data });
}

/** Admin: DELETE /categories/{id} -> 204. Products are kept (their category becomes null). */
export function deleteCategory(id: number): Promise<void> {
  return request<void>(`/categories/${id}`, { method: 'DELETE' });
}

// ---------- Products (public read, admin write) ----------

/**
 * GET /products (Page). Filters: q, category_id, category_slug, min_price, max_price,
 * in_stock, sort (newest|price_asc|price_desc|name), limit (<=100), offset, include_inactive (admin).
 */
export function listProducts(params: ProductListParams = {}, signal?: AbortSignal): Promise<Page<ProductRead>> {
  return request<Page<ProductRead>>('/products', { query: params, signal });
}

/** GET /products/{id} */
export function getProduct(id: number, signal?: AbortSignal): Promise<ProductRead> {
  return request<ProductRead>(`/products/${id}`, { signal });
}

/**
 * GET /products/{id}/similar?limit= (1..12): active products, never the product itself; same category first
 * (in stock, then rating, then closeness of price), padded with other products. 404 "Product not found".
 */
export function getSimilarProducts(id: number, limit = 4, signal?: AbortSignal): Promise<ProductRead[]> {
  return request<ProductRead[]>(`/products/${id}/similar`, { query: { limit }, signal });
}

/**
 * GET /products/by-ids?ids=3,1,7 -> products in the requested order (max 24 ids, more -> 422).
 * Unknown ids and (for non-admins) inactive products are skipped silently; duplicates collapsed.
 */
export function getProductsByIds(ids: readonly number[], signal?: AbortSignal): Promise<ProductRead[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return request<ProductRead[]>('/products/by-ids', { query: { ids: ids.join(',') }, signal });
}

/**
 * GET /products/suggest?q=&limit=&lang= (q 1..100 chars, limit 1..10): search-as-you-type suggestions with
 * keyboard-layout and typo correction (`did_you_mean`, a product name in `lang`).
 */
export function suggestProducts(
  q: string,
  limit = 6,
  lang: Lang = 'ru',
  signal?: AbortSignal,
): Promise<SearchSuggestions> {
  return request<SearchSuggestions>('/products/suggest', { query: { q, limit, lang }, signal });
}

/** GET /products/slug/{slug} (404 for inactive products unless admin). */
export function getProductBySlug(slug: string, signal?: AbortSignal): Promise<ProductRead> {
  return request<ProductRead>(`/products/slug/${encodeURIComponent(slug)}`, { signal });
}

/** Admin: POST /products -> 201. 409 on duplicate slug, 400 "Category not found". */
export function createProduct(data: ProductCreate): Promise<ProductRead> {
  return request<ProductRead>('/products', { method: 'POST', json: data });
}

/** Admin: PATCH /products/{id} */
export function updateProduct(id: number, data: ProductUpdate): Promise<ProductRead> {
  return request<ProductRead>(`/products/${id}`, { method: 'PATCH', json: data });
}

/** Admin: DELETE /products/{id} -> 204 (hard delete; order items keep their snapshot). */
export function deleteProduct(id: number): Promise<void> {
  return request<void>(`/products/${id}`, { method: 'DELETE' });
}

// ---------- Health ----------

/** GET /health */
export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>('/health', { signal, auth: false });
}

// ---------- Product images (admin) ----------

/**
 * Admin: PUT /products/{id}/image - the raw file as the body (PNG, JPEG or WebP, max 2 MB).
 * `image_url` becomes "/api/v1/products/{id}/image?v=<hash>". Check the file first with
 * `validateProductImageFile` (lib/productImages). Errors: 400 empty, 413 too large,
 * 415 unsupported type / content mismatch, 409 concurrent change.
 */
export function uploadProductImage(id: number, file: Blob): Promise<ProductRead> {
  return request<ProductRead>(`/products/${id}/image`, {
    method: 'PUT',
    body: file,
    contentType: file.type,
  });
}

/** Admin: DELETE /products/{id}/image - demo products get their demo art back, others null. Idempotent. */
export function deleteProductImage(id: number): Promise<ProductRead> {
  return request<ProductRead>(`/products/${id}/image`, { method: 'DELETE' });
}
