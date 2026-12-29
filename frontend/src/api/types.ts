/**
 * TypeScript mirrors of the backend schemas (source of truth: /api/v1/openapi.json).
 * Money and other Decimal fields arrive as strings ("24990.00"); dates as ISO-8601 strings.
 */

import type { Lang } from '../i18n/store';

/** Decimal value serialized as a string, e.g. "24990.00". */
export type DecimalString = string;
/** ISO-8601 date-time string. */
export type DateTimeString = string;

// ---------- Common ----------

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface PageParams {
  /** 1..100, backend default 20. */
  limit?: number;
  /** 0..100000, backend default 0. */
  offset?: number;
}

export interface ValidationErrorItem {
  loc: (string | number)[];
  msg: string;
  type: string;
  input?: unknown;
  ctx?: Record<string, unknown>;
}

export interface HTTPValidationError {
  detail: ValidationErrorItem[];
}

/** Plain error body: {"detail": "..."}. */
export interface ErrorMessage {
  detail: string;
}

export interface HealthResponse {
  [key: string]: string;
}

// ---------- Auth ----------

export interface Token {
  access_token: string;
  token_type: string;
}

/** Roles of the one-click demo login. */
export const DEMO_LOGIN_ROLES = ['customer', 'admin'] as const;
export type DemoLoginRole = (typeof DEMO_LOGIN_ROLES)[number];

/** GET /auth/demo-login */
export interface DemoLoginStatus {
  enabled: boolean;
}

/** POST /auth/demo-login body. */
export interface DemoLoginRequest {
  role: DemoLoginRole;
}

/** Body_login_api_v1_auth_login_post (sent as application/x-www-form-urlencoded). */
export interface LoginForm {
  /** The user's email. */
  username: string;
  password: string;
  grant_type?: 'password' | null;
  scope?: string;
  client_id?: string | null;
  client_secret?: string | null;
}

// ---------- Users ----------

export interface UserRead {
  id: number;
  email: string;
  full_name: string | null;
  is_active: boolean;
  is_admin: boolean;
  /**
   * One-click demo account: a temporary personal demo shopper, or the shared READ-ONLY demo admin.
   * Demo accounts cannot change their profile, log in with a password or write reviews.
   */
  is_demo: boolean;
  created_at: DateTimeString;
}

export interface UserCreate {
  email: string;
  /** 8..72 bytes (UTF-8). */
  password: string;
  full_name?: string | null;
}

/** PATCH /users/me. Changing `password` requires `current_password`. */
export interface UserUpdate {
  full_name?: string | null;
  password?: string | null;
  current_password?: string | null;
}

/** Response of PATCH /users/me: the user plus a NEW token when the password was changed. */
export interface UserMeUpdated extends UserRead {
  access_token?: string | null;
  token_type?: string | null;
}

export interface UserAdminUpdate {
  full_name?: string | null;
  is_active?: boolean | null;
  is_admin?: boolean | null;
}

// ---------- Catalog ----------

export interface CategoryShort {
  id: number;
  name: string;
  /** English name; null: not translated, show `name` (see lib/localized.ts). */
  name_en?: string | null;
  slug: string;
}

export interface CategoryRead {
  id: number;
  name: string;
  name_en?: string | null;
  slug: string;
  description: string | null;
  description_en?: string | null;
  created_at: DateTimeString;
}

export interface CategoryCreate {
  /** 1..120 chars. */
  name: string;
  name_en?: string | null;
  /** 1..140 chars, ^[a-z0-9]+(?:-[a-z0-9]+)*$ */
  slug: string;
  description?: string | null;
  description_en?: string | null;
}

export interface CategoryUpdate {
  name?: string | null;
  name_en?: string | null;
  slug?: string | null;
  description?: string | null;
  description_en?: string | null;
}

/** One row of a product's specifications (comparison table). */
export interface ProductSpec {
  /** 1..60 chars, unique per product (case-insensitive). */
  name: string;
  /** English texts; absent when not translated. */
  name_en?: string;
  value_en?: string;
  /** 1..200 chars. */
  value: string;
}

/** Backend limits of `specs`. */
export const PRODUCT_SPECS_MAX = 30;
export const PRODUCT_SPEC_NAME_MAX = 60;
export const PRODUCT_SPEC_VALUE_MAX = 200;

export interface ProductRead {
  id: number;
  name: string;
  name_en?: string | null;
  slug: string;
  description: string | null;
  description_en?: string | null;
  price: DecimalString;
  stock: number;
  is_active: boolean;
  image_url: string | null;
  category_id: number | null;
  category: CategoryShort | null;
  /** Average rating like "4.33", or null when there are no reviews. */
  rating_avg: DecimalString | null;
  reviews_count: number;
  /** Specifications in display order (always present, may be empty). */
  specs: ProductSpec[];
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

/** Product as embedded in cart items. */
export interface ProductShort {
  id: number;
  name: string;
  name_en?: string | null;
  slug: string;
  price: DecimalString;
  stock: number;
  is_active: boolean;
  image_url: string | null;
  rating_avg?: DecimalString | null;
  reviews_count?: number;
}

export interface ProductCreate {
  /** 1..200 chars. */
  name: string;
  name_en?: string | null;
  /** 1..220 chars, ^[a-z0-9]+(?:-[a-z0-9]+)*$ */
  slug: string;
  description?: string | null;
  description_en?: string | null;
  /** >= 0, max 2 decimal places. Number or decimal string. */
  price: number | DecimalString;
  /** >= 0, default 0. */
  stock?: number;
  /** default true. */
  is_active?: boolean;
  /** up to 500 chars. */
  image_url?: string | null;
  category_id?: number | null;
  /** At most 30 rows; default []. */
  specs?: ProductSpec[];
}

export interface ProductUpdate {
  name?: string | null;
  name_en?: string | null;
  slug?: string | null;
  description?: string | null;
  description_en?: string | null;
  price?: number | DecimalString | null;
  stock?: number | null;
  is_active?: boolean | null;
  image_url?: string | null;
  category_id?: number | null;
  /** Replaces the whole list (null is rejected: send [] to clear). */
  specs?: ProductSpec[];
}

/** "rating": best average first, more reviews win a tie, unrated products last. */
export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'name', 'rating'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export interface ProductListParams extends PageParams {
  /** Case-insensitive search in name and description, in both languages (max 200 chars). */
  q?: string;
  category_id?: number;
  category_slug?: string;
  min_price?: number | string;
  max_price?: number | string;
  /** true: only stock > 0; false: only out of stock. */
  in_stock?: boolean;
  /** default "newest". */
  sort?: ProductSort;
  /** Language of the names that `sort: "name"` orders by, default "ru". */
  lang?: Lang;
  /** Admins only: also return inactive products. */
  include_inactive?: boolean;
}

/** GET /products/by-ids accepts at most this many ids (more -> 422). */
export const PRODUCTS_BY_IDS_MAX = 24;
/** GET /products/{id}/similar: limit 1..12. */
export const SIMILAR_PRODUCTS_MAX = 12;

// ---------- Search suggestions ----------

/** Product option of GET /products/suggest. */
export interface ProductSuggestion {
  id: number;
  name: string;
  name_en?: string | null;
  slug: string;
  price: DecimalString;
  image_url: string | null;
  category: CategoryShort | null;
}

/** GET /products/suggest?q=&limit= */
export interface SearchSuggestions {
  products: ProductSuggestion[];
  categories: CategoryShort[];
  /**
   * Corrected query when the results came from the keyboard-layout fix or typo-tolerant matching
   * ("Возможно, вы искали: …"); null for plain matches.
   */
  did_you_mean: string | null;
}

/** q: 1..100 chars; limit 1..10. */
export const SUGGEST_QUERY_MAX = 100;
export const SUGGEST_LIMIT_MAX = 10;

// ---------- Cart ----------

export interface CartItemRead {
  product_id: number;
  quantity: number;
  product: ProductShort;
  subtotal: DecimalString;
}

export interface CartRead {
  items: CartItemRead[];
  total_quantity: number;
  total_amount: DecimalString;
}

export interface CartItemAdd {
  product_id: number;
  /** 1..100, default 1. Quantities add up with what is already in the cart. */
  quantity?: number;
}

export interface CartItemUpdate {
  /** 1..100. */
  quantity: number;
}

// ---------- Orders ----------

export const ORDER_STATUSES = ['pending', 'paid', 'shipped', 'delivered', 'cancelled'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface OrderItemRead {
  /** null when the product was deleted later (name/price are snapshots). */
  product_id: number | null;
  product_name: string;
  product_name_en?: string | null;
  unit_price: DecimalString;
  quantity: number;
  subtotal: DecimalString;
}

export interface OrderRead {
  id: number;
  user_id: number;
  status: OrderStatus;
  /** Items before the discount. */
  subtotal: DecimalString;
  discount_amount: DecimalString;
  /** The applied promo code (upper-case snapshot), or null. */
  promo_code: string | null;
  /** subtotal - discount_amount. */
  total_amount: DecimalString;
  shipping_address: string;
  contact_phone: string | null;
  comment: string | null;
  items: OrderItemRead[];
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export interface OrderCreate {
  /** 5..1000 chars. */
  shipping_address: string;
  /** up to 32 chars. */
  contact_phone?: string | null;
  /** up to 2000 chars. */
  comment?: string | null;
  /** Optional promo code (<= 64 chars, case-insensitive, blank = none). */
  promo_code?: string | null;
}

export interface OrderStatusUpdate {
  status: OrderStatus;
}

export interface OrderListParams extends PageParams {
  status?: OrderStatus;
}

export interface AdminOrderListParams extends OrderListParams {
  user_id?: number;
}

export type UserListParams = PageParams;

// ---------- Product images (admin upload) ----------

/** Content types accepted by PUT /products/{id}/image (max 2 MB, SVG is never accepted). */
export const PRODUCT_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export type ProductImageType = (typeof PRODUCT_IMAGE_TYPES)[number];
/** 2 MB, the backend limit (nginx allows a bit more so the API answers with a JSON 413). */
export const PRODUCT_IMAGE_MAX_BYTES = 2 * 1024 * 1024;

// ---------- Favorites ----------

/** Max favorites per user (409 above). */
export const FAVORITES_LIMIT = 200;

export type FavoriteListParams = PageParams;

// ---------- Reviews ----------

export const REVIEW_TEXT_MAX = 2000;
export type ReviewRating = 1 | 2 | 3 | 4 | 5;

export interface ReviewRead {
  id: number;
  product_id: number;
  rating: number;
  text: string | null;
  /** The author's full_name, or "Покупатель" (the email is never returned). */
  author_name: string;
  /** The author has a non-cancelled order with this product. */
  verified_purchase: boolean;
  /** Written by the caller (always false for anonymous requests). */
  is_own: boolean;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export interface RatingSummary {
  /** "4.50", or null when there are no reviews. */
  average: DecimalString | null;
  count: number;
  /** Reviews per star, keys "1".."5" (all present). */
  distribution: Record<string, number>;
}

/** GET /products/{id}/reviews */
export interface ProductReviews extends Page<ReviewRead> {
  summary: RatingSummary;
  /** The caller's own review of this product (anywhere in the list), or null. */
  my_review: ReviewRead | null;
}

export interface ReviewCreate {
  /** 1..5 */
  rating: number;
  /** <= 2000 chars, trimmed, empty -> null. */
  text?: string | null;
}

export interface ReviewUpdate {
  rating?: number;
  text?: string | null;
}

export type ReviewListParams = PageParams;

/** Admin moderation list item (GET /reviews). */
export interface ReviewAdminRead {
  id: number;
  product_id: number;
  product_name: string;
  product_name_en?: string | null;
  product_slug: string;
  user_id: number;
  author_email: string;
  author_name: string;
  rating: number;
  text: string | null;
  /** The author has a non-cancelled order with this product. */
  verified_purchase: boolean;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export interface AdminReviewListParams extends PageParams {
  product_id?: number;
  /** 1..5 */
  rating?: number;
}

// ---------- Promo codes ----------

export const DISCOUNT_TYPES = ['percent', 'fixed'] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export interface PromoCodeRead {
  id: number;
  code: string;
  description: string | null;
  discount_type: DiscountType;
  /** Percent (1..90) or a fixed amount. */
  value: DecimalString;
  min_order_total: DecimalString;
  max_uses: number | null;
  used_count: number;
  valid_from: DateTimeString | null;
  valid_until: DateTimeString | null;
  is_active: boolean;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

export interface PromoCodeCreate {
  /** 3..32 chars: A-Z 0-9 _ - (upper-cased by the backend). */
  code: string;
  /** <= 255 chars. */
  description?: string | null;
  discount_type: DiscountType;
  /** percent: 1..90; fixed: > 0. */
  value: number | DecimalString;
  /** >= 0, default 0. */
  min_order_total?: number | DecimalString;
  /** >= 1 or null (unlimited). */
  max_uses?: number | null;
  /** Timezone-aware ISO date-time. */
  valid_from?: DateTimeString | null;
  valid_until?: DateTimeString | null;
  /** default true. */
  is_active?: boolean;
}

/** PATCH /promo-codes/{id}: every field except `code` (a sent code is ignored). */
export type PromoCodeUpdate = Partial<Omit<PromoCodeCreate, 'code'>>;

export type PromoCodeListParams = PageParams;

/** POST /cart/promo-code/check: what the code would do to the current cart. */
export interface PromoCodeQuote {
  code: string;
  description: string | null;
  discount_type: DiscountType;
  value: DecimalString;
  discount_amount: DecimalString;
  subtotal: DecimalString;
  total: DecimalString;
}

// ---------- Sales statistics (admin) ----------

export const STATS_PERIODS = [7, 30, 90] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];

export interface DailySales {
  /** YYYY-MM-DD (UTC). */
  date: string;
  /** Non-cancelled orders created that day. */
  orders: number;
  /** Paid / shipped / delivered orders, after discounts. */
  revenue: DecimalString;
}

export interface SalesTotals {
  orders: number;
  revenue: DecimalString;
  average_order: DecimalString;
  cancelled: number;
}

export interface TopProduct {
  /** null when the product was deleted since. */
  product_id: number | null;
  name: string;
  name_en?: string | null;
  quantity: number;
  /** Item prices before order-level discounts. */
  revenue: DecimalString;
}

export interface SalesStats {
  /** YYYY-MM-DD */
  from: string;
  to: string;
  /** One entry per day of the period (days without orders included). */
  days: DailySales[];
  totals: SalesTotals;
  by_status: Record<OrderStatus, number>;
  /** At most 5. */
  top_products: TopProduct[];
}

// ---------- Password reset ----------

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetConfirm {
  token: string;
  /** 8..72 chars and <= 72 bytes. */
  new_password: string;
}

/** {"detail": "..."} informational response (202 of the reset request). */
export interface MessageResponse {
  detail: string;
}
