import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mockFetch } from '../../../test/fetchMock';
import { makeProduct } from '../../../test/fixtures';
import { renderWithProviders } from '../../../test/renderWithProviders';
import { Hero } from './Hero';

const vega = makeProduct({ id: 71, name: 'Ноутбук Vega Pro 16', slug: 'vega-pro-16', price: '119990.00' });
const lumi = makeProduct({ id: 72, name: 'Умная лампа Lumi E27', slug: 'lumi-e27', price: '990.00' });

function serve() {
  return mockFetch([
    { path: '/products/slug/vega-pro-16', body: vega },
    { path: '/products/slug/lumi-e27', body: lumi },
    { path: /\/products\/slug\//, status: 404, body: { detail: 'Product not found' } },
  ]);
}

const showcase = () => screen.getByRole('group', { name: 'Товары на витрине' });
const picture = (container: HTMLElement) => container.querySelector('[fetchpriority="high"]');

afterEach(() => vi.useRealTimers());

// jsdom has no WebGL: this is what visitors without 3D get.
describe('Hero without 3D', () => {
  it('shows a picture, the product with its price, and switches products', async () => {
    serve();
    const { user, container } = renderWithProviders(<Hero />, { route: '/' });
    expect(container.querySelector('canvas')).toBeNull();
    expect(picture(container)).toHaveAttribute('src', '/images/products/3d/vega-pro-16.webp');
    expect(await within(showcase()).findByRole('link', { name: /Ноутбук Vega Pro 16/ })).toHaveAttribute(
      'href',
      '/product/vega-pro-16',
    );

    const bulb = within(showcase()).getByRole('button', { name: 'Показать: Умная лампа' });
    await user.click(bulb);
    expect(bulb).toHaveAttribute('aria-pressed', 'true');
    expect(picture(container)).toHaveAttribute('src', '/images/products/3d/lumi-e27.webp');
    const link = await within(showcase()).findByRole('link', { name: /Умная лампа Lumi E27/ });
    expect(link).toHaveTextContent(/990\s₽/);
    // A choice of the visitor stays.
    expect(within(showcase()).getByRole('button', { name: 'Включить движение' })).toBeInTheDocument();
  });

  it('hides the caption of a product that is no longer in the shop', async () => {
    const api = serve();
    const { user } = renderWithProviders(<Hero />, { route: '/' });
    await user.click(within(showcase()).getByRole('button', { name: 'Показать: Смартфон' }));
    await waitFor(() => expect(api.callsTo('GET', '/products/slug/nova-x-128gb')).not.toHaveLength(0));
    await waitFor(() => expect(within(showcase()).queryByRole('link')).toBeNull());
  });

  it('changes products by itself until it is stopped', () => {
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1200, 700));
    serve();
    const { container } = renderWithProviders(<Hero />, { route: '/' });
    act(() => vi.advanceTimersByTime(6100));
    expect(picture(container)).toHaveAttribute('src', '/images/products/3d/bassline-700.webp');
    act(() => screen.getByRole('button', { name: 'Остановить движение' }).click());
    act(() => vi.advanceTimersByTime(20_000));
    expect(picture(container)).toHaveAttribute('src', '/images/products/3d/bassline-700.webp');
  });

  it('does not move by itself for visitors who prefer less movement', () => {
    vi.useFakeTimers();
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query.includes('reduced-motion'),
          media: query,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
    serve();
    const { container } = renderWithProviders(<Hero />, { route: '/' });
    act(() => vi.advanceTimersByTime(20_000));
    expect(picture(container)).toHaveAttribute('src', '/images/products/3d/vega-pro-16.webp');
    expect(screen.queryByRole('button', { name: /движение/ })).toBeNull();
  });
});
