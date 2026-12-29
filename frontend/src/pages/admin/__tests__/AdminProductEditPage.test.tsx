import { screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../../test/fetchMock';
import { categories, categoryShort, makeProduct } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminProductEditPage from '../AdminProductEditPage';

const listRoute = <Route path="/admin/products" element={<h1>Список товаров</h1>} />;

function renderNew() {
  return renderWithProviders(<AdminProductEditPage />, {
    route: '/admin/products/new',
    path: '/admin/products/new',
    auth: 'admin',
    extraRoutes: listRoute,
  });
}

function renderEdit(id: number) {
  return renderWithProviders(<AdminProductEditPage />, {
    route: `/admin/products/${id}`,
    path: '/admin/products/:id',
    auth: 'admin',
    extraRoutes: listRoute,
  });
}

const nameInput = () => screen.getByRole('textbox', { name: /^Название/ });
const slugInput = () => screen.getByRole('textbox', { name: /^Slug/ });
const priceInput = () => screen.getByRole('textbox', { name: /^Цена/ });
const stockInput = () => screen.getByRole('spinbutton', { name: /^Остаток/ });

describe('AdminProductEditPage — new product', () => {
  it('generates the slug from the name until the slug is edited by hand', async () => {
    mockFetch([{ path: '/categories', body: categories }]);
    const { user } = renderNew();

    await user.type(nameInput(), 'Смартфон Nova X1');
    expect(slugInput()).toHaveValue('smartfon-nova-x1');
    expect(screen.getByText('/product/smartfon-nova-x1')).toBeInTheDocument();

    await user.clear(slugInput());
    await user.type(slugInput(), 'My-Phone');
    expect(slugInput()).toHaveValue('my-phone'); // lower-cased while typing
    await user.type(nameInput(), ' Pro');
    expect(slugInput()).toHaveValue('my-phone');

    await user.click(screen.getByRole('button', { name: 'Сгенерировать slug из названия' }));
    expect(slugInput()).toHaveValue('smartfon-nova-x1-pro');
    await user.type(nameInput(), ' Max');
    expect(slugInput()).toHaveValue('smartfon-nova-x1-pro-max');
  });

  it('validates on the client and does not send invalid data', async () => {
    const api = mockFetch([{ path: '/categories', body: categories }]);
    const { user } = renderNew();

    await user.click(screen.getByRole('button', { name: 'Создать товар' }));
    expect(await screen.findByText('Введите название товара.')).toBeInTheDocument();
    expect(screen.getByText('Укажите slug — адрес страницы на витрине.')).toBeInTheDocument();
    expect(screen.getByText('Укажите цену.')).toBeInTheDocument();
    expect(nameInput()).toHaveAttribute('aria-invalid', 'true');
    expect(nameInput()).toHaveFocus();

    await user.type(nameInput(), 'Колонка Wave');
    expect(screen.queryByText('Введите название товара.')).not.toBeInTheDocument();
    await user.clear(slugInput());
    await user.type(slugInput(), 'bad slug!');
    await user.type(priceInput(), '12.345');
    await user.click(screen.getByRole('button', { name: 'Создать товар' }));

    expect(screen.getByText(/Только строчные латинские буквы, цифры/)).toBeInTheDocument();
    expect(screen.getByText('Не более 2 знаков после запятой.')).toBeInTheDocument();
    expect(slugInput()).toHaveFocus();
    expect(api.callsTo('POST', '/products')).toHaveLength(0);
  });

  it('creates a product with the expected payload, then returns to the list', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      {
        method: 'POST',
        path: '/products',
        status: 201,
        body: (req) => makeProduct({ ...(req.body as object), id: 77, category: categoryShort('audio') }),
      },
    ]);
    const { user } = renderNew();

    await user.type(nameInput(), 'Наушники Echo Mini');
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Категория' }), 'Аудио');
    await user.type(screen.getByRole('textbox', { name: /^Описание/ }), '  Вымышленные наушники.  ');
    await user.type(screen.getByRole('textbox', { name: /^Английское название/ }), 'Echo Mini Headphones');
    await user.type(screen.getByRole('textbox', { name: /^Английское описание/ }), ' Fictional headphones. ');
    await user.type(priceInput(), '4 990,5');
    await user.clear(stockInput());
    await user.type(stockInput(), '7');
    await user.click(screen.getByRole('switch', { name: /Показывать на витрине/ }));
    await user.click(screen.getByRole('button', { name: 'Создать товар' }));

    await waitFor(() => expect(api.callsTo('POST', '/products')).toHaveLength(1));
    expect(api.callsTo('POST', '/products')[0].body).toEqual({
      name: 'Наушники Echo Mini',
      name_en: 'Echo Mini Headphones',
      slug: 'naushniki-echo-mini',
      description: 'Вымышленные наушники.',
      description_en: 'Fictional headphones.',
      price: '4990.50',
      stock: 7,
      is_active: false,
      image_url: null,
      category_id: 3,
      specs: [],
    });
    expect(await screen.findByText('Товар «Наушники Echo Mini» создан')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/products');
  });

  it('maps a 409 duplicate slug and 422 field errors onto the fields', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      {
        method: 'POST',
        path: '/products',
        status: 409,
        once: true,
        body: { detail: 'Product with this slug already exists' },
      },
      {
        method: 'POST',
        path: '/products',
        status: 422,
        body: {
          detail: [
            { loc: ['body', 'image_url'], msg: 'String should have at most 500 characters', type: 'string_too_long', ctx: { max_length: 500 } },
          ],
        },
      },
    ]);
    const { user } = renderNew();

    await user.type(nameInput(), 'Смартфон Nova X1');
    await user.type(priceInput(), '24990');
    await user.click(screen.getByRole('button', { name: 'Создать товар' }));

    expect(await screen.findByText('Товар с таким slug уже существует.')).toBeInTheDocument();
    expect(slugInput()).toHaveAttribute('aria-invalid', 'true');
    expect(slugInput()).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Не удалось сохранить товар');

    await user.type(slugInput(), '-2');
    expect(screen.queryByText('Товар с таким slug уже существует.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Создать товар' }));
    expect(await screen.findByText('Максимум 500 симв.')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Ссылка на изображение/ })).toHaveFocus();
    expect(api.callsTo('POST', '/products')).toHaveLength(2);
    expect(api.callsTo('POST', '/products')[1].body).toMatchObject({ slug: 'smartfon-nova-x1-2' });
  });
});

describe('AdminProductEditPage — existing product', () => {
  const product = makeProduct({
    id: 5,
    name: 'Ноутбук Aero 14',
    slug: 'aero-14',
    price: '79990.00',
    stock: 5,
    description: 'Лёгкий вымышленный ноутбук.',
    category: categoryShort('laptops'),
  });

  it('loads the product and PATCHes only the changed fields', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
      { method: 'PATCH', path: '/products/5', body: (req) => ({ ...product, ...(req.body as object) }) },
    ]);
    const { user } = renderEdit(5);

    expect(await screen.findByRole('textbox', { name: /^Название/ })).toHaveValue('Ноутбук Aero 14');
    expect(slugInput()).toHaveValue('aero-14');
    expect(priceInput()).toHaveValue('79990');
    expect(screen.getByRole('combobox', { name: 'Категория' })).toHaveValue('2');

    // The slug does not follow the name for existing products.
    await user.type(nameInput(), ' (2026)');
    expect(slugInput()).toHaveValue('aero-14');
    await user.clear(priceInput());
    await user.type(priceInput(), '75990');
    await user.click(screen.getByRole('button', { name: 'Сохранить изменения' }));

    await waitFor(() => expect(api.callsTo('PATCH', '/products/5')).toHaveLength(1));
    expect(api.callsTo('PATCH', '/products/5')[0].body).toEqual({
      name: 'Ноутбук Aero 14 (2026)',
      price: '75990.00',
    });
    expect(await screen.findByText('Изменения в «Ноутбук Aero 14 (2026)» сохранены')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/products');
  });

  it('does not send a request when nothing changed', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
    ]);
    const { user } = renderEdit(5);
    await user.click(await screen.findByRole('button', { name: 'Сохранить изменения' }));
    expect(await screen.findByText('Изменений нет — сохранять нечего.')).toBeInTheDocument();
    expect(api.callsTo('PATCH', '/products/5')).toHaveLength(0);
  });

  it('deletes the product after confirmation', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/5', body: product },
      { method: 'DELETE', path: '/products/5', status: 204 },
    ]);
    const { user } = renderEdit(5);
    await user.click(await screen.findByRole('button', { name: 'Удалить' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Удалить товар?' });
    expect(api.callsTo('DELETE', '/products/5')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
    await waitFor(() => expect(api.callsTo('DELETE', '/products/5')).toHaveLength(1));
    expect(screen.getByTestId('location')).toHaveTextContent('/admin/products');
  });

  it('shows a not-found state for unknown products', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products/999', status: 404, body: { detail: 'Product not found' } },
    ]);
    renderEdit(999);
    expect(await screen.findByText('Такого товара нет')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'К списку товаров' })).toHaveAttribute('href', '/admin/products');
  });
});
