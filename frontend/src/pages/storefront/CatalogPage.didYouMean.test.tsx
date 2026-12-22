import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ProductRead } from '../../api/types';
import { mockFetch, type MockRequest } from '../../test/fetchMock';
import { categories, page, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import CatalogPage from './CatalogPage';

function productsBody(items: ProductRead[]) {
  return (req: MockRequest) => {
    const q = (req.query.get('q') ?? '').toLowerCase();
    const list = q ? items.filter((p) => p.name.toLowerCase().includes(q)) : items;
    return page(list, { total: list.length });
  };
}

function setup(route: string, didYouMean: string | null) {
  const api = mockFetch([
    { path: '/categories', body: categories },
    { path: '/products', body: productsBody(products) },
    { path: '/products/suggest', body: { products: [], categories: [], did_you_mean: didYouMean } },
  ]);
  const utils = renderWithProviders(<CatalogPage />, { route, path: '/catalog' });
  return { api, ...utils };
}

describe('CatalogPage: "Возможно, вы искали"', () => {
  it('suggests the corrected query when the search finds nothing and applies it on click', async () => {
    const { api, user } = setup('/catalog?q=yfeiybrb', 'наушники');
    const link = await screen.findByRole('link', { name: '«наушники»' });
    expect(screen.getByText(/Возможно, вы искали:/)).toBeInTheDocument();
    expect(api.callsTo('GET', '/products/suggest')[0].query.get('q')).toBe('yfeiybrb');

    await user.click(link);
    await waitFor(() =>
      expect(decodeURIComponent(screen.getByTestId('location').textContent ?? '')).toBe('/catalog?q=наушники'),
    );
    // Names are highlighted with the query, so look the cards up by their accessible name.
    expect(await screen.findByRole('article', { name: 'Наушники Pulse ANC' })).toBeInTheDocument();
  });

  it('does not ask for suggestions when products were found', async () => {
    const { api } = setup('/catalog?q=Nova', null);
    expect(await screen.findByRole('article', { name: 'Смартфон Nova X1' })).toBeInTheDocument();
    expect(api.callsTo('GET', '/products/suggest')).toHaveLength(0);
  });

  it('shows the plain empty state when there is no correction', async () => {
    const { api } = setup('/catalog?q=zzzz', null);
    await waitFor(() => expect(api.callsTo('GET', '/products/suggest')).toHaveLength(1));
    expect(screen.queryByText(/Возможно, вы искали/)).not.toBeInTheDocument();
  });
});
