import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MAIN_ID } from '../../lib/focusMain';
import { recentlyViewedStore } from '../../lib/recentlyViewed';
import { STORAGE_KEYS } from '../../lib/storage';
import { mockFetch } from '../../test/fetchMock';
import { categories, makeProduct, page, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import ProductPage from './ProductPage';
import { RecentlyViewedSection } from './components/RecentlyViewedSection';

const extra = makeProduct({ id: 30, name: 'Колонка Wave Mini', slug: 'wave-mini' });
const all = [...products, extra];

function byIdsRoute() {
  return {
    path: '/products/by-ids',
    body: (req: { query: URLSearchParams }) =>
      (req.query.get('ids') ?? '')
        .split(',')
        .map(Number)
        .map((id) => all.find((p) => p.id === id))
        .filter(Boolean),
  };
}

const names = (section: HTMLElement) =>
  within(section)
    .getAllByRole('article')
    .map((a) => within(a).getByRole('heading').textContent);

describe('RecentlyViewedSection', () => {
  it('is hidden (and sends no request) when the history is empty', () => {
    const api = mockFetch([byIdsRoute()]);
    renderWithProviders(<RecentlyViewedSection />);
    expect(screen.queryByRole('region', { name: 'Вы недавно смотрели' })).not.toBeInTheDocument();
    expect(api.calls).toHaveLength(0);
  });

  it('loads the remembered products in order, without the excluded one, and clears the history', async () => {
    window.localStorage.setItem(STORAGE_KEYS.recentlyViewed, JSON.stringify([30, products[0].id, products[2].id]));
    const api = mockFetch([byIdsRoute()]);
    const { user } = renderWithProviders(<RecentlyViewedSection excludeId={products[0].id} />);

    const section = await screen.findByRole('region', { name: 'Вы недавно смотрели' });
    await within(section).findByText('Колонка Wave Mini');
    expect(names(section)).toEqual(['Колонка Wave Mini', products[2].name]);
    expect(api.callsTo('GET', '/products/by-ids')[0].query.get('ids')).toBe(`30,${products[2].id}`);

    await user.click(within(section).getByRole('button', { name: 'Очистить историю' }));
    expect(screen.queryByRole('region', { name: 'Вы недавно смотрели' })).not.toBeInTheDocument();
    expect(window.localStorage.getItem(STORAGE_KEYS.recentlyViewed)).toBeNull();
    expect(screen.getByText('История просмотров очищена')).toBeInTheDocument();
  });

  it('fills the places of products that are gone with older ones', async () => {
    window.localStorage.setItem(STORAGE_KEYS.recentlyViewed, JSON.stringify([901, 902, products[0].id, 30, products[2].id]));
    mockFetch([byIdsRoute()]);
    renderWithProviders(<RecentlyViewedSection limit={2} />);
    const section = await screen.findByRole('region', { name: 'Вы недавно смотрели' });
    await within(section).findByText('Колонка Wave Mini');
    expect(names(section)).toEqual([products[0].name, 'Колонка Wave Mini']);
  });

  it('moves the focus to the page content when the history is cleared', async () => {
    window.localStorage.setItem(STORAGE_KEYS.recentlyViewed, '[30]');
    mockFetch([byIdsRoute()]);
    const { user } = renderWithProviders(
      <main id={MAIN_ID} tabIndex={-1}>
        <RecentlyViewedSection />
      </main>,
    );
    await user.click(await screen.findByRole('button', { name: 'Очистить историю' }));
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('reacts to history changes made in another tab', async () => {
    mockFetch([byIdsRoute()]);
    renderWithProviders(<RecentlyViewedSection />);
    expect(screen.queryByRole('region', { name: 'Вы недавно смотрели' })).not.toBeInTheDocument();

    act(() => {
      window.localStorage.setItem(STORAGE_KEYS.recentlyViewed, '[30]');
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.recentlyViewed }));
    });
    const section = await screen.findByRole('region', { name: 'Вы недавно смотрели' });
    expect(await within(section).findByText('Колонка Wave Mini')).toBeInTheDocument();
  });

  it('stays hidden when the request fails', async () => {
    window.localStorage.setItem(STORAGE_KEYS.recentlyViewed, '[30]');
    const api = mockFetch([{ path: '/products/by-ids', status: 500, body: { detail: 'boom' } }]);
    renderWithProviders(<RecentlyViewedSection />);
    await waitFor(() => expect(api.callsTo('GET', '/products/by-ids')).toHaveLength(1));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Вы недавно смотрели' })).not.toBeInTheDocument(),
    );
  });
});

describe('ProductPage: recently viewed', () => {
  it('records the viewed product and shows the history without it', async () => {
    window.localStorage.setItem(STORAGE_KEYS.recentlyViewed, '[30]');
    const phone = products[0];
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: /^\/products\/slug\//, body: phone },
      { path: '/products', body: page([]) },
      { path: /^\/products\/\d+\/similar$/, body: [] },
      byIdsRoute(),
    ]);
    renderWithProviders(<ProductPage />, { route: `/product/${phone.slug}`, path: '/product/:slug' });

    expect(await screen.findByRole('heading', { level: 1, name: phone.name })).toBeInTheDocument();
    await waitFor(() => expect(recentlyViewedStore.get()).toEqual([phone.id, 30]));
    const section = await screen.findByRole('region', { name: 'Вы недавно смотрели' });
    expect(await within(section).findByText('Колонка Wave Mini')).toBeInTheDocument();
    expect(within(section).queryByText(phone.name)).not.toBeInTheDocument();
    expect(api.callsTo('GET', '/products/by-ids').every((c) => c.query.get('ids') === '30')).toBe(true);
    // No similar products -> no "Похожие товары" section.
    expect(screen.queryByRole('region', { name: 'Похожие товары' })).not.toBeInTheDocument();
  });
});
