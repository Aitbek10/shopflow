import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../test/fetchMock';
import { categories } from '../test/fixtures';
import { renderWithProviders } from '../test/renderWithProviders';
import { AppLayout } from './AppLayout';

describe('Header favorites link', () => {
  it('links to the favorites page with the count', () => {
    mockFetch([{ path: '/categories', body: categories }]);
    renderWithProviders(<AppLayout />, { path: '/', favorites: { ids: [1, 5, 8] } });
    expect(screen.getByRole('link', { name: 'Избранное: 3 товара' })).toHaveAttribute('href', '/account/favorites');
  });

  it('shows a plain label when empty (DemoBanner stays)', () => {
    mockFetch([{ path: '/categories', body: categories }]);
    renderWithProviders(<AppLayout />, { path: '/' });
    expect(screen.getByRole('link', { name: 'Избранное' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Демо-проект' })).toBeInTheDocument();
  });
});
