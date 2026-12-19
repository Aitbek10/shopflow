import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../test/fetchMock';
import { categories, page, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import HomePage from './HomePage';
import NotFoundPage from './NotFoundPage';

describe('HomePage', () => {
  it('renders hero, category tiles, new products and the honest "О проекте" strip', async () => {
    const api = mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    const { user, cart } = renderWithProviders(<HomePage />, { route: '/' });

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Электроника, которую приятно выбирать');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Перейти в каталог' })).toHaveAttribute('href', '/catalog');
    expect(document.title).toBe('ShopFlow — демо интернет-магазина (портфолио)');

    const categoriesSection = screen.getByRole('region', { name: 'Категории' });
    const tile = await within(categoriesSection).findByRole('link', { name: /Ноутбуки/ });
    expect(tile).toHaveAttribute('href', '/catalog?category=laptops');
    expect(within(categoriesSection).getAllByRole('listitem')).toHaveLength(4);

    const newSection = screen.getByRole('region', { name: 'Новинки' });
    expect(await within(newSection).findByText('Смартфон Nova X1')).toBeInTheDocument();
    const request = api.callsTo('GET', '/products')[0];
    expect(request.query.get('sort')).toBe('newest');
    expect(request.query.get('limit')).toBe('8');

    await user.click(within(newSection).getByRole('button', { name: 'В корзину: Наушники Pulse ANC' }));
    expect(cart.add).toHaveBeenCalledWith(products[3], 1);

    const about = screen.getByRole('region', { name: 'О проекте' });
    expect(about).toHaveTextContent('учебный pet-проект');
    expect(about).toHaveTextContent('оплата не принимается');
    for (const feature of ['Каталог с фильтрами', 'Корзина', 'Оформление заказа', 'Админ-панель']) {
      expect(within(about).getByRole('heading', { name: feature })).toBeInTheDocument();
    }
    for (const tech of ['React', 'FastAPI', 'PostgreSQL', 'Docker']) {
      expect(within(about).getByText(tech)).toBeInTheDocument();
    }
  });

  it('makes no real-shop marketing claims', async () => {
    mockFetch([
      { path: '/categories', body: categories },
      { path: '/products', body: page(products) },
    ]);
    const { container } = renderWithProviders(<HomePage />, { route: '/' });
    await screen.findByText('Смартфон Nova X1');
    const text = container.textContent?.toLowerCase() ?? '';
    for (const claim of ['быстрая доставка', 'гарантия', '24/7', 'отзыв', 'рейтинг', 'оплата картой']) {
      expect(text).not.toContain(claim);
    }
  });

  it('shows error states with retry when loading fails', async () => {
    mockFetch([
      { path: '/categories', status: 500, body: { detail: 'Internal Server Error' } },
      { path: '/products', status: 500, body: { detail: 'Internal Server Error' } },
    ]);
    renderWithProviders(<HomePage />, { route: '/' });
    expect(await screen.findByRole('heading', { name: 'Не удалось загрузить категории' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Не удалось загрузить новинки' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Повторить' })).toHaveLength(2);
  });
});

describe('NotFoundPage', () => {
  it('renders a friendly 404 with links home and to the catalog', async () => {
    mockFetch([{ path: '/categories', body: categories }]);
    renderWithProviders(<NotFoundPage />, { route: '/no-such-page' });
    expect(screen.getByRole('heading', { level: 1, name: 'Страница не найдена' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'На главную' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'В каталог' })).toHaveAttribute('href', '/catalog');
    expect(await screen.findByRole('link', { name: 'Умный дом' })).toHaveAttribute('href', '/catalog?category=smart-home');
    expect(document.title).toBe('Страница не найдена — ShopFlow');
  });
});
