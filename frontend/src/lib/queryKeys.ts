import type {
  AdminOrderListParams,
  AdminReviewListParams,
  FavoriteListParams,
  OrderListParams,
  ProductListParams,
  PromoCodeListParams,
  ReviewListParams,
  StatsPeriod,
  UserListParams,
} from '../api/types';
import type { Lang } from '../i18n';

/**
 * Central react-query keys. Invalidate by prefix, e.g.
 *   queryClient.invalidateQueries({ queryKey: queryKeys.products.all })
 */
export const queryKeys = {
  me: ['me'] as const,

  categories: {
    all: ['categories'] as const,
    list: () => ['categories', 'list'] as const,
    detail: (id: number) => ['categories', 'detail', id] as const,
  },

  products: {
    all: ['products'] as const,
    lists: () => ['products', 'list'] as const,
    list: (params: ProductListParams) => ['products', 'list', params] as const,
    detail: (id: number) => ['products', 'detail', id] as const,
    bySlug: (slug: string) => ['products', 'slug', slug] as const,
    similar: (id: number, limit: number) => ['products', 'similar', id, limit] as const,
    /** Products in the given order (recently viewed, comparison). */
    byIds: (ids: readonly number[]) => ['products', 'by-ids', ids.join(',')] as const,
    /** Search suggestions (the query is normalized: trimmed and lower-cased). */
    suggest: (q: string, limit: number, lang: Lang) => ['products', 'suggest', q, limit, lang] as const,
  },

  /** GET /auth/demo-login (is the one-click demo login enabled). */
  demoLogin: ['demo-login'] as const,

  cart: ['cart'] as const,

  orders: {
    all: ['orders'] as const,
    mine: (params: OrderListParams = {}) => ['orders', 'mine', params] as const,
    detail: (id: number) => ['orders', 'detail', id] as const,
    admin: (params: AdminOrderListParams = {}) => ['orders', 'admin', params] as const,
  },

  users: {
    all: ['users'] as const,
    list: (params: UserListParams = {}) => ['users', 'list', params] as const,
    detail: (id: number) => ['users', 'detail', id] as const,
  },

  /** The current user's favorites (removed on logout). */
  favorites: {
    all: ['favorites'] as const,
    ids: () => ['favorites', 'ids'] as const,
    list: (params: FavoriteListParams = {}) => ['favorites', 'list', params] as const,
  },

  reviews: {
    all: ['reviews'] as const,
    /** Public list of one product (depends on the caller: is_own / my_review). */
    product: (productId: number, params: ReviewListParams = {}) => ['reviews', 'product', productId, params] as const,
    productAll: (productId: number) => ['reviews', 'product', productId] as const,
    admin: (params: AdminReviewListParams = {}) => ['reviews', 'admin', params] as const,
  },

  promoCodes: {
    all: ['promo-codes'] as const,
    list: (params: PromoCodeListParams = {}) => ['promo-codes', 'list', params] as const,
    detail: (id: number) => ['promo-codes', 'detail', id] as const,
    /** Quote of a code for the current cart (`cartKey` changes with the cart contents). */
    quote: (code: string, cartKey: string) => ['promo-codes', 'quote', code, cartKey] as const,
  },

  stats: {
    all: ['stats'] as const,
    sales: (days: StatsPeriod) => ['stats', 'sales', days] as const,
  },
} as const;
