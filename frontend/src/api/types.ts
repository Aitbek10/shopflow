/**
 * TypeScript mirrors of the backend schemas (source of truth: /api/v1/openapi.json).
 * Money and other Decimal fields arrive as strings ("24990.00"); dates as ISO-8601 strings.
 */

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
  slug: string;
}

export interface CategoryRead {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  created_at: DateTimeString;
}

export interface CategoryCreate {
  /** 1..120 chars. */
  name: string;
  /** 1..140 chars, ^[a-z0-9]+(?:-[a-z0-9]+)*$ */
  slug: string;
  description?: string | null;
}

export interface CategoryUpdate {
  name?: string | null;
  slug?: string | null;
  description?: string | null;
}

export interface ProductRead {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  price: DecimalString;
  stock: number;
  is_active: boolean;
  image_url: string | null;
  category_id: number | null;
  category: CategoryShort | null;
  created_at: DateTimeString;
  updated_at: DateTimeString;
}

/** Product as embedded in cart items. */
export interface ProductShort {
  id: number;
  name: string;
  slug: string;
  price: DecimalString;
  stock: number;
  is_active: boolean;
  image_url: string | null;
}

export interface ProductCreate {
  /** 1..200 chars. */
  name: string;
  /** 1..220 chars, ^[a-z0-9]+(?:-[a-z0-9]+)*$ */
  slug: string;
  description?: string | null;
  /** >= 0, max 2 decimal places. Number or decimal string. */
  price: number | DecimalString;
  /** >= 0, default 0. */
  stock?: number;
  /** default true. */
  is_active?: boolean;
  /** up to 500 chars. */
  image_url?: string | null;
  category_id?: number | null;
}

export interface ProductUpdate {
  name?: string | null;
  slug?: string | null;
  description?: string | null;
  price?: number | DecimalString | null;
  stock?: number | null;
  is_active?: boolean | null;
  image_url?: string | null;
  category_id?: number | null;
}

export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'name'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export interface ProductListParams extends PageParams {
  /** Case-insensitive search in name and description (max 200 chars). */
  q?: string;
  category_id?: number;
  category_slug?: string;
  min_price?: number | string;
  max_price?: number | string;
  /** true: only stock > 0; false: only out of stock. */
  in_stock?: boolean;
  /** default "newest". */
  sort?: ProductSort;
  /** Admins only: also return inactive products. */
  include_inactive?: boolean;
}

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
  unit_price: DecimalString;
  quantity: number;
  subtotal: DecimalString;
}

export interface OrderRead {
  id: number;
  user_id: number;
  status: OrderStatus;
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
