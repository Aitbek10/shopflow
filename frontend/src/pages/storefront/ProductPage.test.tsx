import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { ProductRead } from '../../api/types';
import { mockFetch } from '../../test/fetchMock';
import { categories, categoryShort, makeCartLine, makeProduct, page, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import ProductPage from './ProductPage';

const phone = products[0]; // Смартфон Nova X1, stock 15
const soldOut = products[1]; // Смартфон Nova Lite, stock 0
const related = [
  phone,
  soldOut,
  makeProduct({ id: 21, name: 'Смартфон Orbit 5', slug: 'orbit-5', category: categoryShort('smartphones') }),
  makeProduct({ id: 22, name: 'Смартфон Orbit Mini', slug: 'orbit-mini', category: categoryShort('smartphones') }),
  makeProduct({ id: 23, name: 'Смартфон Orbit Max', slug: 'orbit-max', category: categoryShort('smartphones') }),
];

function setup(product: ProductRead | null, options: Parameters<typeof renderWithProviders>[1] = {}) {
  const api = mockFetch([
    { path: '/categories', body: categories },
    {
      path: /^\/products\/slug\//,
      status: product ? 200 : 404,
      body: product ?? { detail: 'Product not found' },
    },
    { path: '/products', body: page(related) },
    { path: /^\/products\/\d+\/similar$/, body: related.filter((p) => p.id !== product?.id) },
  ]);
  const slug = product?.slug ?? 'missing-product';
  const utils = renderWithProviders(<ProductPage />, { route: `/product/${slug}`, path: '/product/:slug', ...options });
  return { api, ...utils };
}

describe('ProductPage', () => {
  it('renders the product with breadcrumbs, stock, description and related products', async () => {
    const { api } = setup(phone);
    expect(await screen.findByRole('heading', { level: 1, name: 'Смартфон Nova X1' })).toBeInTheDocument();
    expect(document.title).toBe('Смартфон Nova X1 — ShopFlow');

    const crumbs = screen.getByRole('navigation', { name: 'Навигационная цепочка' });
    expect(within(crumbs).getByRole('link', { name: 'Главная' })).toHaveAttribute('href', '/');
    expect(within(crumbs).getByRole('link', { name: 'Каталог' })).toHaveAttribute('href', '/catalog');
    expect(within(crumbs).getByRole('link', { name: 'Смартфоны' })).toHaveAttribute('href', '/catalog?category=smartphones');
    expect(within(crumbs).getByText('Смартфон Nova X1')).toHaveAttribute('aria-current', 'page');

    expect(screen.getByText('В наличии')).toBeInTheDocument();
    expect(screen.getByText(/24\s990\s₽/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Описание' })).toBeInTheDocument();
    expect(screen.getByText('Вымышленный товар для тестов.')).toBeInTheDocument();
    expect(screen.getByText(/Демо-товар: купить его нельзя/)).toBeInTheDocument();

    const relatedSection = await screen.findByRole('region', { name: 'Похожие товары' });
    await within(relatedSection).findByText('Смартфон Orbit 5');
    const names = within(relatedSection)
      .getAllByRole('article')
      .map((a) => within(a).getByRole('heading').textContent);
    expect(names).toEqual(['Смартфон Nova Lite', 'Смартфон Orbit 5', 'Смартфон Orbit Mini', 'Смартфон Orbit Max']);
    const similarRequest = api.callsTo('GET', `/products/${phone.id}/similar`)[0];
    expect(similarRequest.query.get('limit')).toBe('4');
    expect(within(relatedSection).getByRole('link', { name: /Все в категории/ })).toHaveAttribute(
      'href',
      '/catalog?category=smartphones',
    );
  });

  it('lists the specifications, and leaves the section out when there are none', async () => {
    const { unmount } = setup({
      ...phone,
      specs: [
        { name: 'Экран', value: '6,5″ AMOLED' },
        { name: 'Вес', value: '180 г' },
      ],
    });
    const section = await screen.findByRole('region', { name: 'Характеристики' });
    expect(within(section).getAllByRole('term').map((el) => el.textContent)).toEqual(['Экран', 'Вес']);
    expect(within(section).getAllByRole('definition').map((el) => el.textContent)).toEqual(['6,5″ AMOLED', '180 г']);
    unmount();

    setup({ ...phone, specs: [] });
    await screen.findByRole('heading', { level: 1, name: 'Смартфон Nova X1' });
    expect(screen.queryByRole('region', { name: 'Характеристики' })).not.toBeInTheDocument();
  });

  it('adds the chosen quantity to the cart and offers a link to the cart', async () => {
    const add = vi.fn(async () => ({ quantity: 3, added: 3, limited: false }));
    const { user } = setup(phone, { cart: { add } });
    await screen.findByRole('heading', { level: 1, name: 'Смартфон Nova X1' });

    await user.click(screen.getByRole('button', { name: 'Увеличить количество' }));
    await user.click(screen.getByRole('button', { name: 'Увеличить количество' }));
    expect(screen.getByRole('spinbutton', { name: 'Количество' })).toHaveValue(3);
    await user.click(screen.getByRole('button', { name: 'В корзину' }));

    expect(add).toHaveBeenCalledWith(phone, 3);
    expect(await screen.findByText('Товар добавлен в корзину')).toBeInTheDocument();
    expect(screen.getByText('«Смартфон Nova X1» — 3 шт.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('spinbutton', { name: 'Количество' })).toHaveValue(1));

    await user.click(screen.getByRole('button', { name: 'Перейти в корзину' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/cart');
  });

  it('limits the quantity to stock minus what is already in the cart', async () => {
    const lowStock = makeProduct({ id: 31, name: 'Ноутбук Vega Test', slug: 'vega-test', stock: 3, category: categoryShort('laptops') });
    const { user, cart } = setup(lowStock, { cart: { items: [makeCartLine(lowStock, 2)] } });
    await screen.findByRole('heading', { level: 1, name: 'Ноутбук Vega Test' });
    expect(screen.getByText('Осталось 3 шт.')).toBeInTheDocument();
    expect(screen.getByText(/В корзине: 2 шт\./)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Увеличить количество' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'В корзину' }));
    expect(cart.add).toHaveBeenCalledWith(lowStock, 1);
  });

  it('shows the backend error message when adding fails', async () => {
    const add = vi.fn(async () => {
      throw new ApiError({ status: 400, detail: 'Not enough stock' });
    });
    const { user } = setup(phone, { cart: { add } });
    await screen.findByRole('heading', { level: 1, name: 'Смартфон Nova X1' });
    await user.click(screen.getByRole('button', { name: 'В корзину' }));
    expect(await screen.findByText('Недостаточно товара на складе.')).toBeInTheDocument();
  });

  it('disables buying when the product is out of stock', async () => {
    const { cart } = setup(soldOut);
    await screen.findByRole('heading', { level: 1, name: 'Смартфон Nova Lite' });
    expect(screen.getAllByText('Нет в наличии').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'В корзину' })).toBeDisabled();
    expect(screen.getByRole('spinbutton', { name: 'Количество' })).toBeDisabled();
    expect(cart.add).not.toHaveBeenCalled();
  });

  it('shows a friendly not-found state for 404', async () => {
    setup(null);
    expect(await screen.findByRole('heading', { level: 1, name: 'Товар не найден' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'В каталог' })).toHaveAttribute('href', '/catalog');
    expect(screen.getByRole('link', { name: 'На главную' })).toHaveAttribute('href', '/');
    expect(await screen.findByRole('link', { name: 'Аудио' })).toHaveAttribute('href', '/catalog?category=audio');
    expect(document.title).toBe('Товар не найден — ShopFlow');
  });

  it('shows an error state with retry for other errors', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: /^\/products\/slug\//, status: 500, body: { detail: 'Internal Server Error' } },
    ]);
    renderWithProviders(<ProductPage />, { route: '/product/nova-x1', path: '/product/:slug' });
    expect(await screen.findByRole('heading', { name: 'Не удалось загрузить товар' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повторить' })).toBeInTheDocument();
  });
});
