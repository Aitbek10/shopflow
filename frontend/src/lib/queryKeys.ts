import type {
  AdminOrderListParams,
  OrderListParams,
  ProductListParams,
  UserListParams,
} from '../api/types';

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
  },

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
} as const;
