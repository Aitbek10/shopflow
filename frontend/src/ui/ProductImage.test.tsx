import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ProductImage } from './ProductImage';

describe('ProductImage', () => {
  it('shows the 3D render of demo art, then the drawing, then the category icon', () => {
    render(<ProductImage src="/images/products/vega-14.svg" alt="Vega" categorySlug="laptops" />);
    const picture = () => screen.getByRole('img', { name: 'Vega' });
    expect(picture()).toHaveAttribute('src', '/images/products/3d/vega-14.webp');
    fireEvent.error(picture());
    expect(picture()).toHaveAttribute('src', '/images/products/vega-14.svg');
    fireEvent.error(picture());
    expect(picture().tagName).toBe('SPAN');
  });

  it('shows an uploaded photo as it is', () => {
    render(<ProductImage src="/api/v1/products/5/image?v=2" alt="Photo" categorySlug="laptops" />);
    expect(screen.getByRole('img', { name: 'Photo' })).toHaveAttribute('src', '/api/v1/products/5/image?v=2');
  });
});
