import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch, type MockRequest } from '../../../test/fetchMock';
import { page, products } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import AdminReviewsPage from '../AdminReviewsPage';
import { makeAdminReview } from './adminFixtures';

const reviews = [
  makeAdminReview({ id: 1, rating: 5, verified_purchase: true }),
  makeAdminReview({
    id: 2,
    rating: 1,
    product_id: 8,
    product_name: 'Наушники Pulse ANC',
    product_slug: 'pulse-anc',
    author_email: 'critic@example.com',
    author_name: 'Покупатель',
    text: null,
    updated_at: '2026-12-11T10:00:00Z',
  }),
  makeAdminReview({ id: 3, rating: 3, text: 'Длинный отзыв. '.repeat(30).trim() }),
];

function reviewsBody(req: MockRequest) {
  const rating = req.query.get('rating');
  const productId = req.query.get('product_id');
  const items = reviews.filter(
    (r) => (!rating || r.rating === Number(rating)) && (!productId || r.product_id === Number(productId)),
  );
  return page(items);
}

function render(route = '/admin/reviews') {
  return renderWithProviders(<AdminReviewsPage />, { route, path: '/admin/reviews', auth: 'admin' });
}

describe('AdminReviewsPage', () => {
  it('lists reviews with product links, rating, author email and the purchase badge', async () => {
    mockFetch([
      { path: '/reviews', body: reviewsBody },
      { path: '/products', body: page(products) },
    ]);
    const { user } = render();
    expect(screen.getByRole('heading', { level: 1, name: 'Отзывы' })).toBeInTheDocument();
    expect(await screen.findByText('Найдено: 3 отзыва')).toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Отзывы' });
    const first = within(table).getAllByRole('row')[1];
    expect(within(first).getByRole('link', { name: 'Ноутбук Aero 14' })).toHaveAttribute('href', '/admin/products/5');
    expect(within(first).getByRole('link', { name: '«Ноутбук Aero 14» на витрине' })).toHaveAttribute(
      'href',
      '/product/aero-14',
    );
    expect(within(first).getByRole('img', { name: 'Оценка 5 из 5' })).toBeInTheDocument();
    expect(within(first).getByText('buyer@example.com')).toBeInTheDocument();
    expect(within(first).getByText('Покупал(а) товар')).toBeInTheDocument();

    const second = within(table).getAllByRole('row')[2];
    expect(within(second).getByText('Без текста')).toBeInTheDocument();
    expect(within(second).getByText('изменён')).toBeInTheDocument();
    expect(within(second).queryByText('Покупал(а) товар')).not.toBeInTheDocument();

    const toggle = within(table).getByRole('button', { name: 'Показать полностью' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(within(table).getByRole('button', { name: 'Свернуть' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('filters by rating and product through the URL', async () => {
    const api = mockFetch([
      { path: '/reviews', body: reviewsBody },
      { path: '/products', body: page(products) },
    ]);
    const { user } = render('/admin/reviews?rating=1');
    expect(await screen.findByText('Найдено: 1 отзыв')).toBeInTheDocument();
    expect(api.callsTo('GET', '/reviews')[0].query.get('rating')).toBe('1');
    expect(screen.getByRole('combobox', { name: 'Оценка' })).toHaveValue('1');

    await user.click(screen.getByRole('button', { name: 'Сбросить фильтры' }));
    expect(await screen.findByText('Найдено: 3 отзыва')).toBeInTheDocument();

    const productSelect = screen.getByRole('combobox', { name: 'Товар' });
    await waitFor(() => expect(within(productSelect).getByRole('option', { name: 'Наушники Pulse ANC' })).toBeInTheDocument());
    await user.selectOptions(productSelect, 'Наушники Pulse ANC');
    expect(await screen.findByText('Найдено: 1 отзыв')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('product=8');
    expect(api.callsTo('GET', '/reviews').at(-1)?.query.get('product_id')).toBe('8');
    expect(api.callsTo('GET', '/products')[0].query.get('include_inactive')).toBe('true');
  });

  it('shows an empty state for filters without results', async () => {
    mockFetch([
      { path: '/reviews', body: reviewsBody },
      { path: '/products', body: page(products) },
    ]);
    render('/admin/reviews?rating=2');
    expect(await screen.findByRole('heading', { name: 'Ничего не найдено' })).toBeInTheDocument();
  });

  it('deletes a review after a confirmation', async () => {
    const api = mockFetch([
      { path: '/reviews', body: reviewsBody },
      { path: '/products', body: page(products) },
      { method: 'DELETE', path: '/reviews/2', status: 204 },
    ]);
    const { user } = render();
    await user.click(
      await screen.findByRole('button', { name: 'Удалить отзыв critic@example.com о «Наушники Pulse ANC»' }),
    );
    const dialog = await screen.findByRole('alertdialog', { name: 'Удалить отзыв?' });
    expect(dialog).toHaveTextContent('рейтинг товара пересчитан');
    expect(api.callsTo('DELETE', '/reviews/2')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));

    await waitFor(() => expect(api.callsTo('DELETE', '/reviews/2')).toHaveLength(1));
    expect(await screen.findByText('Отзыв о «Наушники Pulse ANC» удалён')).toBeInTheDocument();
  });

  it('paginates through ?page', async () => {
    const api = mockFetch([
      { path: '/reviews', body: (req) => page(reviews, { total: 45, offset: Number(req.query.get('offset')) }) },
      { path: '/products', body: page(products) },
    ]);
    const { user } = render();
    await screen.findByText('Найдено: 45 отзывов');
    const nav = screen.getByRole('navigation', { name: 'Страницы списка отзывов' });
    await user.click(within(nav).getByRole('button', { name: /3/ }));
    await waitFor(() => expect(api.callsTo('GET', '/reviews').at(-1)?.query.get('offset')).toBe('40'));
    expect(screen.getByTestId('location')).toHaveTextContent('page=3');
  });
});
