import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ProductRead } from '../../api/types';
import { mockFetch, type MockRequest } from '../../test/fetchMock';
import { categories, makeProduct, page, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import CatalogPage from './CatalogPage';

/** Mock backend: filters by category/in_stock/q like the API and paginates. */
function productsBody(items: ProductRead[]) {
  return (req: MockRequest) => {
    let list = items;
    const slug = req.query.get('category_slug');
    if (slug) list = list.filter((p) => p.category?.slug === slug);
    if (req.query.get('in_stock') === 'true') list = list.filter((p) => p.stock > 0);
    const q = req.query.get('q');
    if (q) list = list.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()));
    const limit = Number(req.query.get('limit') ?? 20);
    const offset = Number(req.query.get('offset') ?? 0);
    return page(list.slice(offset, offset + limit), { total: list.length, limit, offset });
  };
}

function setup(route: string, items: ProductRead[] = products, options: Parameters<typeof renderWithProviders>[1] = {}) {
  const api = mockFetch([
    { path: '/categories', body: categories },
    { path: '/products', body: productsBody(items) },
  ]);
  const utils = renderWithProviders(<CatalogPage />, { route, ...options });
  return { api, ...utils };
}

const location = () => screen.getByTestId('location').textContent;

describe('CatalogPage', () => {
  it('reads filters from the URL, reflects them in the controls and sends them to the API', async () => {
    const { api } = setup('/catalog?category=audio&min_price=1000&max_price=20000&in_stock=1&sort=price_asc&page=1');

    expect(await screen.findByRole('heading', { level: 1, name: 'Аудио' })).toBeInTheDocument();
    expect(await screen.findByText('Наушники Pulse ANC')).toBeInTheDocument();
    expect(screen.getByText('Найден 1 товар')).toHaveAttribute('role', 'status');

    const request = api.callsTo('GET', '/products')[0];
    expect(request.query.get('category_slug')).toBe('audio');
    expect(request.query.get('min_price')).toBe('1000');
    expect(request.query.get('max_price')).toBe('20000');
    expect(request.query.get('in_stock')).toBe('true');
    expect(request.query.get('sort')).toBe('price_asc');
    expect(request.query.get('limit')).toBe('12');
    expect(request.query.get('offset')).toBe('0');

    const sidebar = screen.getByRole('complementary', { name: 'Фильтры каталога' });
    expect(within(sidebar).getByRole('radio', { name: 'Аудио' })).toBeChecked();
    expect(within(sidebar).getByRole('switch', { name: 'Только в наличии' })).toBeChecked();
    expect(within(sidebar).getByLabelText('от')).toHaveValue('1000');
    expect(within(sidebar).getByLabelText('до')).toHaveValue('20000');
    expect(screen.getByRole('combobox', { name: 'Сортировка' })).toHaveValue('price_asc');

    // Active filter chips
    const chips = screen.getByRole('list', { name: 'Выбранные фильтры' });
    expect(within(chips).getByRole('button', { name: 'Убрать фильтр: Категория: Аудио' })).toBeInTheDocument();
    expect(within(chips).getByRole('button', { name: /Убрать фильтр: Цена: 1\s000\s₽ – 20\s000\s₽/ })).toBeInTheDocument();
  });

  it('writes filter changes to the URL and resets the page', async () => {
    const { user, api } = setup('/catalog?page=2');
    const sidebar = await screen.findByRole('complementary', { name: 'Фильтры каталога' });

    await user.click(await within(sidebar).findByRole('radio', { name: 'Ноутбуки' }));
    expect(location()).toBe('/catalog?category=laptops');
    await waitFor(() => expect(api.callsTo('GET', '/products').at(-1)?.query.get('category_slug')).toBe('laptops'));

    await user.click(within(sidebar).getByRole('switch', { name: 'Только в наличии' }));
    expect(location()).toBe('/catalog?category=laptops&in_stock=1');

    await user.selectOptions(screen.getByRole('combobox', { name: 'Сортировка' }), 'price_desc');
    expect(location()).toBe('/catalog?category=laptops&in_stock=1&sort=price_desc');

    await user.type(within(sidebar).getByLabelText('от'), '1 000');
    await user.type(within(sidebar).getByLabelText('до'), '90000,5');
    await user.click(within(sidebar).getByRole('button', { name: 'Применить' }));
    expect(location()).toBe('/catalog?category=laptops&min_price=1000&max_price=90000.5&in_stock=1&sort=price_desc');

    await user.click(within(sidebar).getByRole('radio', { name: 'Все товары' }));
    expect(location()).toBe('/catalog?min_price=1000&max_price=90000.5&in_stock=1&sort=price_desc');

    await user.click(screen.getByRole('button', { name: 'Сбросить всё' }));
    expect(location()).toBe('/catalog');
  });

  it('shows an inline hint for min > max instead of calling the API', async () => {
    const { user, api } = setup('/catalog');
    const sidebar = await screen.findByRole('complementary', { name: 'Фильтры каталога' });
    await screen.findByText('Смартфон Nova X1');
    const callsBefore = api.callsTo('GET', '/products').length;

    await user.type(within(sidebar).getByLabelText('от'), '5000');
    await user.type(within(sidebar).getByLabelText('до'), '100');
    expect(within(sidebar).getByText('Минимальная цена не может быть больше максимальной.')).toBeInTheDocument();
    expect(within(sidebar).getByLabelText('до')).toHaveAttribute('aria-invalid', 'true');

    await user.click(within(sidebar).getByRole('button', { name: 'Применить' }));
    expect(location()).toBe('/catalog');
    expect(api.callsTo('GET', '/products')).toHaveLength(callsBefore);
  });

  it('does not request products when the URL has min > max', async () => {
    const { user, api } = setup('/catalog?min_price=5000&max_price=100');
    expect(await screen.findByRole('heading', { name: 'Проверьте диапазон цен' })).toBeInTheDocument();
    expect(screen.getAllByText('Минимальная цена не может быть больше максимальной.').length).toBeGreaterThan(0);
    expect(api.callsTo('GET', '/products')).toHaveLength(0);

    await user.click(screen.getAllByRole('button', { name: 'Сбросить цену' })[0]);
    expect(location()).toBe('/catalog');
    await waitFor(() => expect(api.callsTo('GET', '/products')).toHaveLength(1));
  });

  it('uses correct Russian plurals for the result count', async () => {
    const many = Array.from({ length: 3 }, (_, i) => makeProduct({ id: 500 + i, name: `Демо-товар ${i}` }));
    setup('/catalog', many);
    expect(await screen.findByText('Найдено 3 товара')).toBeInTheDocument();
  });

  it('paginates with 12 products per page', async () => {
    const many = Array.from({ length: 30 }, (_, i) => makeProduct({ id: 600 + i, name: `Демо-товар ${i + 1}` }));
    const { user, api } = setup('/catalog', many);
    expect(await screen.findByText('Найдено 30 товаров')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(12);

    await user.click(screen.getByRole('button', { name: 'Страница 3' }));
    expect(location()).toBe('/catalog?page=3');
    expect(await screen.findByText('Демо-товар 25')).toBeInTheDocument();
    expect(api.callsTo('GET', '/products').at(-1)?.query.get('offset')).toBe('24');
    expect(screen.getAllByRole('article')).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'Страница 3' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows the search query in the title and highlights it in names', async () => {
    setup('/catalog?q=nova');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Результаты по запросу «nova»' }),
    ).toBeInTheDocument();
    await screen.findByText('Найдено 2 товара');
    const marks = document.querySelectorAll('mark');
    expect([...marks].map((m) => m.textContent)).toEqual(['Nova', 'Nova']);
    expect(document.title).toBe('Поиск: «nova» — ShopFlow');
  });

  it('shows an empty state with "Сбросить фильтры"', async () => {
    const { user } = setup('/catalog?q=nothing-like-this&in_stock=1');
    expect(await screen.findByRole('heading', { name: 'Ничего не найдено' })).toBeInTheDocument();
    const results = screen.getByRole('region', { name: 'Товары' });
    await user.click(within(results).getByRole('button', { name: 'Сбросить фильтры' }));
    expect(location()).toBe('/catalog');
    expect(await screen.findByText('Смартфон Nova X1')).toBeInTheDocument();
  });

  it('shows an error state with retry', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', status: 503, body: { detail: 'Database unavailable' }, once: true },
      { path: '/products', body: page(products) },
    ]);
    const { user } = renderWithProviders(<CatalogPage />, { route: '/catalog' });
    expect(await screen.findByText('Сервис временно недоступен. Попробуйте позже.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText('Смартфон Nova X1')).toBeInTheDocument();
    expect(api.callsTo('GET', '/products')).toHaveLength(2);
  });

  it('adds a product to the cart from its card and disables out-of-stock cards', async () => {
    const { user, cart } = setup('/catalog');
    await screen.findByText('Смартфон Nova X1');

    expect(screen.getByRole('button', { name: 'В корзину: Смартфон Nova Lite' })).toBeDisabled();
    const lite = screen.getByRole('article', { name: 'Смартфон Nova Lite' });
    expect(within(lite).getByText('Нет в наличии')).toBeInTheDocument();
    const aero = screen.getByRole('article', { name: 'Ноутбук Aero 14' });
    expect(within(aero).getByText('Осталось 5 шт.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'В корзину: Смартфон Nova X1' }));
    expect(cart.add).toHaveBeenCalledWith(products[0], 1);
    expect(await screen.findByText('Товар добавлен в корзину')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Перейти в корзину' }));
    expect(location()).toBe('/cart');
  });

  it('opens the mobile filter dialog and closes it with Escape', async () => {
    const { user } = setup('/catalog?category=audio');
    await screen.findByText('Наушники Pulse ANC');
    await user.click(screen.getByRole('button', { name: 'Фильтры (выбрано: 1)' }));
    const dialog = screen.getByRole('dialog', { name: 'Фильтры' });
    await user.click(await within(dialog).findByRole('radio', { name: 'Смартфоны' }));
    expect(location()).toBe('/catalog?category=smartphones');
    expect(await within(dialog).findByRole('button', { name: 'Показать 2 товара' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
