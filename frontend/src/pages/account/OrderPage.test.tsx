import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { OrderRead } from '../../api/types';
import { mockFetch } from '../../test/fetchMock';
import { makeOrder, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import OrderPage from './OrderPage';

const productRoute = {
  path: /^\/products\/\d+$/,
  body: (req: { path: string }) => products.find((p) => `/products/${p.id}` === req.path),
};

function renderOrder(id: number | string) {
  return renderWithProviders(<OrderPage />, {
    route: `/account/orders/${id}`,
    path: '/account/orders/:id',
    auth: 'customer',
  });
}

describe('OrderPage', () => {
  it('shows status, timeline, snapshot items, totals and shipping info', async () => {
    const order = makeOrder(
      {
        id: 42,
        contact_phone: '+7 900 000-00-00',
        comment: 'Демо-комментарий',
        items: [
          // Snapshot name/price differ from the current catalog: the snapshot is shown.
          { product_id: 1, product_name: 'Смартфон Nova X1 (старое имя)', unit_price: '23990.00', quantity: 1, subtotal: '23990.00' },
          { product_id: null, product_name: 'Удалённый товар', unit_price: '1000.00', quantity: 2, subtotal: '2000.00' },
        ],
      },
      'paid',
    );
    mockFetch([{ path: '/orders/42', body: order }, productRoute]);
    renderOrder(42);

    const timeline = await screen.findByRole('list', { name: 'Ход выполнения заказа' });
    expect(screen.getByRole('heading', { level: 1, name: 'Заказ № 42' })).toBeInTheDocument();
    expect(document.title).toBe('Заказ № 42 — ShopFlow');
    expect(screen.getAllByText('Оплачен').length).toBeGreaterThan(0); // status badge + timeline
    expect(screen.queryByRole('heading', { name: 'Спасибо за заказ!' })).not.toBeInTheDocument();

    const steps = within(timeline).getAllByRole('listitem');
    expect(steps).toHaveLength(4);
    expect(steps[1]).toHaveAttribute('aria-current', 'step');
    expect(steps[1]).toHaveTextContent('Оплачен — текущий этап');

    const table = screen.getByRole('table', { name: 'Товары в заказе' });
    expect(within(table).getByText('Удалённый товар')).toBeInTheDocument();
    expect(within(table).getByText('товар удалён из каталога')).toBeInTheDocument();
    // The ordered product still exists -> linked, but with the snapshot name.
    expect(await within(table).findByRole('link', { name: 'Смартфон Nova X1 (старое имя)' })).toHaveAttribute(
      'href',
      '/product/nova-x1',
    );
    expect(within(table).getAllByText(/^23\s990\s₽$/)).toHaveLength(2); // snapshot unit price + subtotal
    expect(within(table).getByRole('row', { name: /Итого/ })).toHaveTextContent(/25\s990\s₽/);

    const shipping = screen.getByRole('region', { name: 'Адрес и контакты' });
    expect(shipping).toHaveTextContent(order.shipping_address);
    expect(shipping).toHaveTextContent('+7 900 000-00-00');
    expect(shipping).toHaveTextContent('Демо-комментарий');

    // Only pending orders can be cancelled by the customer.
    expect(screen.queryByRole('button', { name: 'Отменить заказ' })).not.toBeInTheDocument();
  });

  it('cancels a pending order after confirmation', async () => {
    const pending = makeOrder({ id: 42 }, 'pending');
    const cancelled: OrderRead = { ...pending, status: 'cancelled', updated_at: '2026-12-20T11:00:00Z' };
    const api = mockFetch([
      { path: '/orders/42', body: pending, once: true },
      { method: 'POST', path: '/orders/42/cancel', body: cancelled },
      { path: '/orders/42', body: cancelled },
      productRoute,
    ]);
    const { user } = renderOrder(42);

    await user.click(await screen.findByRole('button', { name: 'Отменить заказ' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Отменить заказ № 42?' });
    expect(api.callsTo('POST', '/orders/42/cancel')).toHaveLength(0);

    // "Не отменять" closes the dialog without a request.
    await user.click(within(dialog).getByRole('button', { name: 'Не отменять' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Отменить заказ' }));
    await user.click(
      within(screen.getByRole('alertdialog', { name: 'Отменить заказ № 42?' })).getByRole('button', {
        name: 'Отменить заказ',
      }),
    );

    expect(await screen.findByText('Заказ № 42 отменён')).toBeInTheDocument();
    expect(api.callsTo('POST', '/orders/42/cancel')).toHaveLength(1);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Отменить заказ' })).not.toBeInTheDocument());
    expect(screen.getByText('Заказ отменён, товары вернулись в наличие.')).toBeInTheDocument();
  });

  it('reports a 409 when the order was paid in the meantime and reloads it', async () => {
    const pending = makeOrder({ id: 42 }, 'pending');
    const api = mockFetch([
      { path: '/orders/42', body: pending, once: true },
      {
        method: 'POST',
        path: '/orders/42/cancel',
        status: 409,
        body: { detail: 'Only pending orders can be cancelled (current status: paid)' },
      },
      { path: '/orders/42', body: { ...pending, status: 'paid' } },
      productRoute,
    ]);
    const { user } = renderOrder(42);
    await user.click(await screen.findByRole('button', { name: 'Отменить заказ' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Отменить заказ' }));

    expect(
      await screen.findByText(
        'Отменить можно только заказ в статусе «Ожидает оплаты». Текущий статус: «Оплачен».',
      ),
    ).toBeInTheDocument();
    await waitFor(() => expect(api.callsTo('GET', '/orders/42')).toHaveLength(2));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Отменить заказ' })).not.toBeInTheDocument());
  });

  it('shows a not-found state for 404 and invalid ids', async () => {
    mockFetch([{ path: '/orders/999', status: 404, body: { detail: 'Order not found' } }]);
    renderOrder(999);
    expect(await screen.findByRole('heading', { level: 1, name: 'Заказ не найден' })).toBeInTheDocument();
    expect(screen.getByText('Заказа № 999 нет среди ваших заказов')).toBeInTheDocument();
    for (const link of screen.getAllByRole('link', { name: 'Мои заказы' })) {
      expect(link).toHaveAttribute('href', '/account/orders');
    }
  });

  it('does not call the API for a malformed id', () => {
    const api = mockFetch([]);
    renderOrder('abc');
    expect(screen.getByRole('heading', { level: 1, name: 'Заказ не найден' })).toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });
});
