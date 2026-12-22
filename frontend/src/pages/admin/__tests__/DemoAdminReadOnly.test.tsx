import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminLayout } from '../../../layout/AdminLayout';
import { demo } from '../../../i18n/locales/ru/demo';
import { DEMO_ADMIN_NOTICE_ID } from '../../../lib/demo';
import { mockFetch } from '../../../test/fetchMock';
import { adminUser, categories, categoryShort, customerUser, makeOrder, makeProduct, page, products } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminCategoriesPage from '../AdminCategoriesPage';
import AdminProductEditPage from '../AdminProductEditPage';
import AdminProductsPage from '../AdminProductsPage';
import AdminPromoCodesPage from '../AdminPromoCodesPage';
import AdminReviewsPage from '../AdminReviewsPage';
import AdminUsersPage from '../AdminUsersPage';
import { OrderStatusControl } from '../components/OrderStatusControl';
import { makeAdminReview, makePromo } from './adminFixtures';

const DEMO_ADMIN_NOTICE = demo.adminNotice;
const DEMO_ADMIN_LOCKED_TITLE = demo.adminLockedTitle;

/** A locked control: still focusable and announced, but inert and explained. */
function expectLocked(element: HTMLElement) {
  expect(element).toHaveAttribute('aria-disabled', 'true');
  expect(element).toHaveAttribute('title', DEMO_ADMIN_LOCKED_TITLE);
  expect(element.getAttribute('aria-describedby') ?? '').toContain(DEMO_ADMIN_NOTICE_ID);
}

describe('Read-only demo admin', () => {
  it('AdminLayout shows the persistent read-only notice to the demo admin only', () => {
    mockFetch([]);
    const { unmount } = renderWithProviders(<AdminLayout />, { route: '/admin', auth: 'demoAdmin' });
    const notice = screen.getByText(DEMO_ADMIN_NOTICE);
    expect(notice.closest(`#${DEMO_ADMIN_NOTICE_ID}`)).not.toBeNull();
    expect(DEMO_ADMIN_NOTICE).toBe(
      'Демо-режим: админка только для просмотра. Изменения отключены, личные данные покупателей скрыты.',
    );
    unmount();

    renderWithProviders(<AdminLayout />, { route: '/admin', auth: 'admin' });
    expect(screen.queryByText(DEMO_ADMIN_NOTICE)).not.toBeInTheDocument();
  });

  it('products list: deleting is locked, opening the form stays available', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    const { user } = renderWithProviders(<AdminProductsPage />, {
      route: '/admin/products',
      path: '/admin/products',
      auth: 'demoAdmin',
    });
    const remove = await screen.findByRole('button', { name: `Удалить «${products[0].name}»` });
    expectLocked(remove);
    await user.click(remove);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(api.callsTo('DELETE', `/products/${products[0].id}`)).toHaveLength(0);
    for (const link of screen.getAllByRole('link', { name: /Добавить товар/ })) {
      expect(link).not.toHaveAttribute('aria-disabled');
    }
  });

  it('product form: can be opened and edited, but saving, deleting and image upload are disabled', async () => {
    const product = makeProduct({ id: 5, name: 'Ноутбук Aero 14', slug: 'aero-14', category: categoryShort('laptops') });
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
    ]);
    const { user } = renderWithProviders(<AdminProductEditPage />, {
      route: '/admin/products/5',
      path: '/admin/products/:id',
      auth: 'demoAdmin',
    });
    const name = await screen.findByRole('textbox', { name: /^Название/ });
    await user.type(name, ' Pro');
    expect(name).toHaveValue('Ноутбук Aero 14 Pro');
    await user.click(screen.getByRole('button', { name: 'Добавить характеристику' }));
    expect(screen.getByRole('textbox', { name: 'Название характеристики 1' })).toHaveFocus();

    expect(screen.getByText(/сохранение отключено: демо-админка только для просмотра/)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Сохранить изменения' });
    expectLocked(save);
    await user.click(save);
    expect(api.callsTo('PATCH', '/products/5')).toHaveLength(0);

    const remove = screen.getByRole('button', { name: 'Удалить' });
    expectLocked(remove);
    await user.click(remove);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();

    const file = screen.getByLabelText(/выберите файл/) as HTMLInputElement;
    expect(file).toBeDisabled();
    expect(file.getAttribute('aria-describedby') ?? '').toContain(DEMO_ADMIN_NOTICE_ID);
  });

  it('categories: the create form and deletion are locked', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page([], { total: 0 }) },
    ]);
    const { user } = renderWithProviders(<AdminCategoriesPage />, {
      route: '/admin/categories',
      path: '/admin/categories',
      auth: 'demoAdmin',
    });
    expectLocked(await screen.findByRole('button', { name: `Удалить категорию «${categories[0].name}»` }));
    const form = screen.getByRole('form', { name: 'Новая категория' });
    await user.type(within(form).getByRole('textbox', { name: /^Название/ }), 'Планшеты');
    const submit = within(form).getByRole('button', { name: 'Добавить категорию' });
    expectLocked(submit);
    await user.click(submit);
    expect(api.callsTo('POST', '/categories')).toHaveLength(0);
  });

  it('order status changes are locked', async () => {
    const api = mockFetch([]);
    const { user } = renderWithProviders(<OrderStatusControl order={makeOrder({ id: 42 }, 'pending')} />, {
      auth: 'demoAdmin',
    });
    const group = screen.getByRole('group', { name: 'Сменить статус заказа № 42' });
    const buttons = within(group).getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);
    for (const button of buttons) expectLocked(button);
    await user.click(buttons[0]);
    expect(api.calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('users: blocking and admin rights switches are disabled with an explanation', async () => {
    mockFetch([{ path: '/users', body: page([adminUser, customerUser]) }]);
    renderWithProviders(<AdminUsersPage />, { route: '/admin/users', path: '/admin/users', auth: 'demoAdmin' });
    const active = await screen.findByRole('switch', { name: `Учётная запись активна: ${customerUser.email}` });
    expect(active).toBeDisabled();
    expect(active.getAttribute('aria-describedby') ?? '').toContain(DEMO_ADMIN_NOTICE_ID);
    expect(screen.getByRole('switch', { name: `Права администратора: ${customerUser.email}` })).toBeDisabled();
  });

  it('promo codes: toggling and deleting are locked, the form saves nothing', async () => {
    const api = mockFetch([{ path: '/promo-codes', body: page([makePromo({ id: 1, code: 'DEMO10' })]) }]);
    const { user } = renderWithProviders(<AdminPromoCodesPage />, {
      route: '/admin/promo-codes',
      path: '/admin/promo-codes',
      auth: 'demoAdmin',
    });
    expectLocked(await screen.findByRole('button', { name: 'Выключить промокод DEMO10' }));
    expectLocked(screen.getByRole('button', { name: 'Удалить промокод DEMO10' }));

    await user.click(screen.getAllByRole('button', { name: /Новый промокод/ })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Новый промокод' });
    const submit = within(dialog).getByRole('button', { name: /Создать|Сохранить/ });
    expectLocked(submit);
    await user.click(submit);
    expect(api.callsTo('POST', '/promo-codes')).toHaveLength(0);
  });

  it('reviews: deletion is locked', async () => {
    const review = makeAdminReview({ id: 1 });
    mockFetch([
      { path: '/reviews', body: page([review]) },
      { path: '/products', body: page(products) },
    ]);
    const { user } = renderWithProviders(<AdminReviewsPage />, {
      route: '/admin/reviews',
      path: '/admin/reviews',
      auth: 'demoAdmin',
    });
    const remove = await screen.findByRole('button', {
      name: `Удалить отзыв ${review.author_email} о «${review.product_name}»`,
    });
    expectLocked(remove);
    await user.click(remove);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('a real admin keeps every control enabled', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    renderWithProviders(<AdminProductsPage />, { route: '/admin/products', path: '/admin/products', auth: 'admin' });
    const remove = await screen.findByRole('button', { name: `Удалить «${products[0].name}»` });
    expect(remove).not.toHaveAttribute('aria-disabled');
    expect(remove).not.toHaveAttribute('title', DEMO_ADMIN_LOCKED_TITLE);
  });
});
