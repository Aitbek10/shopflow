import { screen, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../test/fetchMock';
import { categories, makeCartLine, products } from '../test/fixtures';
import { renderWithProviders } from '../test/renderWithProviders';
import { AdminLayout } from './AdminLayout';
import { AppLayout } from './AppLayout';

function renderLayout(options: Parameters<typeof renderWithProviders>[1] = {}) {
  mockFetch([{ path: '/categories', body: categories }]);
  return renderWithProviders(<AppLayout />, {
    path: '/',
    extraRoutes: (
      <Route element={<AppLayout />}>
        <Route path="/catalog" element={<p>catalog page</p>} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<p>admin home</p>} />
        </Route>
      </Route>
    ),
    ...options,
  });
}

describe('AppLayout', () => {
  it('always shows the demo banner, landmarks and footer note', async () => {
    const { user } = renderLayout();
    const banner = screen.getByRole('complementary', { name: 'Демо-проект' });
    expect(banner).toHaveTextContent('Товары вымышленные, заказы не выполняются, оплата не принимается.');
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent('ShopFlow — учебный pet-проект');
    expect(screen.getByRole('link', { name: 'Перейти к содержимому' })).toHaveAttribute('href', '#main');

    // collapsible, but never removed
    await user.click(within(banner).getByRole('button', { name: /Свернуть/ }));
    expect(screen.getByRole('complementary', { name: 'Демо-проект' })).toHaveTextContent('Демо-проект');
  });

  it('renders categories from the API and submits search to /catalog?q=', async () => {
    const { user } = renderLayout();
    const nav = await screen.findByRole('navigation', { name: 'Категории' });
    expect(await within(nav).findByRole('link', { name: 'Ноутбуки' })).toHaveAttribute('href', '/catalog?category=laptops');
    const search = screen.getAllByRole('combobox', { name: 'Поиск по каталогу' })[0];
    await user.type(search, 'наушники{Enter}');
    expect(screen.getByTestId('location')).toHaveTextContent('/catalog?q=');
    expect(await screen.findByText('catalog page')).toBeInTheDocument();
  });

  it('shows the cart count and the account menu with admin link for admins', async () => {
    const { user } = renderLayout({ auth: 'admin', cart: { items: [makeCartLine(products[0], 3)] } });
    expect(screen.getByRole('link', { name: 'Корзина: 3 товара' })).toHaveAttribute('href', '/cart');
    await user.click(screen.getByRole('button', { name: /Меню аккаунта/ }));
    const menu = screen.getByRole('menu');
    expect(within(menu).getByRole('menuitem', { name: 'Админ-панель' })).toHaveAttribute('href', '/admin');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('shows login/register links for guests', () => {
    renderLayout();
    expect(screen.getAllByRole('link', { name: /Войти/ })[0]).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Регистрация' })).toHaveAttribute('href', '/register');
  });

  it('opens an accessible mobile menu that closes on Escape', async () => {
    const { user } = renderLayout();
    await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
    const dialog = screen.getByRole('dialog', { name: 'Меню' });
    expect(within(dialog).getByText(/Товары вымышленные/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Меню' })).not.toBeInTheDocument();
  });

  it('Escape in the menu search closes the suggestions first, then the menu', async () => {
    const { user } = renderLayout();
    await user.click(screen.getByRole('button', { name: 'Открыть меню' }));
    const dialog = screen.getByRole('dialog', { name: 'Меню' });
    const search = within(dialog).getByRole('combobox', { name: 'Поиск по каталогу' });
    await user.type(search, 'наушники');
    expect(search).toHaveAttribute('aria-expanded', 'true');

    await user.keyboard('{Escape}');
    expect(dialog).toBeInTheDocument();
    expect(search).toHaveAttribute('aria-expanded', 'false');
    expect(search).toHaveValue('наушники');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Меню' })).not.toBeInTheDocument();
  });

  it('moves the focus to the page content after a search', async () => {
    const { user } = renderLayout();
    const search = screen.getAllByRole('combobox', { name: 'Поиск по каталогу' })[0];
    await user.type(search, 'наушники{Enter}');
    expect(await screen.findByText('catalog page')).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('renders the admin side navigation', async () => {
    renderLayout({ route: '/admin', auth: 'admin' });
    const nav = await screen.findByRole('navigation', { name: 'Разделы админ-панели' });
    expect(within(nav).getByRole('link', { name: 'Обзор' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Статистика' })).toHaveAttribute('href', '/admin/stats');
    expect(within(nav).getByRole('link', { name: 'Промокоды' })).toHaveAttribute('href', '/admin/promo-codes');
    expect(within(nav).getByRole('link', { name: 'Отзывы' })).toHaveAttribute('href', '/admin/reviews');
    expect(screen.getByRole('complementary', { name: 'Демо-проект' })).toBeInTheDocument();
  });
});
