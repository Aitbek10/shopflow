import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../test/fetchMock';
import { categories, makeProductReviews, makeReview, page, products } from '../../test/fixtures';
import { renderWithProviders } from '../../test/renderWithProviders';
import ProductPage from './ProductPage';

const phone = { ...products[0], rating_avg: '4.50', reviews_count: 2 };

function setup(reviews: ReturnType<typeof makeProductReviews>, options: Parameters<typeof renderWithProviders>[1] = {}) {
  const api = mockFetch([
    { path: '/categories', body: categories },
    { path: /^\/products\/slug\//, body: phone },
    { path: '/products', body: page([]) },
    { path: '/products/1/reviews', body: reviews },
  ]);
  const utils = renderWithProviders(<ProductPage />, {
    route: `/product/${phone.slug}`,
    path: '/product/:slug',
    ...options,
  });
  return { api, ...utils };
}

const others = [
  makeReview({ id: 1, rating: 5, author_name: 'Анна', verified_purchase: true, text: 'Отличный вымышленный смартфон.' }),
  makeReview({ id: 2, rating: 4, author_name: 'Покупатель', text: null }),
];

describe('Product reviews', () => {
  it('shows the rating summary, the distribution and the list', async () => {
    setup(makeProductReviews(others));
    const section = await screen.findByRole('region', { name: /Отзывы/ });
    expect(await within(section).findByText('Отличный вымышленный смартфон.')).toBeInTheDocument();
    expect(within(section).getByText('4,5')).toBeInTheDocument();
    expect(within(section).getByText('5 из 5: 1 отзыв')).toBeInTheDocument();
    expect(within(section).getByText('3 из 5: 0 отзывов')).toBeInTheDocument();
    expect(within(section).getByText('Покупал(а) этот товар')).toBeInTheDocument();
    expect(within(section).getAllByRole('listitem').length).toBeGreaterThanOrEqual(2);
    // The header links to the section.
    expect(screen.getByRole('link', { name: /4,5.*2 отзыва/ })).toHaveAttribute('href', '#reviews');
  });

  it('asks guests to log in and come back', async () => {
    setup(makeProductReviews(others));
    const link = await screen.findByRole('link', { name: 'Войдите' });
    expect(link).toHaveAttribute('href', '/login?next=%2Fproduct%2Fnova-x1');
    expect(screen.queryByRole('form', { name: 'Написать отзыв' })).not.toBeInTheDocument();
  });

  it('lets a customer publish a review (rating required)', async () => {
    const created = makeReview({ id: 9, rating: 4, author_name: 'Тестовый Покупатель', is_own: true, text: 'Норм' });
    const { api, user } = setup(makeProductReviews(others), { auth: 'customer' });
    api.use({ method: 'POST', path: '/products/1/reviews', status: 201, body: created });

    const form = await screen.findByRole('form', { name: 'Написать отзыв' });
    await user.click(within(form).getByRole('button', { name: 'Опубликовать отзыв' }));
    expect(within(form).getByText('Поставьте оценку от 1 до 5 звёзд.')).toBeInTheDocument();
    expect(api.callsTo('POST', '/products/1/reviews')).toHaveLength(0);

    await user.click(within(form).getByRole('radio', { name: '4 звезды — хорошо' }));
    await user.type(within(form).getByLabelText(/Комментарий/), '  Норм  ');
    api.use({ path: '/products/1/reviews', body: makeProductReviews([created, ...others]) });
    await user.click(within(form).getByRole('button', { name: 'Опубликовать отзыв' }));

    await waitFor(() => expect(api.callsTo('POST', '/products/1/reviews')).toHaveLength(1));
    expect(api.callsTo('POST', '/products/1/reviews')[0].body).toEqual({ rating: 4, text: 'Норм' });
    expect(await screen.findByText('Спасибо! Отзыв опубликован')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Ваш отзыв' })).toBeInTheDocument();
  });

  it('lets the author edit and delete their review', async () => {
    const mine = makeReview({ id: 7, rating: 3, author_name: 'Тестовый Покупатель', is_own: true, text: 'Так себе' });
    const { api, user } = setup(makeProductReviews([mine, ...others]), { auth: 'customer' });
    api.use(
      { method: 'PATCH', path: '/reviews/7', body: { ...mine, rating: 5 } },
      { method: 'DELETE', path: '/reviews/7', status: 204 },
    );

    expect(await screen.findByRole('heading', { name: 'Ваш отзыв' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Изменить' }));
    const form = screen.getByRole('form', { name: 'Изменить отзыв' });
    expect(within(form).getByRole('radio', { name: '3 звезды — нормально' })).toBeChecked();
    await user.click(within(form).getByRole('radio', { name: '5 звёзд — отлично' }));
    await user.click(within(form).getByRole('button', { name: 'Сохранить отзыв' }));
    await waitFor(() => expect(api.callsTo('PATCH', '/reviews/7')).toHaveLength(1));
    expect(api.callsTo('PATCH', '/reviews/7')[0].body).toEqual({ rating: 5, text: 'Так себе' });

    await user.click(await screen.findByRole('button', { name: 'Удалить' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Удалить отзыв?' });
    await user.click(within(dialog).getByRole('button', { name: 'Удалить' }));
    await waitFor(() => expect(api.callsTo('DELETE', '/reviews/7')).toHaveLength(1));
    expect(await screen.findByText('Отзыв удалён')).toBeInTheDocument();
  });
});
