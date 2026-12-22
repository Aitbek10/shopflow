/** Key pages rendered in English. Catalog content (product and category names) stays as stored. */
import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { toGuestProduct } from '../cart/guestCart';
import { setLang } from '../i18n';
import { mockFetch } from '../test/fetchMock';
import { categories, makeOrder, page, products } from '../test/fixtures';
import { CYRILLIC, interfaceText } from '../test/interfaceText';
import { renderWithProviders } from '../test/renderWithProviders';
import CartPage from './account/CartPage';
import LoginPage from './account/LoginPage';
import OrderPage from './account/OrderPage';
import RegisterPage from './account/RegisterPage';
import CatalogPage from './storefront/CatalogPage';
import HomePage from './storefront/HomePage';

const [novaX1] = products;

describe('pages in English', () => {
  it('HomePage', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    const { container } = renderWithProviders(<HomePage />, { lang: 'en' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Electronics that are a pleasure to choose');
    expect(document.title).toBe('ShopFlow — demo online store (portfolio)');
    const arrivals = screen.getByRole('region', { name: 'New arrivals' });
    expect(await within(arrivals).findByText(novaX1.name)).toBeInTheDocument();
    expect(within(arrivals).getByText('₽24,990')).toBeInTheDocument();
    expect(within(arrivals).getByRole('button', { name: `Add to cart: ${novaX1.name}` })).toBeEnabled();
    expect(screen.getByRole('region', { name: 'About the project' })).toHaveTextContent('payments are not accepted');
    await within(screen.getByRole('region', { name: 'Categories' })).findByRole('link', { name: /Ноутбуки/ });
    expect(interfaceText(container).match(CYRILLIC)).toBeNull();
  });

  it('CatalogPage', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    const { container } = renderWithProviders(<CatalogPage />, { lang: 'en', route: '/catalog', path: '/catalog' });
    expect(screen.getByRole('heading', { level: 1, name: 'Catalog' })).toBeInTheDocument();
    expect(await screen.findByText(novaX1.name)).toBeInTheDocument();
    expect(document.title).toBe('Catalog — ShopFlow');
    expect(interfaceText(container).match(CYRILLIC)).toBeNull();
  });

  it('CartPage with a guest cart', async () => {
    mockFetch([{ path: `/products/${novaX1.id}`, body: novaX1 }]);
    const { container, user } = renderWithProviders(<CartPage />, {
      lang: 'en',
      route: '/cart',
      cart: 'real',
      guestItems: [{ product: toGuestProduct(novaX1), quantity: 2 }],
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Cart' })).toBeInTheDocument();
    const summary = screen.getByRole('complementary', { name: 'Your order' });
    expect(within(summary).getByText('Items, 2 products')).toBeInTheDocument();
    expect(within(summary).getAllByText('₽49,980').length).toBeGreaterThan(0);
    expect(within(summary).getByText(/you will not be charged/)).toBeInTheDocument();
    expect(interfaceText(container).match(CYRILLIC)).toBeNull();

    await user.click(screen.getByRole('button', { name: `Remove “${novaX1.name}” from the cart` }));
    expect(await screen.findByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument();
  });

  it('OrderPage', async () => {
    const order = makeOrder({ id: 42 });
    mockFetch([{ path: '/orders/42', body: order }]);
    const { container } = renderWithProviders(<OrderPage />, {
      lang: 'en',
      auth: 'customer',
      route: '/account/orders/42',
      path: '/account/orders/:id',
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Order #42' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Cancel order' })).toBeInTheDocument();
    expect(document.title).toBe('Order #42 — ShopFlow');
    const stored = [order.shipping_address, order.comment, ...order.items.map((i) => i.product_name)];
    expect(interfaceText(container, stored).match(CYRILLIC)).toBeNull();
  });

  it('LoginPage: validation messages on the screen follow a language switch', async () => {
    mockFetch([{ path: '/auth/demo-login', body: { enabled: true } }]);
    const { container, user } = renderWithProviders(<LoginPage />, { lang: 'en', route: '/login', path: '/login' });
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByLabelText(/^Email/)).toHaveAccessibleDescription('Enter your email.');
    expect(await screen.findByRole('button', { name: /Log in as a shopper/ })).toBeInTheDocument();
    expect(interfaceText(container).match(CYRILLIC)).toBeNull();

    act(() => setLang('ru'));
    expect(screen.getByLabelText(/^Email/)).toHaveAccessibleDescription('Введите email.');
    expect(document.title).toBe('Вход — ShopFlow');
  });

  it('RegisterPage', async () => {
    mockFetch([]);
    const { container } = renderWithProviders(<RegisterPage />, { lang: 'en', route: '/register', path: '/register' });
    expect(screen.getByRole('heading', { level: 1, name: 'Sign up' })).toBeInTheDocument();
    expect(interfaceText(container).match(CYRILLIC)).toBeNull();
  });
});
