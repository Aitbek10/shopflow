import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../../lib/storage';
import { mockFetch } from '../../test/fetchMock';
import { page, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import FavoritesPage from './FavoritesPage';

describe('FavoritesPage', () => {
  it('shows the server favorites of a logged-in user', async () => {
    const api = mockFetch([
      { path: '/favorites/ids', body: [5, 1] },
      { path: '/favorites', body: page([products[2], products[0]], { limit: 12 }) },
    ]);
    renderWithProviders(<FavoritesPage />, { route: '/account/favorites', auth: 'customer', favorites: 'real' });
    expect(await screen.findByRole('article', { name: 'Ноутбук Aero 14' })).toBeInTheDocument();
    expect(screen.getByText('В избранном: 2 товара')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'В избранное: Ноутбук Aero 14' })).toHaveAttribute('aria-pressed', 'true');
    expect(api.callsTo('GET', '/favorites')[0].query.get('limit')).toBe('12');
  });

  it('shows guest favorites from this browser and hides products that are gone', async () => {
    window.localStorage.setItem(STORAGE_KEYS.guestFavorites, JSON.stringify([8, 404]));
    mockFetch([
      { path: '/products/8', body: products[3] },
      { path: '/products/404', status: 404, body: { detail: 'Product not found' } },
    ]);
    const { user } = renderWithProviders(<FavoritesPage />, { route: '/account/favorites', favorites: 'real' });
    expect(await screen.findByRole('article', { name: 'Наушники Pulse ANC' })).toBeInTheDocument();
    expect(screen.getByText(/сохранено только в этом браузере/)).toBeInTheDocument();
    expect(screen.getByText('Один товар больше недоступен в каталоге.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Убрать из избранного' }));
    await waitFor(() => expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.guestFavorites) ?? '[]')).toEqual([8]));
  });

  it('shows an empty state', () => {
    mockFetch([]);
    renderWithProviders(<FavoritesPage />, { route: '/account/favorites', favorites: 'real' });
    expect(screen.getByText('В избранном пока пусто')).toBeInTheDocument();
  });
});
