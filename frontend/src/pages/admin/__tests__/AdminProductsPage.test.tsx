import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ProductRead } from '../../../api/types';
import { mockFetch, type MockRequest } from '../../../test/fetchMock';
import { categories, categoryShort, makeProduct, page, products } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminProductsPage from '../AdminProductsPage';

const hidden = makeProduct({ id: 50, name: 'Колонка Echo Hidden', slug: 'echo-hidden', is_active: false, category: categoryShort('audio') });

function productsBody(all: ProductRead[]) {
  return (req: MockRequest) => {
    let list = all;
    if (req.query.get('include_inactive') !== 'true') list = list.filter((p) => p.is_active);
    const q = req.query.get('q');
    if (q) list = list.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
    const categoryId = req.query.get('category_id');
    if (categoryId) list = list.filter((p) => String(p.category_id) === categoryId);
    const limit = Number(req.query.get('limit') ?? 20);
    const offset = Number(req.query.get('offset') ?? 0);
    return page(list.slice(offset, offset + limit), { total: list.length, limit, offset });
  };
}

function setup(route = '/admin/products', all: ProductRead[] = [...products, hidden], extra: Parameters<typeof mockFetch>[0] = []) {
  const api = mockFetch([
    ...extra,
    { path: '/categories', body: categories },
    { path: '/products', body: productsBody(all) },
  ]);
  const utils = renderWithProviders(<AdminProductsPage />, { route, path: '/admin/products', auth: 'admin' });
  return { api, ...utils };
}

const location = () => screen.getByTestId('location').textContent;

describe('AdminProductsPage', () => {
  it('lists all products including hidden ones, 20 per page', async () => {
    const { api } = setup();
    expect(await screen.findByText('Найдено: 6 товаров')).toBeInTheDocument();
    const hiddenRow = screen.getByRole('row', { name: /Колонка Echo Hidden/ });
    expect(within(hiddenRow).getByText('Скрыт')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /Смартфон Nova X1/ })).getByText('Активен')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Изменить «Ноутбук Aero 14»' })).toHaveAttribute('href', '/admin/products/5');
    expect(screen.getAllByRole('link', { name: 'Добавить товар' })[0]).toHaveAttribute('href', '/admin/products/new');

    const request = api.callsTo('GET', '/products')[0];
    expect(request.query.get('include_inactive')).toBe('true');
    expect(request.query.get('limit')).toBe('20');
  });

  it('searches (debounced) and filters by category through the URL', async () => {
    const { user, api } = setup();
    await screen.findByText('Найдено: 6 товаров');

    await user.type(screen.getByRole('searchbox', { name: 'Поиск' }), 'nova');
    await waitFor(() => expect(location()).toBe('/admin/products?q=nova'));
    expect(await screen.findByText('Найдено: 2 товара')).toBeInTheDocument();
    expect(api.callsTo('GET', '/products').at(-1)?.query.get('q')).toBe('nova');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Категория' }), 'Ноутбуки');
    expect(location()).toBe('/admin/products?q=nova&category=2');
    expect(await screen.findByRole('heading', { name: 'Ничего не найдено' })).toBeInTheDocument();
    expect(api.callsTo('GET', '/products').at(-1)?.query.get('category_id')).toBe('2');

    await user.click(screen.getAllByRole('button', { name: 'Сбросить фильтры' })[0]);
    expect(location()).toBe('/admin/products');
    expect(screen.getByRole('searchbox', { name: 'Поиск' })).toHaveValue('');
    expect(await screen.findByText('Найдено: 6 товаров')).toBeInTheDocument();
  });

  it('deletes a product only after confirmation', async () => {
    const { user, api } = setup('/admin/products', [...products, hidden], [
      { method: 'DELETE', path: '/products/5', status: 204 },
    ]);
    await user.click(await screen.findByRole('button', { name: 'Удалить «Ноутбук Aero 14»' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Удалить товар?' });
    expect(dialog).toHaveTextContent('«Ноутбук Aero 14» будет удалён без возможности восстановления');

    await user.click(within(dialog).getByRole('button', { name: 'Отмена' }));
    expect(api.callsTo('DELETE', '/products/5')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Удалить «Ноутбук Aero 14»' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Удалить' }));
    await waitFor(() => expect(api.callsTo('DELETE', '/products/5')).toHaveLength(1));
    expect(await screen.findByText('Товар «Ноутбук Aero 14» удалён')).toBeInTheDocument();
  });
});
