import { screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { DEMO_ORDER_NOTICE } from '../../lib/demo';
import { mockFetch } from '../../test/fetchMock';
import { makeCartLine, makeOrder, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import CheckoutPage from './CheckoutPage';
import OrderPage from './OrderPage';

const [novaX1, , , pulse] = products;
const serverCart = { mode: 'server' as const, items: [makeCartLine(novaX1, 1), makeCartLine(pulse, 2)] };

function renderCheckout(cart: Parameters<typeof renderWithProviders>[1] extends infer O
  ? O extends { cart?: infer C }
    ? C
    : never
  : never = serverCart) {
  return renderWithProviders(<CheckoutPage />, {
    route: '/checkout',
    path: '/checkout',
    auth: 'customer',
    cart,
    extraRoutes: (
      <>
        <Route path="/account/orders/:id" element={<OrderPage />} />
        <Route path="/cart" element={<h1>Страница корзины</h1>} />
      </>
    ),
  });
}

describe('CheckoutPage', () => {
  it('shows the demo notice before submit and validates the address on the client', async () => {
    const api = mockFetch([]);
    const { user } = renderCheckout();

    const submit = screen.getByRole('button', { name: 'Оформить демо-заказ' });
    expect(screen.getByText(DEMO_ORDER_NOTICE)).toBeInTheDocument();
    // The notice is rendered before (above) the submit button.
    expect(
      screen.getByText(DEMO_ORDER_NOTICE).compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Never asks for payment data.
    expect(screen.queryByLabelText(/карт/i)).not.toBeInTheDocument();

    await user.click(submit);
    expect(screen.getByText('Укажите адрес доставки.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Адрес доставки/)).toHaveFocus();

    await user.type(screen.getByLabelText(/Телефон/), 'abc');
    await user.type(screen.getByLabelText(/Адрес доставки/), 'ул');
    await user.click(submit);
    expect(screen.getByText(/Адрес слишком короткий/)).toBeInTheDocument();
    expect(screen.getByText(/Введите телефон цифрами/)).toBeInTheDocument();
    expect(api.callsTo('POST', '/orders')).toHaveLength(0);
  });

  it('places the order once, then opens the order page with the thank-you banner', async () => {
    const order = makeOrder({
      id: 77,
      shipping_address: 'г. Демоград, ул. Тестовая, д. 1',
      contact_phone: '+7 900 000-00-00',
      comment: 'Позвонить заранее',
    });
    const api = mockFetch([
      { method: 'POST', path: '/orders', status: 201, body: order, delay: 30 },
      { path: '/orders/77', body: order },
      { path: /^\/products\/\d+$/, body: (req) => products.find((p) => `/products/${p.id}` === req.path) },
    ]);
    const { user } = renderCheckout();

    await user.type(screen.getByLabelText(/Адрес доставки/), '  г. Демоград, ул. Тестовая, д. 1  ');
    await user.type(screen.getByLabelText(/Телефон/), '+7 900 000-00-00');
    await user.type(screen.getByLabelText(/Комментарий/), 'Позвонить заранее');
    const submit = screen.getByRole('button', { name: 'Оформить демо-заказ' });
    await user.click(submit);
    await user.click(submit); // double click must not create a second order

    expect(await screen.findByRole('heading', { name: 'Спасибо за заказ!' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/account/orders/77');
    expect(screen.getByText(/Заказ оформлен в демо-режиме/)).toBeInTheDocument();

    const posts = api.callsTo('POST', '/orders');
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toEqual({
      shipping_address: 'г. Демоград, ул. Тестовая, д. 1',
      contact_phone: '+7 900 000-00-00',
      comment: 'Позвонить заранее',
    });
  });

  it('sends null for empty optional fields', async () => {
    const api = mockFetch([
      { method: 'POST', path: '/orders', status: 201, body: makeOrder({ id: 78 }) },
      { path: '/orders/78', body: makeOrder({ id: 78 }) },
      { path: /^\/products\/\d+$/, status: 404, body: { detail: 'Product not found' } },
    ]);
    const { user } = renderCheckout();
    await user.type(screen.getByLabelText(/Адрес доставки/), 'Демо-адрес 1');
    await user.click(screen.getByRole('button', { name: 'Оформить демо-заказ' }));
    await waitFor(() => expect(api.callsTo('POST', '/orders')).toHaveLength(1));
    expect(api.callsTo('POST', '/orders')[0].body).toEqual({
      shipping_address: 'Демо-адрес 1',
      contact_phone: null,
      comment: null,
    });
  });

  it('shows the translated 409 message and refreshes the cart', async () => {
    mockFetch([
      {
        method: 'POST',
        path: '/orders',
        status: 409,
        body: { detail: "Not enough stock for product 'Смартфон Nova X1'" },
      },
    ]);
    const { user, cart } = renderCheckout();
    await user.type(screen.getByLabelText(/Адрес доставки/), 'Демо-адрес 1');
    await user.click(screen.getByRole('button', { name: 'Оформить демо-заказ' }));

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('Не удалось оформить заказ')).toBeInTheDocument();
    expect(alert).toHaveTextContent('Товара «Смартфон Nova X1» недостаточно на складе. Уменьшите количество в корзине.');
    expect(within(alert).getByRole('link', { name: 'Проверить корзину' })).toHaveAttribute('href', '/cart');
    expect(cart?.refetch).toHaveBeenCalled();
    expect(screen.getByTestId('location')).toHaveTextContent('/checkout');
    // The form can be submitted again.
    expect(screen.getByRole('button', { name: 'Оформить демо-заказ' })).toBeEnabled();
  });

  it('links to pending orders when the unpaid-orders limit is reached (409)', async () => {
    mockFetch([
      {
        method: 'POST',
        path: '/orders',
        status: 409,
        body: { detail: 'You already have 3 unpaid order(s): pay or cancel them before ordering again' },
      },
    ]);
    const { user } = renderCheckout();
    await user.type(screen.getByLabelText(/Адрес доставки/), 'Демо-адрес 1');
    await user.click(screen.getByRole('button', { name: 'Оформить демо-заказ' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Достигнут лимит неоплаченных заказов (3)');
    expect(within(alert).getByRole('link', { name: 'Перейти к неоплаченным заказам' })).toHaveAttribute(
      'href',
      '/account/orders?status=pending',
    );
  });

  it('redirects to the cart when the server says the cart is empty (400)', async () => {
    mockFetch([{ method: 'POST', path: '/orders', status: 400, body: { detail: 'Cart is empty' } }]);
    const { user } = renderCheckout();
    await user.type(screen.getByLabelText(/Адрес доставки/), 'Демо-адрес 1');
    await user.click(screen.getByRole('button', { name: 'Оформить демо-заказ' }));
    expect(await screen.findByRole('heading', { name: 'Страница корзины' })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/cart$/);
  });

  it('maps 422 field errors onto the form', async () => {
    mockFetch([
      {
        method: 'POST',
        path: '/orders',
        status: 422,
        body: {
          detail: [
            {
              loc: ['body', 'contact_phone'],
              msg: 'String should have at most 32 characters',
              type: 'string_too_long',
              ctx: { max_length: 32 },
            },
          ],
        },
      },
    ]);
    const { user } = renderCheckout();
    await user.type(screen.getByLabelText(/Адрес доставки/), 'Демо-адрес 1');
    await user.click(screen.getByRole('button', { name: 'Оформить демо-заказ' }));
    expect(await screen.findByText('Максимум 32 симв.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Телефон/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('blocks checkout when a product is no longer available', () => {
    mockFetch([]);
    renderCheckout({ mode: 'server', items: [makeCartLine({ ...novaX1, stock: 0 }, 1)] });
    expect(screen.getByText('Некоторые товары нельзя заказать')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Оформить демо-заказ' })).toBeDisabled();
  });

  it('shows the empty state when there is nothing to order', () => {
    mockFetch([]);
    renderCheckout({ mode: 'server', items: [] });
    expect(screen.getByRole('heading', { name: 'Корзина пуста' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Оформить демо-заказ' })).not.toBeInTheDocument();
  });
});
