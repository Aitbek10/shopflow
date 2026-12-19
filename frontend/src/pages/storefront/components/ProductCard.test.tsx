import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockFetch } from '../../../test/fetchMock';
import { makeProduct, products } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Highlight } from './Highlight';
import { ProductCard } from './ProductCard';

describe('ProductCard', () => {
  it('links to the product page and shows category, price and placeholder image', () => {
    renderWithProviders(<ProductCard product={products[2]} />);
    const card = screen.getByRole('article', { name: 'Ноутбук Aero 14' });
    expect(within(card).getByRole('link', { name: 'Ноутбук Aero 14' })).toHaveAttribute('href', '/product/aero-14');
    expect(within(card).getByText('Ноутбуки')).toBeInTheDocument();
    expect(within(card).getByText(/79\s990\s₽/)).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: 'Ноутбук Aero 14' })).toBeInTheDocument();
    expect(within(card).getByText('Осталось 5 шт.')).toBeInTheDocument();
  });

  it('shows no stock badge when there is plenty in stock', () => {
    renderWithProviders(<ProductCard product={products[0]} />);
    expect(screen.queryByText(/Осталось|Нет в наличии/)).not.toBeInTheDocument();
  });

  it('adds to the real guest cart and shows the quantity in the cart', async () => {
    mockFetch([]);
    const { user } = renderWithProviders(<ProductCard product={products[0]} />, { cart: 'real' });
    await user.click(screen.getByRole('button', { name: 'В корзину: Смартфон Nova X1' }));
    expect(await screen.findByText(/В корзине: 1 шт\./)).toBeInTheDocument();
    expect(await screen.findByText('Товар добавлен в корзину')).toBeInTheDocument();
    expect(window.localStorage.getItem('shopflow.guestCart')).toContain('"id":1');
  });

  it('cannot add an out-of-stock product', async () => {
    const soldOut = makeProduct({ id: 77, name: 'Колонка Echo Test', stock: 0 });
    const { cart } = renderWithProviders(<ProductCard product={soldOut} />);
    const button = screen.getByRole('button', { name: 'В корзину: Колонка Echo Test' });
    expect(button).toBeDisabled();
    expect(screen.getByText('Нет в наличии')).toBeInTheDocument();
    expect(cart.add).not.toHaveBeenCalled();
  });
});

describe('Highlight', () => {
  it('wraps every case-insensitive match in <mark> and escapes regex characters', () => {
    const { container } = renderWithProviders(
      <p>
        <Highlight text="Nova X (nova) Pro" query="NOVA" /> | <Highlight text="Цена (руб.)" query="(руб." />
      </p>,
    );
    expect([...container.querySelectorAll('mark')].map((m) => m.textContent)).toEqual(['Nova', 'nova', '(руб.']);
    expect(container.querySelector('p')).toHaveTextContent('Nova X (nova) Pro | Цена (руб.)');
  });
});
