/** Test fixtures matching src/api/types.ts (fictional demo data). */
import type {
  CartItemRead,
  CartRead,
  CategoryRead,
  OrderRead,
  OrderStatus,
  Page,
  ProductRead,
  ProductShort,
  UserRead,
} from '../api/types';
import type { CartLine } from '../cart/CartContext';
import { multiplyMoney, toDecimalString } from '../lib/format';

const CREATED = '2026-12-19T19:10:28.981355Z';

export const categories: CategoryRead[] = [
  { id: 3, name: 'Аудио', slug: 'audio', description: 'Наушники и портативная акустика.', created_at: CREATED },
  { id: 2, name: 'Ноутбуки', slug: 'laptops', description: 'Ноутбуки для работы, учёбы и игр.', created_at: CREATED },
  { id: 1, name: 'Смартфоны', slug: 'smartphones', description: 'Смартфоны на любой бюджет.', created_at: CREATED },
  { id: 4, name: 'Умный дом', slug: 'smart-home', description: 'Устройства для умного дома.', created_at: CREATED },
];

export function categoryShort(slug: string) {
  const c = categories.find((x) => x.slug === slug) ?? categories[0];
  return { id: c.id, name: c.name, slug: c.slug };
}

let nextId = 1000;

export function makeProduct(overrides: Partial<ProductRead> = {}): ProductRead {
  const id = overrides.id ?? nextId++;
  const category = overrides.category === undefined ? categoryShort('smartphones') : overrides.category;
  return {
    id,
    name: `Тестовый товар ${id}`,
    slug: `test-product-${id}`,
    description: 'Вымышленный товар для тестов.',
    price: '9990.00',
    stock: 10,
    is_active: true,
    image_url: null,
    category_id: category?.id ?? null,
    category,
    created_at: CREATED,
    updated_at: CREATED,
    ...overrides,
  };
}

export const products: ProductRead[] = [
  makeProduct({ id: 1, name: 'Смартфон Nova X1', slug: 'nova-x1', price: '24990.00', stock: 15, category: categoryShort('smartphones') }),
  makeProduct({ id: 2, name: 'Смартфон Nova Lite', slug: 'nova-lite', price: '14990.00', stock: 0, category: categoryShort('smartphones') }),
  makeProduct({ id: 5, name: 'Ноутбук Aero 14', slug: 'aero-14', price: '79990.00', stock: 5, category: categoryShort('laptops') }),
  makeProduct({ id: 8, name: 'Наушники Pulse ANC', slug: 'pulse-anc', price: '8990.00', stock: 40, category: categoryShort('audio') }),
  makeProduct({ id: 11, name: 'Умная лампа Lumi E27', slug: 'lumi-e27', price: '990.00', stock: 98, category: categoryShort('smart-home') }),
];

export function toShort(p: ProductRead): ProductShort {
  return { id: p.id, name: p.name, slug: p.slug, price: p.price, stock: p.stock, is_active: p.is_active, image_url: p.image_url };
}

export function page<T>(items: T[], overrides: Partial<Page<T>> = {}): Page<T> {
  return { items, total: items.length, limit: 20, offset: 0, ...overrides };
}

export function makeCartItem(product: ProductRead, quantity = 1): CartItemRead {
  return {
    product_id: product.id,
    quantity,
    product: toShort(product),
    subtotal: toDecimalString(multiplyMoney(product.price, quantity)),
  };
}

export function makeCart(lines: [ProductRead, number][] = []): CartRead {
  const items = lines.map(([p, q]) => makeCartItem(p, q));
  return {
    items,
    total_quantity: items.reduce((a, i) => a + i.quantity, 0),
    total_amount: toDecimalString(items.reduce((a, i) => a + Number(i.subtotal), 0)),
  };
}

/** CartLine (useCart().items shape) for fake carts. */
export function makeCartLine(product: ProductRead, quantity = 1): CartLine {
  return {
    productId: product.id,
    quantity,
    product: { ...toShort(product), category_slug: product.category?.slug ?? null },
    subtotal: multiplyMoney(product.price, quantity),
    maxQuantity: Math.max(1, Math.min(product.stock, 100)),
    available: product.is_active && product.stock > 0,
  };
}

export const customerUser: UserRead = {
  id: 2,
  email: 'fe-test-customer@example.com',
  full_name: 'Тестовый Покупатель',
  is_active: true,
  is_admin: false,
  created_at: CREATED,
};

export const adminUser: UserRead = {
  id: 1,
  email: 'admin@example.com',
  full_name: 'Администратор',
  is_active: true,
  is_admin: true,
  created_at: CREATED,
};

export function makeOrder(overrides: Partial<OrderRead> = {}, status: OrderStatus = 'pending'): OrderRead {
  const items = overrides.items ?? [
    { product_id: 1, product_name: 'Смартфон Nova X1', unit_price: '24990.00', quantity: 1, subtotal: '24990.00' },
    { product_id: 8, product_name: 'Наушники Pulse ANC', unit_price: '8990.00', quantity: 2, subtotal: '17980.00' },
  ];
  return {
    id: 42,
    user_id: customerUser.id,
    status,
    total_amount: toDecimalString(items.reduce((a, i) => a + Number(i.subtotal), 0)),
    shipping_address: 'г. Демоград, ул. Тестовая, д. 1',
    contact_phone: null,
    comment: null,
    items,
    created_at: '2026-12-20T10:00:00Z',
    updated_at: '2026-12-20T10:00:00Z',
    ...overrides,
  };
}

export const orders: OrderRead[] = [
  makeOrder({ id: 42 }, 'pending'),
  makeOrder({ id: 41 }, 'paid'),
  makeOrder({ id: 40 }, 'shipped'),
  makeOrder({ id: 39 }, 'delivered'),
  makeOrder({ id: 38 }, 'cancelled'),
];

export const token = 'header.eyJzdWIiOiIyIiwiZXhwIjo0MTAyNDQ0ODAwfQ.signature';
