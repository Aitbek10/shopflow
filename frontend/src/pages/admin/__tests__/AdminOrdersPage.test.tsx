import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ORDER_STATUSES, type OrderRead, type OrderStatus } from '../../../api/types';
import { orderStatus } from '../../../i18n/locales/ru/orderStatus';
import { allowedTransitions } from '../../../lib/orderStatus';
import { mockFetch, type MockRequest } from '../../../test/fetchMock';
import { adminUser, customerUser, makeOrder, page } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminOrdersPage from '../AdminOrdersPage';
import { OrderStatusControl } from '../components/OrderStatusControl';

const ACTIONS: Record<OrderStatus, string> = {
  pending: orderStatus.actionPending,
  paid: orderStatus.actionPaid,
  shipped: orderStatus.actionShipped,
  delivered: orderStatus.actionDelivered,
  cancelled: orderStatus.actionCancelled,
};
const ALL_ACTIONS = Object.values(ACTIONS);

describe('OrderStatusControl', () => {
  it.each(ORDER_STATUSES.map((s) => [s] as const))(
    'offers only the transitions allowed from "%s"',
    (status: OrderStatus) => {
      mockFetch([]);
      renderWithProviders(<OrderStatusControl order={makeOrder({ id: 42 }, status)} />, { auth: 'admin' });
      const expected = allowedTransitions(status).map((s) => ACTIONS[s]);

      if (expected.length === 0) {
        expect(screen.queryByRole('group')).not.toBeInTheDocument();
        expect(screen.getByText(/финальный — изменить его нельзя/)).toBeInTheDocument();
        return;
      }
      const group = screen.getByRole('group', { name: 'Сменить статус заказа № 42' });
      const labels = within(group)
        .getAllByRole('button')
        .map((b) => b.textContent);
      expect(labels).toEqual(expected);
      for (const label of ALL_ACTIONS.filter((l) => !expected.includes(l))) {
        expect(within(group).queryByRole('button', { name: label })).not.toBeInTheDocument();
      }
    },
  );

  it('matches the backend transition table', () => {
    expect(allowedTransitions('pending')).toEqual(['paid', 'cancelled']);
    expect(allowedTransitions('paid')).toEqual(['shipped', 'cancelled']);
    expect(allowedTransitions('shipped')).toEqual(['delivered']);
    expect(allowedTransitions('delivered')).toEqual([]);
    expect(allowedTransitions('cancelled')).toEqual([]);
  });
});

/** In-memory backend for /orders/all + PATCH /orders/{id}/status. */
function ordersBackend(initial: OrderRead[]) {
  const db = initial.map((o) => ({ ...o }));
  const list = (req: MockRequest) => {
    const status = req.query.get('status');
    const userId = req.query.get('user_id');
    let items = db;
    if (status) items = items.filter((o) => o.status === status);
    if (userId) items = items.filter((o) => String(o.user_id) === userId);
    const limit = Number(req.query.get('limit') ?? 20);
    const offset = Number(req.query.get('offset') ?? 0);
    return page(items.slice(offset, offset + limit), { total: items.length, limit, offset });
  };
  const patch = (req: MockRequest) => {
    const id = Number(req.path.split('/')[2]);
    const order = db.find((o) => o.id === id);
    if (!order) return { detail: 'Order not found' };
    order.status = (req.body as { status: OrderStatus }).status;
    order.updated_at = '2026-12-20T12:00:00Z';
    return { ...order };
  };
  return { db, list, patch };
}

const users = page([adminUser, customerUser, { ...customerUser, id: 7, email: 'fe-test-other@example.com', full_name: null }]);

function setup(route: string, data: OrderRead[]) {
  const backend = ordersBackend(data);
  const api = mockFetch([
    { path: '/orders/all', body: backend.list },
    { method: 'PATCH', path: /^\/orders\/\d+\/status$/, body: backend.patch },
    { path: '/users', body: users },
  ]);
  const utils = renderWithProviders(<AdminOrdersPage />, { route, path: '/admin/orders', auth: 'admin' });
  return { api, backend, ...utils };
}

const location = () => screen.getByTestId('location').textContent;

const sample = [
  makeOrder(
    { id: 42, contact_phone: '+7 900 000-00-00', comment: 'Демо-комментарий', shipping_address: 'г. Демоград, ул. Админская, 5' },
    'pending',
  ),
  makeOrder({ id: 41, user_id: 7 }, 'paid'),
  makeOrder({ id: 40 }, 'shipped'),
];

describe('AdminOrdersPage', () => {
  it('lists all orders with customer emails and filters by status via the URL', async () => {
    const { user, api } = setup('/admin/orders', sample);
    expect(screen.getByRole('heading', { level: 1, name: 'Заказы' })).toBeInTheDocument();
    expect(await screen.findByText('Найдено: 3 заказа')).toBeInTheDocument();
    expect(
      await screen.findAllByRole('button', { name: `Показать заказы покупателя ${customerUser.email}` }),
    ).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Показать заказы покупателя fe-test-other@example.com' }))
      .toBeInTheDocument();

    const first = api.callsTo('GET', '/orders/all')[0];
    expect(first.query.get('limit')).toBe('20');
    expect(first.query.get('offset')).toBe('0');

    await user.click(screen.getByRole('radio', { name: 'Оплачен' }));
    expect(location()).toBe('/admin/orders?status=paid');
    expect(await screen.findByText('Найдено: 1 заказ')).toBeInTheDocument();
    expect(api.callsTo('GET', '/orders/all').at(-1)?.query.get('status')).toBe('paid');
  });

  it('filters by customer id', async () => {
    const { user, api } = setup('/admin/orders', sample);
    await screen.findByText('Найдено: 3 заказа');
    const input = screen.getByRole('textbox', { name: 'ID покупателя' });

    await user.type(input, 'abc');
    await user.click(screen.getByRole('button', { name: 'Показать заказы покупателя' }));
    expect(screen.getByText('Введите ID пользователя — целое число больше нуля.')).toBeInTheDocument();
    expect(location()).toBe('/admin/orders');

    await user.clear(input);
    await user.type(input, '7{Enter}');
    expect(location()).toBe('/admin/orders?user=7');
    expect(await screen.findByText('Найдено: 1 заказ')).toBeInTheDocument();
    expect(api.callsTo('GET', '/orders/all').at(-1)?.query.get('user_id')).toBe('7');
    expect(screen.getByText(/Покупатель: fe-test-other@example\.com \(ID 7\)/)).toBeInTheDocument();
  });

  it('shows the order details and moves a pending order to "paid"', async () => {
    const { user, api } = setup('/admin/orders?open=42', sample);
    const details = await screen.findByRole('group', { name: 'Сменить статус заказа № 42' });
    const row = details.closest('tr');
    expect(row).not.toBeNull();
    const panel = within(row as HTMLElement);
    expect(panel.getByText('г. Демоград, ул. Админская, 5')).toBeInTheDocument();
    expect(panel.getByText('+7 900 000-00-00')).toBeInTheDocument();
    expect(panel.getByText('Демо-комментарий')).toBeInTheDocument();
    expect(panel.getByRole('link', { name: 'Смартфон Nova X1' })).toHaveAttribute('href', '/admin/products/1');

    expect(within(details).getAllByRole('button').map((b) => b.textContent)).toEqual([
      'Отметить оплаченным',
      'Отменить заказ',
    ]);
    await user.click(within(details).getByRole('button', { name: 'Отметить оплаченным' }));

    await waitFor(() => expect(api.callsTo('PATCH', '/orders/42/status')).toHaveLength(1));
    expect(api.callsTo('PATCH', '/orders/42/status')[0].body).toEqual({ status: 'paid' });
    expect(await screen.findByText('Заказ № 42: статус «Оплачен»')).toBeInTheDocument();
    // Now only the transitions from "paid" are offered.
    const updated = await screen.findByRole('button', { name: 'Отметить отправленным' });
    expect(
      within(screen.getByRole('group', { name: 'Сменить статус заказа № 42' }))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Отметить отправленным', 'Отменить заказ']);
    expect(updated).toBeEnabled();
  });

  it('asks for confirmation before cancelling', async () => {
    const { user, api } = setup('/admin/orders?open=42', sample);
    const group = await screen.findByRole('group', { name: 'Сменить статус заказа № 42' });
    await user.click(within(group).getByRole('button', { name: 'Отменить заказ' }));

    const dialog = screen.getByRole('alertdialog', { name: 'Отменить заказ № 42?' });
    expect(dialog).toHaveTextContent('Товары из заказа вернутся на склад.');
    await user.click(within(dialog).getByRole('button', { name: 'Не отменять' }));
    expect(api.callsTo('PATCH', '/orders/42/status')).toHaveLength(0);

    await user.click(within(group).getByRole('button', { name: 'Отменить заказ' }));
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Отменить заказ' }),
    );
    await waitFor(() => expect(api.callsTo('PATCH', '/orders/42/status')[0]?.body).toEqual({ status: 'cancelled' }));
    expect(await screen.findByText(/Статус «Отменён» финальный/)).toBeInTheDocument();
  });

  it('shows the translated 409 message when the transition is no longer allowed', async () => {
    const api = mockFetch([
      { path: '/orders/all', body: page([makeOrder({ id: 40 }, 'shipped')]) },
      {
        method: 'PATCH',
        path: '/orders/40/status',
        status: 409,
        body: { detail: 'Cannot change status from delivered to delivered' },
      },
      { path: '/users', body: users },
    ]);
    const { user } = renderWithProviders(<AdminOrdersPage />, {
      route: '/admin/orders?open=40',
      path: '/admin/orders',
      auth: 'admin',
    });
    await user.click(await screen.findByRole('button', { name: 'Отметить доставленным' }));
    expect(
      await screen.findByText('Нельзя сменить статус заказа с «Доставлен» на «Доставлен».'),
    ).toBeInTheDocument();
    // The list is reloaded to show the real status.
    await waitFor(() => expect(api.callsTo('GET', '/orders/all').length).toBeGreaterThan(1));
  });

  it('toggles the details row through ?open', async () => {
    const { user } = setup('/admin/orders', sample);
    const toggle = await screen.findByRole('button', { name: 'Детали заказа № 41' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(location()).toBe('/admin/orders?open=41');
    expect(screen.getByRole('button', { name: 'Детали заказа № 41' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('group', { name: 'Сменить статус заказа № 41' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Детали заказа № 41' }));
    expect(location()).toBe('/admin/orders');
  });
});
