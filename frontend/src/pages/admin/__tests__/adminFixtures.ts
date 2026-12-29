/** Test data for the admin pages (promo codes, reviews, sales statistics). */
import type { PromoCodeRead, ReviewAdminRead, SalesStats } from '../../../api/types';

export function makePromo(overrides: Partial<PromoCodeRead> = {}): PromoCodeRead {
  return {
    id: 1,
    code: 'DEMO10',
    description: 'Скидка 10 % для демонстрации',
    discount_type: 'percent',
    value: '10.00',
    min_order_total: '0.00',
    max_uses: null,
    used_count: 0,
    valid_from: null,
    valid_until: null,
    is_active: true,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

export function makeAdminReview(overrides: Partial<ReviewAdminRead> = {}): ReviewAdminRead {
  return {
    id: 1,
    product_id: 5,
    product_name: 'Ноутбук Aero 14',
    product_name_en: 'Aero 14 Laptop',
    product_slug: 'aero-14',
    user_id: 2,
    author_email: 'buyer@example.com',
    author_name: 'Анна',
    rating: 5,
    text: 'Вымышленный отзыв для тестов.',
    verified_purchase: false,
    created_at: '2026-12-10T10:00:00Z',
    updated_at: '2026-12-10T10:00:00Z',
    ...overrides,
  };
}

/** Sales stats for `days` days ending 2026-12-20; `revenue[i]` / `orders[i]` from the end of the period. */
export function makeSalesStats(days = 7, overrides: Partial<SalesStats> = {}): SalesStats {
  const end = Date.UTC(2026, 11, 20);
  const list = Array.from({ length: days }, (_, i) => {
    const date = new Date(end - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    const orders = i % 3 === 0 ? 2 : i % 3 === 1 ? 1 : 0;
    return { date, orders, revenue: `${orders * 5000}.00` };
  });
  const orders = list.reduce((s, d) => s + d.orders, 0);
  const revenue = list.reduce((s, d) => s + Number(d.revenue), 0);
  return {
    from: list[0].date,
    to: list[list.length - 1].date,
    days: list,
    totals: {
      orders,
      revenue: `${revenue}.00`,
      average_order: orders ? (revenue / orders).toFixed(2) : '0.00',
      cancelled: 1,
    },
    by_status: { pending: 1, paid: 2, shipped: 1, delivered: orders - 4 > 0 ? orders - 4 : 0, cancelled: 1 },
    top_products: [
      { product_id: 5, name: 'Ноутбук Aero 14', name_en: 'Aero 14 Laptop', quantity: 3, revenue: '239970.00' },
      { product_id: null, name: 'Снятый с продажи товар', name_en: 'Discontinued product', quantity: 1, revenue: '990.00' },
    ],
    ...overrides,
  };
}
