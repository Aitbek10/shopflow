import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeProduct, products } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { ProductCard } from './ProductCard';

describe('ProductCard: images, rating and favorites', () => {
  it('shows the product image with its name as alt, lazily by default', () => {
    const product = makeProduct({ id: 90, name: 'Ноутбук Vega 14', image_url: '/images/products/vega-14.svg' });
    renderWithProviders(<ProductCard product={product} />);
    const img = screen.getByRole('img', { name: 'Ноутбук Vega 14' });
    expect(img.tagName).toBe('IMG');
    expect(img).toHaveAttribute('src', '/images/products/3d/vega-14.webp');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('width', '400');
  });

  it('falls back to the category placeholder when the image fails to load', () => {
    const product = makeProduct({ id: 91, name: 'Наушники X', image_url: '/images/products/missing.svg' });
    renderWithProviders(<ProductCard product={product} priority />);
    const img = screen.getByRole('img', { name: 'Наушники X' });
    expect(img).toHaveAttribute('loading', 'eager');
    fireEvent.error(img);
    const placeholder = screen.getByRole('img', { name: 'Наушники X' });
    expect(placeholder.tagName).toBe('SPAN');
  });

  it('shows stars and the number of reviews only when rated', () => {
    const rated = makeProduct({ id: 92, name: 'Смартфон Rated', rating_avg: '4.33', reviews_count: 3 });
    const { unmount } = renderWithProviders(<ProductCard product={rated} />);
    const card = screen.getByRole('article', { name: 'Смартфон Rated' });
    expect(within(card).getByRole('img', { name: 'Оценка 4,3 из 5' })).toBeInTheDocument();
    expect(within(card).getByText(/3 отзыва/)).toBeInTheDocument();
    unmount();
    renderWithProviders(<ProductCard product={products[0]} />);
    expect(screen.queryByRole('img', { name: /^Оценка/ })).not.toBeInTheDocument();
  });

  it('toggles the favorite heart', async () => {
    const { user, favorites } = renderWithProviders(<ProductCard product={products[0]} />, {
      favorites: { ids: [products[0].id] },
    });
    const heart = screen.getByRole('button', { name: 'В избранное: Смартфон Nova X1' });
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    await user.click(heart);
    expect(favorites?.toggle).toHaveBeenCalledWith(products[0].id);
  });
});
