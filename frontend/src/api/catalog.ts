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
export function listProducts(
  params: ProductListParams = {},
  signal?: AbortSignal,
): Promise<Page<ProductRead>> {
  return request<Page<ProductRead>>('/products', { query: params, signal });
}

/** GET /products/{id} */
export function getProduct(id: number, signal?: AbortSignal): Promise<ProductRead> {
  return request<ProductRead>(`/products/${id}`, { signal });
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
