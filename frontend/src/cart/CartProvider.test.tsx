import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { errorMessage } from '../api/client';
import { STORAGE_KEYS } from '../lib/storage';
import { mockFetch } from '../test/fetchMock';
import { makeCart, products } from '../test/fixtures';
import { renderWithProviders } from '../test/renderWithProviders';
import { useCart } from './CartContext';
import { toGuestProduct } from './guestCart';

const phone = products[0];
const lamp = products[4];
const soldOut = products[1];

function CartProbe() {
  const cart = useCart();
  return (
    <div>
      <p data-testid="mode">{cart.mode}</p>
      <p data-testid="count">{cart.totalQuantity}</p>
      <p data-testid="amount">{cart.totalAmount}</p>
      <p data-testid="merging">{String(cart.isMerging)}</p>
      <ul>
        {cart.items.map((i) => (
          <li key={i.productId}>
            {i.product.name} x {i.quantity} ({i.product.category_slug ?? 'none'})
          </li>
        ))}
      </ul>
      <button onClick={() => void cart.add(phone, 2)}>add phone</button>
      <button onClick={() => void cart.add(soldOut).catch((e: unknown) => alert(errorMessage(e)))}>add sold out</button>
      <button onClick={() => void cart.setQuantity(phone.id, 5)}>set 5</button>
      <button onClick={() => void cart.remove(phone.id)}>remove phone</button>
    </div>
  );
}

describe('CartProvider', () => {
  it('works as a guest cart persisted in localStorage', async () => {
    const { user } = renderWithProviders(<CartProbe />, { cart: 'real' });
    expect(screen.getByTestId('mode')).toHaveTextContent('guest');
    await user.click(screen.getByText('add phone'));
    expect(screen.getByTestId('count')).toHaveTextContent('2');
    expect(screen.getByTestId('amount')).toHaveTextContent('49980');
    expect(screen.getByText('Смартфон Nova X1 x 2 (smartphones)')).toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.guestCart) ?? '[]') as unknown[];
    expect(stored).toHaveLength(1);

    await user.click(screen.getByText('set 5'));
    expect(screen.getByTestId('count')).toHaveTextContent('5');
    await user.click(screen.getByText('remove phone'));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    expect(window.localStorage.getItem(STORAGE_KEYS.guestCart)).toBeNull();
  });

  it('rejects adding an out-of-stock product with a Russian message', async () => {
    const alerts: string[] = [];
    window.alert = (msg?: unknown) => void alerts.push(String(msg));
    const { user } = renderWithProviders(<CartProbe />, { cart: 'real' });
    await user.click(screen.getByText('add sold out'));
    await waitFor(() => expect(alerts).toEqual(['Товара нет в наличии.']));
  });

  it('merges the guest cart into the server cart after login and clears it', async () => {
    let server = makeCart([[lamp, 1]]);
    const api = mockFetch([
      { path: '/cart', body: () => server },
      {
        method: 'POST',
        path: '/cart/items',
        body: (req) => {
          const { product_id, quantity } = req.body as { product_id: number; quantity: number };
          expect(product_id).toBe(phone.id);
          server = makeCart([[lamp, 1], [phone, quantity]]);
          return server;
        },
      },
    ]);
    renderWithProviders(<CartProbe />, {
      cart: 'real',
      auth: 'customer',
      guestItems: [{ product: toGuestProduct(phone), quantity: 3 }],
    });

    await waitFor(() => expect(screen.getByTestId('count')).toHaveTextContent('4'));
    expect(screen.getByTestId('mode')).toHaveTextContent('server');
    expect(api.callsTo('POST', '/cart/items')).toHaveLength(1);
    // category remembered from the guest snapshot
    expect(screen.getByText('Смартфон Nova X1 x 3 (smartphones)')).toBeInTheDocument();
    expect(window.localStorage.getItem(STORAGE_KEYS.guestCart)).toBeNull();
  });

  it('reports guest items that could not be merged', async () => {
    mockFetch([
      { path: '/cart', body: makeCart() },
      { method: 'POST', path: '/cart/items', status: 404, body: { detail: 'Product not found' } },
    ]);
    renderWithProviders(<CartProbe />, {
      cart: 'real',
      auth: 'customer',
      guestItems: [{ product: toGuestProduct(phone), quantity: 1 }],
    });
    expect(await screen.findByText('Не все товары перенесены в корзину')).toBeInTheDocument();
    expect(screen.getByText(/«Смартфон Nova X1»/)).toBeInTheDocument();
  });

  it('keeps the guest cart for later when the read-only demo admin logs in, without a merge in progress', async () => {
    const api = mockFetch([{ path: '/cart', body: makeCart([]) }]);
    const item = { product: toGuestProduct(phone), quantity: 1 };
    window.localStorage.setItem(STORAGE_KEYS.guestCart, JSON.stringify([item]));
    renderWithProviders(<CartProbe />, { cart: 'real', auth: 'demoAdmin' });
    expect(screen.getByTestId('mode')).toHaveTextContent('server');
    await waitFor(() => expect(api.callsTo('GET', '/cart')).toHaveLength(1));
    // Otherwise the cart, the checkout and the favorites would wait for the merge forever.
    expect(screen.getByTestId('merging')).toHaveTextContent('false');
    expect(api.callsTo('POST', '/cart/items')).toHaveLength(0);
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.guestCart) ?? '[]')).toHaveLength(1);
  });

  it('uses the server cart when logged in (optimistic quantity update)', async () => {
    let server = makeCart([[phone, 1]]);
    const api = mockFetch([
      { path: '/cart', body: () => server },
      {
        method: 'PATCH',
        path: `/cart/items/${phone.id}`,
        body: (req) => {
          server = makeCart([[phone, (req.body as { quantity: number }).quantity]]);
          return server;
        },
      },
    ]);
    const { user } = renderWithProviders(<CartProbe />, { cart: 'real', auth: 'customer' });
    await waitFor(() => expect(screen.getByTestId('count')).toHaveTextContent('1'));
    await user.click(screen.getByText('set 5'));
    await waitFor(() => expect(screen.getByTestId('count')).toHaveTextContent('5'));
    expect(api.callsTo('PATCH', `/cart/items/${phone.id}`)[0].body).toEqual({ quantity: 5 });
  });
});
