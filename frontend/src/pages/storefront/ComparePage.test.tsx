import { act, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { compareStore } from '../../compare/compareStore';
import { MAIN_ID } from '../../lib/focusMain';
import { STORAGE_KEYS } from '../../lib/storage';
import { mockFetch } from '../../test/fetchMock';
import { categoryShort, makeProduct, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import ComparePage from './ComparePage';
import { ProductCard } from './components/ProductCard';

const orbit = makeProduct({
  id: 41,
  name: 'Смартфон Orbit 5',
  slug: 'orbit-5',
  price: '19990.00',
  stock: 3,
  category: categoryShort('smartphones'),
  specs: [
    { name: 'Экран', value: '6,1"' },
    { name: 'Вес', value: '170 г' },
    { name: 'Цвет', value: 'чёрный' },
  ],
});
const nova = makeProduct({
  id: 42,
  name: 'Смартфон Nova 7',
  slug: 'nova-7',
  price: '19990.00',
  stock: 3,
  category: categoryShort('smartphones'),
  specs: [
    { name: 'Экран', value: '6,7"' },
    { name: 'цвет', value: 'чёрный' },
    { name: 'Батарея', value: '5000 мА·ч' },
  ],
});
const catalog = [orbit, nova];

function setup(ids: number[]) {
  window.localStorage.setItem(STORAGE_KEYS.compare, JSON.stringify(ids));
  const api = mockFetch([
    {
      path: '/products/by-ids',
      body: (req) =>
        (req.query.get('ids') ?? '')
          .split(',')
          .map(Number)
          .map((id) => catalog.find((p) => p.id === id))
          .filter(Boolean),
    },
  ]);
  const ui = (
    <main id={MAIN_ID} tabIndex={-1}>
      <ComparePage />
    </main>
  );
  const utils = renderWithProviders(ui, {
    route: '/compare',
    path: '/compare',
    extraRoutes: <Route path="/catalog" element={<h1>Каталог</h1>} />,
  });
  return { api, ...utils };
}

const rowHeaders = (table: HTMLElement) =>
  within(table)
    .getAllByRole('rowheader')
    .map((th) => th.textContent);

describe('ComparePage', () => {
  it('shows an empty state with a link to the catalog', () => {
    const api = mockFetch([]);
    renderWithProviders(<ComparePage />, { route: '/compare', path: '/compare' });
    expect(screen.getByRole('heading', { level: 1, name: 'Сравнение товаров' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Сравнивать пока нечего' })).toBeInTheDocument();
    expect(screen.getByText(/^Сравните до 4 товаров по цене/)).toBeInTheDocument();
    expect(screen.getByText(/можно добавить до 4 товаров\.$/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'В каталог' })).toHaveAttribute('href', '/catalog');
    expect(api.calls).toHaveLength(0);
  });

  it('renders a semantic table: one column per product, base rows, then the union of specs', async () => {
    const { api } = setup([orbit.id, nova.id]);
    const table = await screen.findByRole('table', { name: /Сравнение товаров: Смартфон Orbit 5, Смартфон Nova 7/ });
    expect(api.callsTo('GET', '/products/by-ids')[0].query.get('ids')).toBe('41,42');

    const columns = within(table).getAllByRole('columnheader');
    expect(columns).toHaveLength(3);
    expect(within(columns[1]).getByRole('link', { name: 'Смартфон Orbit 5' })).toHaveAttribute('href', '/product/orbit-5');
    expect(within(columns[2]).getByRole('link', { name: 'Смартфон Nova 7' })).toHaveAttribute('href', '/product/nova-7');

    expect(rowHeaders(table)).toEqual(['Цена', 'Рейтинг', 'Наличие', 'Категория', 'Экран', 'Вес', 'Цвет', 'Батарея', 'Купить']);
    const weight = within(table).getByRole('rowheader', { name: 'Вес' }).closest('tr') as HTMLElement;
    const cells = within(weight).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('170 г');
    expect(cells[1]).toHaveTextContent('—');
    expect(within(table).getByRole('button', { name: `В корзину: ${orbit.name}` })).toBeEnabled();
  });

  it('"Только различия" hides rows where every product has the same value', async () => {
    const { user } = setup([orbit.id, nova.id]);
    const table = await screen.findByRole('table');
    await user.click(screen.getByRole('switch', { name: /Только различия/ }));
    // Same price, rating (none), stock, category and colour (case-insensitive name) are hidden;
    // a missing value counts as different.
    expect(rowHeaders(table)).toEqual(['Экран', 'Вес', 'Батарея', 'Купить']);
    expect(screen.getByText('Скрыто одинаковых строк: 5')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: /Только различия/ }));
    expect(rowHeaders(table)).toContain('Цена');
  });

  it('removes one product and clears the whole list', async () => {
    const { user } = setup([orbit.id, nova.id]);
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: 'Убрать из сравнения: Смартфон Orbit 5' }));
    expect(compareStore.get()).toEqual([nova.id]);
    expect(screen.queryByRole('link', { name: 'Смартфон Orbit 5' })).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: /Только различия/ })).toBeDisabled();
    // The pressed button is gone: the focus is on the remaining table, then on the page.
    expect(screen.getByRole('region', { name: 'Сравнение товаров: Смартфон Nova 7' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Очистить сравнение' }));
    expect(compareStore.get()).toEqual([]);
    expect(screen.getByRole('heading', { name: 'Сравнивать пока нечего' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('reports products that are no longer in the catalog', async () => {
    const { user } = setup([orbit.id, 999]);
    await screen.findByRole('table');
    expect(screen.getByText(/Один товар больше недоступен/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Убрать из сравнения' }));
    await waitFor(() => expect(compareStore.get()).toEqual([orbit.id]));
    expect(screen.getByRole('region', { name: 'Сравнение товаров: Смартфон Orbit 5' })).toHaveFocus();
  });

  it('does not call a product gone while the list picked in another tab is loading', async () => {
    window.localStorage.setItem(STORAGE_KEYS.compare, '[41]');
    mockFetch([
      { path: '/products/by-ids', body: [orbit], once: true },
      { path: '/products/by-ids', body: [nova], delay: 50 },
    ]);
    renderWithProviders(<ComparePage />, { route: '/compare', path: '/compare' });
    await screen.findByRole('table', { name: /Orbit 5/ });
    act(() => {
      window.localStorage.setItem(STORAGE_KEYS.compare, '[42]');
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.compare }));
    });
    expect(screen.getByRole('status')).toHaveTextContent('Загружаем товары для сравнения');
    expect(await screen.findByRole('table', { name: /Nova 7/ })).toBeInTheDocument();
  });

  it('offers to add more only while there is a free place in the list', async () => {
    const { user } = setup([orbit.id, nova.id, 998, 999]);
    await screen.findByRole('table');
    // Two products are shown, but the ones that are gone still take their places.
    expect(screen.queryByRole('link', { name: 'добавить ещё' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Убрать из сравнения' }));
    expect(screen.getByRole('link', { name: 'добавить ещё' })).toHaveAttribute('href', '/catalog');
  });
});

describe('Compare toggle', () => {
  it('adds and removes a product with aria-pressed on the card', async () => {
    const { user } = renderWithProviders(<ProductCard product={products[0]} />);
    const toggle = screen.getByRole('button', { name: `Сравнить: ${products[0].name}` });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(compareStore.get()).toEqual([products[0].id]);
    expect(screen.getByText(`«${products[0].name}» добавлен к сравнению`)).toBeInTheDocument();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(compareStore.get()).toEqual([]);
  });

  it('refuses a 5th product with a toast explaining the limit', async () => {
    compareStore.set([101, 102, 103, 104]);
    const { user } = renderWithProviders(<ProductCard product={products[0]} />);
    await user.click(screen.getByRole('button', { name: `Сравнить: ${products[0].name}` }));
    expect(compareStore.get()).toEqual([101, 102, 103, 104]);
    expect(screen.getByText('В сравнении уже 4 товара')).toBeInTheDocument();
    expect(screen.getByText(/Сравнивать можно не больше 4 товаров сразу/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Сравнить: ${products[0].name}` })).toHaveAttribute('aria-pressed', 'false');
  });
});
