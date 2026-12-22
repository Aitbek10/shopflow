import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { toGuestProduct } from '../../cart/guestCart';
import { compareStore } from '../../compare/compareStore';
import { AppLayout } from '../../layout/AppLayout';
import { errorMessage } from '../../api';
import { ApiError } from '../../api/client';
import { mockFetch } from '../../test/fetchMock';
import { categories, demoAdminUser, demoCustomerUser, makeCart, makeProductReviews, makeReview, page, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import ProductPage from '../storefront/ProductPage';
import CartPage from './CartPage';
import FavoritesPage from './FavoritesPage';
import ProfilePage from './ProfilePage';

describe('Demo shopper restrictions', () => {
  it('profile: explains the demo account instead of the name and password forms', () => {
    mockFetch([]);
    renderWithProviders(<ProfilePage />, { route: '/account', path: '/account', auth: 'demoCustomer' });
    const demo = screen.getByRole('region', { name: 'Демо-аккаунт' });
    expect(demo).toHaveTextContent('временный демо-аккаунт');
    expect(within(demo).getByRole('link', { name: 'Зарегистрироваться' })).toHaveAttribute('href', '/register');
    expect(screen.queryByRole('region', { name: 'Смена пароля' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Сохранить/ })).not.toBeInTheDocument();
    const account = screen.getByRole('region', { name: 'Аккаунт' });
    expect(within(account).getByText('Демо')).toBeInTheDocument();
  });

  it('profile: the demo admin gets the read-only explanation', () => {
    mockFetch([]);
    renderWithProviders(<ProfilePage />, { route: '/account', path: '/account', auth: 'demoAdmin' });
    expect(screen.getByRole('region', { name: 'Демо-аккаунт' })).toHaveTextContent('только для просмотра');
    expect(screen.getByText(demoAdminUser.email)).toBeInTheDocument();
  });

  it('the demo admin with a guest cart and guest favorites sees empty lists, not an endless loading', async () => {
    const guestItems = [{ product: toGuestProduct(products[0]), quantity: 1 }];
    mockFetch([
      { path: '/cart', body: makeCart([]) },
      { path: '/favorites/ids', body: [] },
      { path: '/favorites', body: page([]) },
    ]);
    const { unmount } = renderWithProviders(<CartPage />, { route: '/cart', auth: 'demoAdmin', cart: 'real', guestItems });
    expect(await screen.findByRole('heading', { name: 'Корзина пуста' })).toBeInTheDocument();
    unmount();

    renderWithProviders(<FavoritesPage />, {
      route: '/account/favorites',
      auth: 'demoAdmin',
      favorites: 'real',
      guestFavoriteIds: [products[0].id],
    });
    expect(await screen.findByRole('heading', { name: 'В избранном пока пусто' })).toBeInTheDocument();
  });

  it('reviews: the form is replaced by a hint with a link to registration', async () => {
    const phone = { ...products[0], rating_avg: '5.00', reviews_count: 1 };
    mockFetch([
      { path: '/categories', body: categories },
      { path: /^\/products\/slug\//, body: phone },
      { path: '/products', body: page([]) },
      { path: /^\/products\/\d+\/similar$/, body: [] },
      { path: '/products/1/reviews', body: makeProductReviews([makeReview({ id: 1, rating: 5 })]) },
    ]);
    renderWithProviders(<ProductPage />, {
      route: `/product/${phone.slug}`,
      path: '/product/:slug',
      auth: 'demoCustomer',
    });
    const section = await screen.findByRole('region', { name: /Отзывы/ });
    const hint = await within(section).findByText(/Демо-аккаунт не может оставлять отзывы/);
    expect(hint).toHaveTextContent('Демо-аккаунт не может оставлять отзывы — зарегистрируйтесь, чтобы написать отзыв.');
    expect(within(hint).getByRole('link', { name: 'зарегистрируйтесь' })).toHaveAttribute('href', '/register');
    expect(screen.queryByRole('form', { name: 'Написать отзыв' })).not.toBeInTheDocument();
  });

  it('translates the demo restriction errors from the API', () => {
    const message = (detail: string) => errorMessage(new ApiError({ status: 403, detail }));
    expect(message('Demo accounts cannot be changed')).toMatch(/Данные демо-аккаунта изменить нельзя/);
    expect(message('Demo accounts cannot write reviews')).toBe(
      'Демо-аккаунт не может оставлять отзывы — зарегистрируйтесь, чтобы написать отзыв.',
    );
    expect(message('Demo admin is read-only')).toMatch(/только для просмотра/);
  });
});

describe('Header', () => {
  it('marks a demo account with a "Демо" badge in the account menu', async () => {
    mockFetch([{ path: '/categories', body: categories }]);
    const { user } = renderWithProviders(<AppLayout />, { path: '/', auth: 'demoCustomer' });
    const trigger = screen.getByRole('button', { name: /Меню аккаунта: .*\(демо-аккаунт\)/ });
    expect(within(trigger).getByText('Демо')).toBeInTheDocument();
    await user.click(trigger);
    expect(screen.getByText('Временный демо-аккаунт')).toBeInTheDocument();
    expect(screen.getAllByText(demoCustomerUser.full_name ?? '-').length).toBeGreaterThan(0);
  });

  it('does not show the badge to regular accounts', () => {
    mockFetch([{ path: '/categories', body: categories }]);
    renderWithProviders(<AppLayout />, { path: '/', auth: 'customer' });
    expect(screen.queryByText('Демо', { selector: '*' })).not.toBeInTheDocument();
  });

  it('links to the comparison with the number of products', () => {
    compareStore.set([1, 2]);
    mockFetch([{ path: '/categories', body: categories }]);
    renderWithProviders(<AppLayout />, { path: '/' });
    expect(screen.getByRole('link', { name: 'Сравнение: 2 товара' })).toHaveAttribute('href', '/compare');
  });
});
