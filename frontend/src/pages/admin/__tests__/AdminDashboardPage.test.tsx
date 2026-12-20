import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { OrderStatus } from '../../../api/types';
import { mockFetch, type MockRequest } from '../../../test/fetchMock';
import { adminUser, categories, customerUser, makeOrder, page } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminDashboardPage from '../AdminDashboardPage';
import { makeSalesStats } from './adminFixtures';

const STATUS_TOTALS: Record<OrderStatus, number> = { pending: 2, paid: 1, shipped: 0, delivered: 4, cancelled: 1 };
const recent = [makeOrder({ id: 42 }, 'pending'), makeOrder({ id: 41, user_id: 99 }, 'paid')];

function ordersAll(req: MockRequest) {
  const status = req.query.get('status') as OrderStatus | null;
  if (status) return page([], { total: STATUS_TOTALS[status], limit: 1 });
  return page(recent, { total: 8, limit: 5 });
}

function productsList(req: MockRequest) {
  return page([], { total: req.query.get('in_stock') === 'false' ? 3 : 37, limit: 1 });
}

describe('AdminDashboardPage', () => {
  it('shows the counters, orders by status and the 5 most recent orders', async () => {
    const api = mockFetch([
      { path: '/products', body: productsList },
      { path: '/categories', body: categories },
      { path: '/users', body: page([adminUser, customerUser], { total: 6, limit: 100 }) },
      { path: '/orders/all', body: ordersAll },
      { path: '/stats/sales', body: makeSalesStats(30) },
    ]);
    renderWithProviders(<AdminDashboardPage />, { route: '/admin', path: '/admin', auth: 'admin' });
    expect(screen.getByRole('heading', { level: 1, name: 'Обзор' })).toBeInTheDocument();
    expect(document.title).toBe('Админ-панель — ShopFlow');

    expect(await screen.findByRole('link', { name: 'Товаров: 37' })).toHaveAttribute('href', '/admin/products');
    expect(await screen.findByRole('link', { name: 'Нет в наличии: 3' })).toHaveAttribute(
      'href',
      '/admin/products?stock=out',
    );
    expect(await screen.findByRole('link', { name: 'Категорий: 4' })).toHaveAttribute('href', '/admin/categories');
    expect(await screen.findByRole('link', { name: 'Заказов: 8' })).toHaveAttribute('href', '/admin/orders');
    expect(await screen.findByRole('link', { name: 'Пользователей: 6' })).toHaveAttribute('href', '/admin/users');
    expect(screen.getByText('ожидают оплаты: 2')).toBeInTheDocument();

    expect(await screen.findByRole('link', { name: 'Ожидает оплаты: 2 заказа' })).toHaveAttribute(
      'href',
      '/admin/orders?status=pending',
    );
    expect(await screen.findByRole('link', { name: 'Отправлен: 0 заказов' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Доставлен: 4 заказа' })).toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Последние заказы' });
    expect(await within(table).findByRole('link', { name: 'Открыть заказ № 42' })).toHaveAttribute(
      'href',
      '/admin/orders?open=42',
    );
    expect(await within(table).findByText(customerUser.email)).toBeInTheDocument();
    expect(within(table).getByText('ID 99')).toBeInTheDocument();

    // Status counts use cheap limit=1 requests; products include hidden ones.
    await waitFor(() => expect(api.callsTo('GET', '/orders/all')).toHaveLength(6));
    const statusCalls = api.callsTo('GET', '/orders/all').filter((c) => c.query.get('status'));
    expect(statusCalls.map((c) => c.query.get('status')).sort()).toEqual(
      ['cancelled', 'delivered', 'paid', 'pending', 'shipped'],
    );
    expect(statusCalls.every((c) => c.query.get('limit') === '1')).toBe(true);
    expect(api.callsTo('GET', '/orders/all').find((c) => !c.query.get('status'))?.query.get('limit')).toBe('5');
    expect(api.callsTo('GET', '/products').every((c) => c.query.get('include_inactive') === 'true')).toBe(true);

    // Revenue chart for the last 30 days with a link to the full statistics.
    const sales = screen.getByRole('region', { name: 'Выручка за 30 дней' });
    expect(await within(sales).findByRole('img', { name: /^Выручка по дням/ })).toBeInTheDocument();
    expect(within(sales).getByText(/150\s000\s₽/)).toBeInTheDocument();
    expect(within(sales).getByRole('link', { name: 'Подробная статистика' })).toHaveAttribute('href', '/admin/stats');
    expect(api.callsTo('GET', '/stats/sales')[0].query.get('days')).toBe('30');
  });

  it('shows dashes when counters fail to load', async () => {
    mockFetch([
      { path: '/products', status: 500, body: { detail: 'Internal Server Error' } },
      { path: '/categories', body: categories },
      { path: '/users', body: page([adminUser]) },
      { path: '/orders/all', status: 500, body: { detail: 'Internal Server Error' } },
      { path: '/stats/sales', status: 500, body: { detail: 'Internal Server Error' } },
    ]);
    renderWithProviders(<AdminDashboardPage />, { route: '/admin', path: '/admin', auth: 'admin' });
    expect(await screen.findByRole('link', { name: 'Товаров: нет данных' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Не удалось загрузить заказы' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Не удалось загрузить статистику' })).toBeInTheDocument();
  });
});
