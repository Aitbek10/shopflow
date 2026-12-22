import { screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../../test/fetchMock';
import { categories, categoryShort, makeProduct } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminProductEditPage from '../AdminProductEditPage';

const listRoute = <Route path="/admin/products" element={<h1>Список товаров</h1>} />;

const specName = (n: number) => screen.getByRole('textbox', { name: `Название характеристики ${n}` });
const specValue = (n: number) => screen.getByRole('textbox', { name: `Значение характеристики ${n}` });
const specsGroup = () => screen.getByRole('group', { name: 'Характеристики товара' });

describe('Product specifications editor', () => {
  it('adds, validates (required, unique names) and sends specs when creating', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      {
        method: 'POST',
        path: '/products',
        status: 201,
        body: (req) => makeProduct({ ...(req.body as object), id: 77 }),
      },
    ]);
    const { user } = renderWithProviders(<AdminProductEditPage />, {
      route: '/admin/products/new',
      path: '/admin/products/new',
      auth: 'admin',
      extraRoutes: listRoute,
    });

    await user.type(screen.getByRole('textbox', { name: /^Название/ }), 'Колонка Wave');
    await user.type(screen.getByRole('textbox', { name: /^Цена/ }), '4990');

    const add = within(specsGroup()).getByRole('button', { name: 'Добавить характеристику' });
    await user.click(add);
    expect(specName(1)).toHaveFocus();
    await user.type(specName(1), 'Мощность');
    await user.type(specValue(1), '20 Вт');
    await user.click(add);
    await user.type(specName(2), ' мощность ');
    await user.click(add);
    await user.type(specValue(3), 'синий');
    await user.click(add); // a blank row is ignored

    await user.click(screen.getByRole('button', { name: 'Создать товар' }));
    expect(screen.getByText('Такая характеристика уже есть (строка 1).')).toBeInTheDocument();
    expect(screen.getAllByText('Укажите значение.')).toHaveLength(1);
    expect(screen.getByText('Укажите название характеристики.')).toBeInTheDocument();
    expect(specName(2)).toHaveAttribute('aria-invalid', 'true');
    expect(specName(2)).toHaveFocus();
    expect(api.callsTo('POST', '/products')).toHaveLength(0);

    await user.clear(specName(2));
    await user.type(specName(2), 'Время работы');
    await user.type(specValue(2), '12 ч');
    await user.type(specName(3), 'Цвет');
    await user.click(screen.getByRole('button', { name: 'Создать товар' }));

    await waitFor(() => expect(api.callsTo('POST', '/products')).toHaveLength(1));
    expect(api.callsTo('POST', '/products')[0].body).toMatchObject({
      specs: [
        { name: 'Мощность', value: '20 Вт' },
        { name: 'Время работы', value: '12 ч' },
        { name: 'Цвет', value: 'синий' },
      ],
    });
  });

  it('moves and removes rows and PATCHes the new list only when it changed', async () => {
    const product = makeProduct({
      id: 5,
      name: 'Ноутбук Aero 14',
      slug: 'aero-14',
      category: categoryShort('laptops'),
      specs: [
        { name: 'Экран', value: '14"' },
        { name: 'Вес', value: '1,2 кг' },
        { name: 'Цвет', value: 'серый' },
      ],
    });
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
      { method: 'PATCH', path: '/products/5', body: (req) => ({ ...product, ...(req.body as object) }) },
    ]);
    const { user } = renderWithProviders(<AdminProductEditPage />, {
      route: '/admin/products/5',
      path: '/admin/products/:id',
      auth: 'admin',
      extraRoutes: listRoute,
    });

    expect(await screen.findByRole('textbox', { name: 'Название характеристики 1' })).toHaveValue('Экран');
    expect(within(specsGroup()).getByText('3 из 30')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Переместить выше: Экран' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Переместить ниже: Цвет' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Переместить ниже: Экран' }));
    expect(specName(1)).toHaveValue('Вес');
    expect(specName(2)).toHaveValue('Экран');
    expect(screen.getByRole('button', { name: 'Переместить ниже: Экран' })).toHaveFocus();
    expect(screen.getByText('«Экран» перемещена на позицию 2 из 3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Удалить характеристику: Цвет' }));
    expect(screen.queryByRole('textbox', { name: 'Название характеристики 3' })).not.toBeInTheDocument();
    expect(specName(2)).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
    await waitFor(() => expect(api.callsTo('PATCH', '/products/5')).toHaveLength(1));
    expect(api.callsTo('PATCH', '/products/5')[0].body).toEqual({
      specs: [
        { name: 'Вес', value: '1,2 кг' },
        { name: 'Экран', value: '14"' },
      ],
    });
  });

  it('enforces the limits of 60 / 200 characters', async () => {
    mockFetch([{ path: '/categories', body: categories }]);
    const { user } = renderWithProviders(<AdminProductEditPage />, {
      route: '/admin/products/new',
      path: '/admin/products/new',
      auth: 'admin',
      extraRoutes: listRoute,
    });
    await user.click(within(specsGroup()).getByRole('button', { name: 'Добавить характеристику' }));
    await user.click(specName(1));
    await user.paste('n'.repeat(61));
    await user.click(specValue(1));
    await user.paste('v'.repeat(201));
    await user.click(screen.getByRole('button', { name: 'Создать товар' }));
    expect(screen.getByText('Не более 60 символов.')).toBeInTheDocument();
    expect(screen.getByText('Не более 200 символов.')).toBeInTheDocument();
  });
});
