import { act, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '../lib/storage';
import { mockFetch } from '../test/fetchMock';
import { renderWithProviders } from '../test/renderWithProviders';
import { useFavorites } from './FavoritesContext';
import { FavoriteButton } from './FavoriteButton';

function Probe() {
  const { count, ids } = useFavorites();
  return (
    <p data-testid="probe">
      {count}:{ids.join(',')}
    </p>
  );
}

function ui() {
  return (
    <>
      <FavoriteButton productId={1} productName="Смартфон Nova X1" />
      <FavoriteButton productId={2} productName="Ноутбук Aero 14" variant="button" />
      <Probe />
    </>
  );
}

describe('FavoritesProvider', () => {
  it('keeps guest favorites in localStorage', async () => {
    mockFetch([]);
    const { user } = renderWithProviders(ui(), { favorites: 'real' });
    const heart = screen.getByRole('button', { name: 'В избранное: Смартфон Nova X1' });
    expect(heart).toHaveAttribute('aria-pressed', 'false');

    await user.click(heart);
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('probe')).toHaveTextContent('1:1');
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.guestFavorites) ?? '[]')).toEqual([1]);

    const button = screen.getByRole('button', { name: /В избранное: Ноутбук Aero 14/ });
    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAttribute('title', 'Убрать из избранного');
    expect(screen.getByTestId('probe')).toHaveTextContent('2:2,1');

    await user.click(heart);
    expect(heart).toHaveAttribute('aria-pressed', 'false');
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.guestFavorites) ?? '[]')).toEqual([2]);
  });

  it('updates optimistically for users and rolls back on errors', async () => {
    const api = mockFetch([
      { path: '/favorites/ids', body: [2] },
      { method: 'PUT', path: '/favorites/1', status: 204, delay: 30 },
      { method: 'DELETE', path: '/favorites/2', status: 404, body: { detail: 'Not Found' } },
    ]);
    const { user } = renderWithProviders(ui(), { favorites: 'real', auth: 'customer' });
    await waitFor(() => expect(screen.getByTestId('probe')).toHaveTextContent('1:2'));

    const heart = screen.getByRole('button', { name: 'В избранное: Смартфон Nova X1' });
    await user.click(heart);
    // Optimistic: pressed before the server answered.
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(api.callsTo('PUT', '/favorites/1')).toHaveLength(1));

    const second = screen.getByRole('button', { name: /В избранное: Ноутбук Aero 14/ });
    expect(second).toHaveAttribute('aria-pressed', 'true');
    await user.click(second);
    // Rolled back after the failed DELETE, with an error toast.
    await waitFor(() => expect(second).toHaveAttribute('aria-pressed', 'true'));
    expect(await screen.findByText('Не найдено.')).toBeInTheDocument();
  });

  it('shows the limit error for users at 200 favorites', async () => {
    mockFetch([
      { path: '/favorites/ids', body: [] },
      {
        method: 'PUT',
        path: '/favorites/1',
        status: 409,
        body: { detail: 'Favorites limit reached: remove some products first' },
      },
    ]);
    const { user } = renderWithProviders(ui(), { favorites: 'real', auth: 'customer' });
    const heart = screen.getByRole('button', { name: 'В избранное: Смартфон Nova X1' });
    await user.click(heart);
    expect(await screen.findByText(/максимум товаров \(200\)/)).toBeInTheDocument();
    expect(heart).toHaveAttribute('aria-pressed', 'false');
  });

  it('moves guest favorites into the account after login', async () => {
    const api = mockFetch([
      { path: '/favorites/ids', body: [] },
      { method: 'PUT', path: /^\/favorites\/\d+$/, status: 204 },
    ]);
    window.localStorage.setItem(STORAGE_KEYS.guestFavorites, JSON.stringify([3, 1]));
    renderWithProviders(ui(), { favorites: 'real', auth: 'customer' });
    await waitFor(() => expect(api.callsTo('PUT', /^\/favorites\//)).toHaveLength(2));
    // Oldest first, so the newest stays on top.
    expect(api.callsTo('PUT', /^\/favorites\//).map((c) => c.path)).toEqual(['/favorites/1', '/favorites/3']);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() => expect(window.localStorage.getItem(STORAGE_KEYS.guestFavorites)).toBeNull());
    expect(await screen.findByText(/перенесено в аккаунт: 2 товара/)).toBeInTheDocument();
  });
});
