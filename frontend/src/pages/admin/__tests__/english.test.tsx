/** The admin area rendered in English. Names stored in the database stay as they are. */
import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { OrderRead } from '../../../api/types';
import { setLang } from '../../../i18n';
import { AdminLayout } from '../../../layout/AdminLayout';
import { mockFetch, type MockRequest } from '../../../test/fetchMock';
import {
  adminUser,
  categories,
  categoryShort,
  customerUser,
  demoAdminUser,
  makeOrder,
  makeProduct,
  page,
  products,
} from '../../../test/fixtures';
import { CYRILLIC, interfaceText } from '../../../test/interfaceText';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminCategoriesPage from '../AdminCategoriesPage';
import AdminDashboardPage from '../AdminDashboardPage';
import AdminOrdersPage from '../AdminOrdersPage';
import AdminProductEditPage from '../AdminProductEditPage';
import AdminProductsPage from '../AdminProductsPage';
import AdminPromoCodesPage from '../AdminPromoCodesPage';
import AdminReviewsPage from '../AdminReviewsPage';
import AdminStatsPage from '../AdminStatsPage';
import AdminUsersPage from '../AdminUsersPage';
import { describeSeries, formatCompact, formatDay, formatDayLong } from '../components/salesChartModel';
import { formatFileSize } from '../components/productImageModel';
import { makeAdminReview, makePromo, makeSalesStats } from './adminFixtures';

/** What the backend sends to the demo admin instead of personal data (app/core/privacy.py). */
const HIDDEN = 'Скрыто в демо-режиме';
const stats = makeSalesStats(30);
const topNames = stats.top_products.map((p) => p.name);

const itemNames = (orders: OrderRead[]) => orders.flatMap((o) => o.items.map((i) => i.product_name));

/** The whole document: dialogs and toasts are rendered next to the page. */
function expectEnglish(stored: readonly (string | null)[] = []) {
  expect(interfaceText(document.body, stored).match(CYRILLIC)).toBeNull();
}

describe('admin area in English', () => {
  it('AdminLayout: navigation and the read-only notice', () => {
    mockFetch([]);
    renderWithProviders(<AdminLayout />, { lang: 'en', route: '/admin', auth: 'demoAdmin' });
    const nav = screen.getByRole('navigation', { name: 'Admin panel sections' });
    expect(within(nav).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Overview',
      'Statistics',
      'Products',
      'Categories',
      'Orders',
      'Users',
      'Promo codes',
      'Reviews',
    ]);
    expect(screen.getByText(/^Demo mode: the admin panel is view only\./)).toBeInTheDocument();
    expectEnglish();
  });

  it('dashboard', async () => {
    const recent = [makeOrder({ id: 42 }, 'pending')];
    mockFetch([
      { path: '/products', body: page([], { total: 37, limit: 1 }) },
      { path: '/categories', body: categories },
      { path: '/users', body: page([adminUser, customerUser]) },
      {
        path: '/orders/all',
        body: (req: MockRequest) => (req.query.get('status') ? page([], { total: 1 }) : page(recent, { total: 8 })),
      },
      { path: '/stats/sales', body: stats },
    ]);
    renderWithProviders(<AdminDashboardPage />, { lang: 'en', route: '/admin', auth: 'admin' });
    expect(screen.getByRole('heading', { level: 1, name: 'Overview' })).toBeInTheDocument();
    expect(document.title).toBe('Admin panel — ShopFlow');
    expect(await screen.findByRole('link', { name: 'Awaiting payment: 1 order' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Open order #42' })).toBeInTheDocument();
    const sales = screen.getByRole('region', { name: 'Revenue for the last 30 days' });
    expect(await within(sales).findByText('₽150,000')).toBeInTheDocument();
    expect(within(sales).getByRole('img', { name: /^Revenue by day, .+ Total: ₽150,000\. Highest: / })).toBeInTheDocument();
    expectEnglish();
  });

  it('products: list, deleting and the toast', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
      { method: 'DELETE', path: `/products/${products[0].id}`, status: 204 },
    ]);
    const { user } = renderWithProviders(<AdminProductsPage />, { lang: 'en', route: '/admin/products', auth: 'admin' });
    expect(await screen.findByText(`Found: ${products.length} products`)).toBeInTheDocument();
    expect(document.title).toBe('Products — admin panel — ShopFlow');
    expectEnglish();

    await user.click(screen.getByRole('button', { name: `Delete “${products[0].name}”` }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete this product?' });
    expect(dialog).toHaveTextContent('will be permanently deleted');
    expectEnglish();
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await screen.findByText(`Product “${products[0].name}” deleted`)).toBeInTheDocument();
  });

  it('product form: errors on the screen follow a language switch', async () => {
    const product = makeProduct({
      id: 5,
      name: 'Ноутбук Aero 14',
      slug: 'aero-14',
      category: categoryShort('laptops'),
      specs: [{ name: 'Вес', value: '1,2 кг' }],
    });
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
      { method: 'PATCH', path: '/products/5', status: 409, body: { detail: 'Product with this slug already exists' } },
    ]);
    const { user } = renderWithProviders(<AdminProductEditPage />, {
      lang: 'en',
      route: '/admin/products/5',
      path: '/admin/products/:id',
      auth: 'admin',
    });
    const price = await screen.findByRole('textbox', { name: /^Price/ });
    expect(screen.getByRole('textbox', { name: 'Name of specification 1' })).toHaveValue('Вес');
    expect(screen.getByLabelText(/Drag a photo here or choose a file/)).toBeInTheDocument();
    expectEnglish([product.name, product.description, ...(product.specs ?? []).flatMap((s) => [s.name, s.value])]);

    // Client-side validation.
    await user.clear(price);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(price).toHaveAccessibleDescription(/Enter the price\.$/);
    expect(screen.getByRole('alert')).toHaveTextContent('Check the highlighted fields.');
    act(() => setLang('ru'));
    expect(price).toHaveAccessibleDescription(/Укажите цену\.$/);
    expect(screen.getByRole('alert')).toHaveTextContent('Проверьте выделенные поля.');

    // An answer of the server.
    act(() => setLang('en'));
    await user.type(price, '100');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const slug = screen.getByRole('textbox', { name: /^Slug/ });
    expect(await screen.findByText('A product with this slug already exists.')).toBeInTheDocument();
    act(() => setLang('ru'));
    expect(slug).toHaveAccessibleDescription(/Товар с таким slug уже существует\.$/);
  });

  it('categories', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page([], { total: 1 }) },
    ]);
    const { user } = renderWithProviders(<AdminCategoriesPage />, { lang: 'en', route: '/admin/categories', auth: 'admin' });
    expect(await screen.findByText(`Total: ${categories.length} categories`)).toBeInTheDocument();
    const [first] = categories;
    expect(
      await screen.findByRole('link', { name: `1 product in the category “${first.name}”` }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: `Delete the category “${first.name}”` }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('1 product of this category will not be deleted');
    expectEnglish();
  });

  it('orders: personal data hidden from the demo admin is translated', async () => {
    const orders = [makeOrder({ id: 42, shipping_address: HIDDEN, contact_phone: HIDDEN, comment: HIDDEN }, 'pending')];
    mockFetch([
      { path: '/orders/all', body: page(orders) },
      { path: '/users', body: page([{ ...customerUser, full_name: HIDDEN }]) },
    ]);
    renderWithProviders(<AdminOrdersPage />, { lang: 'en', route: '/admin/orders?open=42', auth: 'demoAdmin' });
    const group = await screen.findByRole('group', { name: 'Change the status of order #42' });
    expect(within(group).getByRole('button', { name: 'Mark as paid' })).toHaveAttribute(
      'title',
      'Not available in demo mode: the admin panel is view only',
    );
    expect(screen.getAllByText('Hidden in demo mode')).toHaveLength(3);
    expect(await screen.findByText(`Hidden in demo mode, ${customerUser.email}`)).toBeInTheDocument();
    expectEnglish(itemNames(orders));
  });

  it('users', async () => {
    const users = [adminUser, demoAdminUser, { ...customerUser, full_name: HIDDEN }];
    mockFetch([{ path: '/users', body: page(users) }]);
    const { user } = renderWithProviders(<AdminUsersPage />, { lang: 'en', route: '/admin/users', auth: 'admin' });
    expect(await screen.findByText('Total: 3 users')).toBeInTheDocument();
    expect(screen.getByText('Hidden in demo mode')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: `Account is active: ${customerUser.email}` }));
    expect(screen.getByRole('alertdialog', { name: 'Block this user?' })).toBeInTheDocument();
    expectEnglish([adminUser.full_name]);
  });

  it('statistics', async () => {
    mockFetch([{ path: '/stats/sales', body: stats }]);
    const { user } = renderWithProviders(<AdminStatsPage />, { lang: 'en', route: '/admin/stats', auth: 'admin' });
    const orders = await screen.findByRole('region', { name: 'Orders by day' });
    expect(screen.getByRole('radio', { name: '30 days' })).toBeChecked();
    await user.click(within(orders).getByRole('button', { name: 'Show as a table' }));
    expect(within(orders).getByRole('rowheader', { name: 'Sun, December 20' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Top 5 products by revenue' })).toHaveTextContent('(deleted)');
    expectEnglish(topNames);
  });

  it('promo codes: list and form', async () => {
    const promos = [
      makePromo({ id: 1, description: null, valid_until: '2099-01-01T00:00:00Z' }),
      makePromo({ id: 2, code: 'OLD', description: null, max_uses: 3, used_count: 3 }),
    ];
    mockFetch([{ path: '/promo-codes', body: page(promos) }]);
    const { user } = renderWithProviders(<AdminPromoCodesPage />, { lang: 'en', route: '/admin/promo-codes', auth: 'admin' });
    expect(await screen.findByText('Total: 2 promo codes')).toBeInTheDocument();
    expect(screen.getAllByText('10%')).toHaveLength(2);
    expect(screen.getByText('Used up')).toBeInTheDocument();
    expect(screen.getByText(/^until /)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete the promo code OLD' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('already been used in 3 orders');
    expectEnglish();
    await user.click(within(screen.getByRole('alertdialog')).getAllByRole('button', { name: 'Close' })[0]);

    await user.click(screen.getByRole('button', { name: 'New promo code' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'New promo code' }));
    await user.click(dialog.getByRole('button', { name: 'Create promo code' }));
    expect(dialog.getByText('Enter a code.')).toBeInTheDocument();
    await user.type(dialog.getByRole('textbox', { name: /^Discount, %/ }), '95');
    expect(dialog.getByText('A percentage discount must be between 1 and 90.')).toBeInTheDocument();
    expect(dialog.getByText('95% off any order.')).toBeInTheDocument();
    expectEnglish();
  });

  it('reviews', async () => {
    const reviews = [
      makeAdminReview({ id: 1, author_name: 'Покупатель', verified_purchase: true }),
      makeAdminReview({ id: 2, author_name: HIDDEN, text: null, updated_at: '2026-12-11T10:00:00Z' }),
    ];
    mockFetch([
      { path: '/reviews', body: page(reviews) },
      { path: '/products', body: page(products) },
    ]);
    renderWithProviders(<AdminReviewsPage />, { lang: 'en', route: '/admin/reviews', auth: 'admin' });
    expect(await screen.findByText('Found: 2 reviews')).toBeInTheDocument();
    expect(screen.getByText('Shopper')).toBeInTheDocument();
    expect(screen.getByText('Hidden in demo mode')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '1 star' })).toBeInTheDocument();
    expectEnglish(reviews.flatMap((r) => [r.product_name, r.text]));
  });

  it('chart and file size formats', () => {
    expect(formatDay('2026-12-20', 'en')).toBe('Dec 20');
    expect(formatDayLong('2026-12-20', 'en')).toBe('Sun, December 20');
    expect(formatCompact(125_000, 'en')).toBe('125K');
    expect(describeSeries('Orders', [], String, 'en')).toBe('Orders: no data.');
    expect(describeSeries('Orders', [{ date: '2026-12-20', value: 0 }], String, 'en')).toMatch(/no data for the period\.$/);
    expect(formatFileSize(1536, 'en')).toBe('1.5 KB');
    expect(formatFileSize(2 * 1024 * 1024, 'en')).toBe('2 MB');
  });
});
