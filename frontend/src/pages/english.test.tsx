/** Key pages rendered in English, the texts of the catalog included. */
import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { toGuestProduct } from '../cart/guestCart';
import { setLang } from '../i18n';
import { STORAGE_KEYS } from '../lib/storage';
import { mockFetch } from '../test/fetchMock';
import { categories, makeOrder, makeProductReviews, page, products } from '../test/fixtures';
import { CYRILLIC, interfaceText } from '../test/interfaceText';
import { renderWithProviders } from '../test/renderWithProviders';
import CartPage from './account/CartPage';
import LoginPage from './account/LoginPage';
import OrderPage from './account/OrderPage';
import RegisterPage from './account/RegisterPage';
import CatalogPage from './storefront/CatalogPage';
import ComparePage from './storefront/ComparePage';
import HomePage from './storefront/HomePage';
import ProductPage from './storefront/ProductPage';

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
    expect(await within(arrivals).findByText('Nova X1 Smartphone')).toBeInTheDocument();
    expect(within(arrivals).getByText('₽24,990')).toBeInTheDocument();
    expect(within(arrivals).getByRole('button', { name: 'Add to cart: Nova X1 Smartphone' })).toBeEnabled();
    expect(screen.getByRole('region', { name: 'About the project' })).toHaveTextContent('payments are not accepted');
    await within(screen.getByRole('region', { name: 'Categories' })).findByRole('link', { name: /Laptops/ });
    expect(interfaceText(container).match(CYRILLIC)).toBeNull();
  });

  it('CatalogPage', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    const { container } = renderWithProviders(<CatalogPage />, { lang: 'en', route: '/catalog', path: '/catalog' });
    expect(screen.getByRole('heading', { level: 1, name: 'Catalog' })).toBeInTheDocument();
    expect(await screen.findByText('Nova X1 Smartphone')).toBeInTheDocument();
    expect(document.title).toBe('Catalog — ShopFlow');
    expect(interfaceText(container).match(CYRILLIC)).toBeNull();
  });

  it('CatalogPage: sorting by name and corrections use the English names', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page([]) },
      { path: '/products/suggest', body: { products: [], categories: [], did_you_mean: 'Nova X1 Smartphone' } },
    ]);
    const route = '/catalog?q=smartphnoe&sort=name';
    renderWithProviders(<CatalogPage />, { lang: 'en', route, path: '/catalog' });
    expect(await screen.findByText(/Nova X1 Smartphone/)).toBeInTheDocument();
    expect(api.callsTo('GET', '/products')[0].query.get('lang')).toBe('en');
    expect(api.callsTo('GET', '/products/suggest')[0].query.get('lang')).toBe('en');
  });

  it('ProductPage and ComparePage: specifications', async () => {
    const specs = [{ name: 'Вес', value: '189 г', name_en: 'Weight', value_en: '189 g' }];
    const [phone, lite] = [
      { ...novaX1, specs },
      { ...products[1], specs },
    ];
    mockFetch([
      { path: '/categories', body: categories },
      { path: /^\/products\/slug\//, body: phone },
      { path: /^\/products\/\d+\/similar$/, body: [lite] },
      { path: /^\/products\/\d+\/reviews$/, body: makeProductReviews([]) },
      { path: '/products/by-ids', body: [phone, lite] },
    ]);
    const route = '/product/nova-x1';
    const product = renderWithProviders(<ProductPage />, { lang: 'en', route, path: '/product/:slug' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Nova X1 Smartphone' })).toBeInTheDocument();
    expect(screen.getByText('A fictional product for tests.')).toBeInTheDocument();
    expect(screen.getByText('Weight').nextSibling).toHaveTextContent('189 g');
    await screen.findByText('Nova Lite Smartphone');
    expect(interfaceText(product.container).match(CYRILLIC)).toBeNull();
    product.unmount();

    window.localStorage.setItem(STORAGE_KEYS.compare, JSON.stringify([phone.id, lite.id]));
    const compare = renderWithProviders(<ComparePage />, { lang: 'en', route: '/compare', path: '/compare' });
    expect(await screen.findByRole('rowheader', { name: 'Weight' })).toBeInTheDocument();
    expect(interfaceText(compare.container).match(CYRILLIC)).toBeNull();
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

    await user.click(screen.getByRole('button', { name: 'Remove “Nova X1 Smartphone” from the cart' }));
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
    const stored = [order.shipping_address, order.comment];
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
