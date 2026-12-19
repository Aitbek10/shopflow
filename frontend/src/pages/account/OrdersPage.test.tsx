import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { OrderRead } from '../../api/types';
import { mockFetch, type MockRequest } from '../../test/fetchMock';
import { makeOrder, orders, page } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import OrdersPage from './OrdersPage';

/** Mock GET /orders: filters by status and paginates like the backend. */
function ordersBody(all: OrderRead[]) {
  return (req: MockRequest) => {
    const status = req.query.get('status');
    const list = status ? all.filter((o) => o.status === status) : all;
    const limit = Number(req.query.get('limit') ?? 20);
    const offset = Number(req.query.get('offset') ?? 0);
    return page(list.slice(offset, offset + limit), { total: list.length, limit, offset });
  };
}

function renderOrders(route = '/account/orders', all: OrderRead[] = orders) {
  const api = mockFetch([{ path: '/orders', body: ordersBody(all) }]);
  const utils = renderWithProviders(<OrdersPage />, { route, path: '/account/orders', auth: 'customer' });
  return { api, ...utils };
}

const location = () => screen.getByTestId('location').textContent;

describe('OrdersPage', () => {
  it('lists the orders with status badges and links (10 per page)', async () => {
    const { api } = renderOrders();
    expect(screen.getByRole('heading', { level: 1, name: 'Мои заказы' })).toBeInTheDocument();
    expect(await screen.findByText('Найдено: 5 заказов')).toBeInTheDocument();

    const first = screen.getByRole('article', { name: 'Заказ № 42' });
    expect(within(first).getByRole('link', { name: 'Заказ № 42' })).toHaveAttribute('href', '/account/orders/42');
    expect(within(first).getByText('Ожидает оплаты')).toBeInTheDocument();
    expect(within(first).getByText('3 товара')).toBeInTheDocument();

    const request = api.callsTo('GET', '/orders')[0];
    expect(request.query.get('limit')).toBe('10');
    expect(request.query.get('offset')).toBe('0');
    expect(request.query.get('status')).toBeNull();
  });

  it('filters by status through the URL', async () => {
    const { user, api } = renderOrders();
    await screen.findByText('Найдено: 5 заказов');
    const filter = screen.getByRole('radiogroup', { name: 'Фильтр по статусу' });

    await user.click(within(filter).getByRole('radio', { name: 'Отправлен' }));
    expect(location()).toBe('/account/orders?status=shipped');
    expect(await screen.findByText('Найдено: 1 заказ')).toBeInTheDocument();
    expect(api.callsTo('GET', '/orders').at(-1)?.query.get('status')).toBe('shipped');
    expect(within(filter).getByRole('radio', { name: 'Отправлен' })).toHaveAttribute('aria-checked', 'true');

    await user.click(within(filter).getByRole('radio', { name: 'Все' }));
    expect(location()).toBe('/account/orders');
  });

  it('paginates and keeps the status filter', async () => {
    const many = Array.from({ length: 23 }, (_, i) => makeOrder({ id: 100 - i }, 'pending'));
    const { user, api } = renderOrders('/account/orders?status=pending', many);
    expect(await screen.findByText('Найдено: 23 заказа')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(10);

    await user.click(screen.getByRole('button', { name: 'Страница 3' }));
    expect(location()).toBe('/account/orders?status=pending&page=3');
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(3));
    const last = api.callsTo('GET', '/orders').at(-1);
    expect(last?.query.get('offset')).toBe('20');
    expect(last?.query.get('status')).toBe('pending');
  });

  it('shows an empty state for a status without orders', async () => {
    const { user } = renderOrders('/account/orders?status=delivered', [makeOrder({ id: 1 }, 'pending')]);
    expect(
      await screen.findByRole('heading', { name: 'Нет заказов со статусом «Доставлен»' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Показать все заказы' }));
    expect(location()).toBe('/account/orders');
  });

  it('shows an empty state with a catalog link when there are no orders at all', async () => {
    renderOrders('/account/orders', []);
    expect(await screen.findByRole('heading', { name: 'Заказов пока нет' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Перейти в каталог' })).toHaveAttribute('href', '/catalog');
  });
});
