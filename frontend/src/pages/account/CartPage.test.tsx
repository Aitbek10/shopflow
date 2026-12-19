import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api';
import { toGuestProduct, type GuestCartItem } from '../../cart/guestCart';
import { formatMoney } from '../../lib/format';
import { STORAGE_KEYS } from '../../lib/storage';
import { mockFetch } from '../../test/fetchMock';
import { makeCartLine, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import CartPage from './CartPage';

const [novaX1, , , pulse] = products;

/** Intl uses NBSPs; Testing Library normalizes them to plain spaces in the DOM text. */
function money(value: number): string {
  return formatMoney(value).replace(/\s+/g, ' ');
}

function guest(product = novaX1, quantity = 1): GuestCartItem {
  return { product: toGuestProduct(product), quantity };
}

function catalogRoutes(overrides: Record<number, { status?: number; body: unknown }> = {}) {
  return [1, 2, 5, 8, 11].map((id) => {
    const o = overrides[id];
    return {
      path: `/products/${id}`,
      status: o?.status ?? 200,
      body: o?.body ?? products.find((p) => p.id === id),
    };
  });
}

describe('CartPage (guest)', () => {
  it('shows guest lines, totals and sends guests to login with ?next=/checkout', async () => {
    mockFetch(catalogRoutes());
    renderWithProviders(<CartPage />, { route: '/cart', cart: 'real', guestItems: [guest(novaX1, 1), guest(pulse, 2)] });

    expect(screen.getByRole('heading', { level: 1, name: 'Корзина' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: novaX1.name })).toHaveAttribute('href', '/product/nova-x1');
    expect(screen.getByRole('link', { name: pulse.name })).toBeInTheDocument();

    const summary = screen.getByRole('complementary', { name: 'Ваш заказ' });
    expect(within(summary).getByText('Товары, 3 товара')).toBeInTheDocument();
    expect(within(summary).getAllByText(money(24990 + 2 * 8990)).length).toBeGreaterThan(0);

    const checkout = within(summary).getByRole('link', { name: 'Оформить заказ' });
    expect(checkout).toHaveAttribute('href', '/login?next=%2Fcheckout');
    expect(within(summary).getByText(/товары из корзины\s+сохранятся/)).toBeInTheDocument();
    expect(within(summary).getByRole('link', { name: 'зарегистрируйтесь' })).toHaveAttribute(
      'href',
      '/register?next=%2Fcheckout',
    );
    // Demo notice is always visible next to the checkout button.
    expect(within(summary).getByText(/оплата не списывается/)).toBeInTheDocument();
  });

  it('changes quantity, removes a line and persists the guest cart', async () => {
    mockFetch(catalogRoutes());
    const { user } = renderWithProviders(<CartPage />, {
      route: '/cart',
      cart: 'real',
      guestItems: [guest(novaX1, 1), guest(pulse, 2)],
    });

    const novaStepper = screen.getByRole('group', { name: `Количество: ${novaX1.name}` });
    await user.click(within(novaStepper).getByRole('button', { name: 'Увеличить количество' }));
    expect(within(novaStepper).getByRole('spinbutton')).toHaveValue(2);
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEYS.guestCart) ?? '[]') as GuestCartItem[];
    expect(saved.find((i) => i.product.id === novaX1.id)?.quantity).toBe(2);

    await user.click(screen.getByRole('button', { name: `Удалить «${pulse.name}» из корзины` }));
    expect(screen.queryByRole('link', { name: pulse.name })).not.toBeInTheDocument();
    expect(await screen.findByText(`«${pulse.name}» удалён из корзины`)).toBeInTheDocument();
    expect(screen.getByText('Товары, 2 товара')).toBeInTheDocument();
  });

  it('clears the cart after confirmation and shows the empty state', async () => {
    mockFetch(catalogRoutes());
    const { user } = renderWithProviders(<CartPage />, { route: '/cart', cart: 'real', guestItems: [guest()] });

    await user.click(screen.getByRole('button', { name: 'Очистить корзину' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Очистить корзину?' });
    await user.click(within(dialog).getByRole('button', { name: 'Очистить' }));

    expect(await screen.findByRole('heading', { name: 'Корзина пуста' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Перейти в каталог' })).toHaveAttribute('href', '/catalog');
    expect(window.localStorage.getItem(STORAGE_KEYS.guestCart)).toBeNull();
  });

  it('cancelling the clear dialog keeps the items', async () => {
    mockFetch(catalogRoutes());
    const { user } = renderWithProviders(<CartPage />, { route: '/cart', cart: 'real', guestItems: [guest()] });
    await user.click(screen.getByRole('button', { name: 'Очистить корзину' }));
    await user.click(screen.getByRole('button', { name: 'Отмена' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: novaX1.name })).toBeInTheDocument();
  });

  it('warns when the catalog has less stock than the guest cart and blocks checkout', async () => {
    mockFetch(catalogRoutes({ 8: { body: { ...pulse, stock: 1 } } }));
    const { user } = renderWithProviders(<CartPage />, { route: '/cart', cart: 'real', guestItems: [guest(pulse, 3)] });

    expect(await screen.findByText('В наличии только 1 шт.')).toBeInTheDocument();
    expect(screen.getByText('Некоторые товары нельзя заказать')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Оформить заказ' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Уменьшить до 1 шт.' }));
    await waitFor(() => expect(screen.queryByText('В наличии только 1 шт.')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Оформить заказ' })).toBeInTheDocument();
  });

  it('marks products that disappeared from the catalog (404) as unavailable', async () => {
    mockFetch(catalogRoutes({ 1: { status: 404, body: { detail: 'Product not found' } } }));
    renderWithProviders(<CartPage />, { route: '/cart', cart: 'real', guestItems: [guest(novaX1, 1)] });
    expect(await screen.findByText('Товар больше недоступен — удалите его из корзины.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Оформить заказ' })).toBeDisabled();
    expect(screen.getByRole('group', { name: `Количество: ${novaX1.name}` })).toBeInTheDocument();
  });

  it('shows the empty state for an empty cart', () => {
    mockFetch([]);
    renderWithProviders(<CartPage />, { route: '/cart', cart: 'real', guestItems: [] });
    expect(screen.getByRole('heading', { name: 'Корзина пуста' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Очистить корзину' })).not.toBeInTheDocument();
  });
});

describe('CartPage (logged in)', () => {
  it('links to /checkout and reports a failed quantity change', async () => {
    mockFetch([]);
    const setQuantity = async () => {
      throw new ApiError({ status: 400, detail: "Not enough stock for product 'Смартфон Nova X1'" });
    };
    const { user, cart } = renderWithProviders(<CartPage />, {
      route: '/cart',
      auth: 'customer',
      cart: { mode: 'server', items: [makeCartLine(novaX1, 1)], setQuantity },
    });
    expect(screen.getByRole('link', { name: 'Оформить заказ' })).toHaveAttribute('href', '/checkout');
    expect(screen.queryByText(/товары из корзины\s+сохранятся/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Увеличить количество' }));
    expect(await screen.findByText(/недостаточно на складе/)).toBeInTheDocument();
    expect(cart?.items).toHaveLength(1);
  });

  it('flags server lines that are out of stock', () => {
    mockFetch([]);
    renderWithProviders(<CartPage />, {
      route: '/cart',
      auth: 'customer',
      cart: { mode: 'server', items: [makeCartLine({ ...novaX1, stock: 0 }, 1)] },
    });
    expect(screen.getByText('Товар закончился — удалите его из корзины.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Оформить заказ' })).toBeDisabled();
  });
});
