import { screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../../lib/storage';
import { mockFetch } from '../../test/fetchMock';
import { makeCartLine, makeOrder, products, promoQuote } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import CartPage from './CartPage';
import CheckoutPage from './CheckoutPage';
import OrderPage from './OrderPage';

const [novaX1] = products;
const serverCart = { mode: 'server' as const, items: [makeCartLine(novaX1, 1)] };

describe('Promo codes in the cart', () => {
  it('asks guests to log in and lists the demo codes', () => {
    mockFetch([]);
    renderWithProviders(<CartPage />, { route: '/cart', cart: { items: [makeCartLine(novaX1, 1)] } });
    const block = screen.getByRole('region', { name: 'Промокод' });
    expect(within(block).getByRole('link', { name: 'войдите' })).toHaveAttribute('href', '/login?next=%2Fcart');
    expect(within(block).getByText('DEMO10')).toBeInTheDocument();
    expect(within(block).queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('applies a code, shows the discount and the new total, and removes it', async () => {
    const api = mockFetch([{ method: 'POST', path: '/cart/promo-code/check', body: promoQuote }]);
    const { user } = renderWithProviders(<CartPage />, { route: '/cart', auth: 'customer', cart: serverCart });

    const block = screen.getByRole('region', { name: 'Промокод' });
    await user.click(within(block).getByRole('button', { name: 'Подставить промокод DEMO10' }));
    expect(within(block).getByRole('textbox', { name: 'Код промокода' })).toHaveValue('DEMO10');
    await user.click(within(block).getByRole('button', { name: 'Применить' }));

    expect(await screen.findByText('Скидка по промокоду DEMO10')).toBeInTheDocument();
    expect(api.callsTo('POST', '/cart/promo-code/check')[0].body).toEqual({ code: 'DEMO10' });
    expect(screen.getByText(/−2\s499\s₽/)).toBeInTheDocument();
    expect(screen.getByText(/22\s491\s₽/)).toBeInTheDocument();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.promoCode)).toBe('DEMO10');

    await user.click(screen.getByRole('button', { name: 'Убрать' }));
    expect(screen.queryByText('Скидка по промокоду DEMO10')).not.toBeInTheDocument();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.promoCode)).toBeNull();
  });

  it('shows why a code was rejected', async () => {
    mockFetch([
      { method: 'POST', path: '/cart/promo-code/check', status: 400, body: { detail: 'Promo code has expired' } },
    ]);
    const { user } = renderWithProviders(<CartPage />, { route: '/cart', auth: 'customer', cart: serverCart });
    await user.type(screen.getByRole('textbox', { name: 'Код промокода' }), 'summer2025');
    await user.click(screen.getByRole('button', { name: 'Применить' }));
    expect(await screen.findByText('Срок действия промокода истёк.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Код промокода' })).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Promo codes at checkout', () => {
  function renderCheckout() {
    return renderWithProviders(<CheckoutPage />, {
      route: '/checkout',
      path: '/checkout',
      auth: 'customer',
      cart: serverCart,
      extraRoutes: <Route path="/account/orders/:id" element={<OrderPage />} />,
    });
  }

  it('sends the applied code with the order', async () => {
    window.sessionStorage.setItem(STORAGE_KEYS.promoCode, 'DEMO10');
    const order = makeOrder({
      id: 77,
      subtotal: '24990.00',
      discount_amount: '2499.00',
      promo_code: 'DEMO10',
      total_amount: '22491.00',
      items: [{ product_id: 1, product_name: 'Смартфон Nova X1', unit_price: '24990.00', quantity: 1, subtotal: '24990.00' }],
    });
    const api = mockFetch([
      { method: 'POST', path: '/cart/promo-code/check', body: promoQuote },
      { method: 'POST', path: '/orders', status: 201, body: order },
      { path: '/orders/77', body: order },
      { path: '/products/1', body: novaX1 },
    ]);
    const { user } = renderCheckout();
    expect(await screen.findByText('Скидка по промокоду DEMO10')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Адрес доставки/), 'г. Демоград, ул. Тестовая, д. 1');
    await user.click(screen.getByRole('button', { name: 'Оформить демо-заказ' }));

    await waitFor(() => expect(api.callsTo('POST', '/orders')).toHaveLength(1));
    expect(api.callsTo('POST', '/orders')[0].body).toMatchObject({ promo_code: 'DEMO10' });
    // The order page shows the discount.
    expect(await screen.findByRole('rowheader', { name: 'Скидка по промокоду DEMO10' })).toBeInTheDocument();
    expect(screen.getByText(/−2\s499\s₽/)).toBeInTheDocument();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.promoCode)).toBeNull();
  });

  it('handles a code that stopped working when ordering', async () => {
    window.sessionStorage.setItem(STORAGE_KEYS.promoCode, 'WELCOME500');
    const api = mockFetch([
      { method: 'POST', path: '/cart/promo-code/check', body: { ...promoQuote, code: 'WELCOME500' } },
      {
        method: 'POST',
        path: '/orders',
        status: 400,
        body: { detail: 'Promo code usage limit reached' },
      },
    ]);
    const { user } = renderCheckout();
    await user.type(screen.getByLabelText(/Адрес доставки/), 'г. Демоград, ул. Тестовая, д. 1');
    await user.click(screen.getByRole('button', { name: 'Оформить демо-заказ' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Промокод WELCOME500 не сработал');
    expect(alert).toHaveTextContent('Лимит использований промокода исчерпан.');
    await user.click(within(alert).getByRole('button', { name: 'Убрать промокод' }));
    expect(window.sessionStorage.getItem(STORAGE_KEYS.promoCode)).toBeNull();
    expect(screen.queryByText('Скидка по промокоду WELCOME500')).not.toBeInTheDocument();

    api.use({ method: 'POST', path: '/orders', status: 201, body: makeOrder({ id: 78 }) });
    await user.click(screen.getByRole('button', { name: 'Оформить демо-заказ' }));
    await waitFor(() => expect(api.callsTo('POST', '/orders')).toHaveLength(2));
    expect(api.callsTo('POST', '/orders')[1].body).not.toHaveProperty('promo_code');
  });
});
