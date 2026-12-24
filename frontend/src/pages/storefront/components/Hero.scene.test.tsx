import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setTheme } from '../../../lib/theme';
import { mockFetch } from '../../../test/fetchMock';
import { renderWithProviders } from '../../../test/renderWithProviders';
import type { ShowcaseSceneOptions } from '../../../three/ShowcaseScene';
import { Hero } from './Hero';

/** The hero with a stand-in for the 3D scene (jsdom has no WebGL). */
const fake = vi.hoisted(() => ({
  created: [] as unknown[],
  refuse: false,
  select: vi.fn(),
  setBackdrop: vi.fn(),
  setCalm: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('../../../three/support', () => ({ canUse3D: () => true }));
// jsdom stops drawing frames after a test with fake timers.
vi.mock('../../../lib/whenIdle', () => ({ whenIdle: () => Promise.resolve() }));
vi.mock('../../../three/ShowcaseScene', () => ({
  ShowcaseScene: class {
    select = fake.select;
    setBackdrop = fake.setBackdrop;
    setCalm = fake.setCalm;
    setScroll = vi.fn();
    lookAt = vi.fn();
    dispose = fake.dispose;
    constructor(options: unknown) {
      if (fake.refuse) throw new Error('3D is not available on this device');
      fake.created.push(options);
    }
  },
}));

const options = () => fake.created.at(-1) as ShowcaseSceneOptions;
const button = (name: string) => screen.getByRole('button', { name });
const picture = (container: HTMLElement) => container.querySelector('[fetchpriority="high"]');

function open() {
  mockFetch([{ path: /\/products\/slug\//, status: 404, body: { detail: 'Product not found' } }]);
  return renderWithProviders(<Hero />, { route: '/' });
}

beforeEach(() => {
  fake.created = [];
  fake.refuse = false;
  vi.clearAllMocks();
});
afterEach(() => vi.useRealTimers());

describe('Hero with 3D', () => {
  it('keeps the choice of the visitor when the device refuses 3D', async () => {
    fake.refuse = true;
    const { user, container } = open();
    await user.click(button('Показать: Умная лампа'));
    await waitFor(() => expect(container.querySelector('canvas')).toBeNull());
    expect(button('Показать: Умная лампа')).toHaveAttribute('aria-pressed', 'true');
    expect(picture(container)).toHaveAttribute('src', '/images/products/3d/lumi-e27.webp');
  });

  it('starts with the product that is already shown, and keeps it when the context is lost', async () => {
    const { container } = open();
    fireEvent.click(button('Показать: Смартфон'));
    await waitFor(() => expect(fake.created).toHaveLength(1));
    expect(options().initial).toBe(2);
    act(() => options().onReady());
    act(() => options().onSelect(3));
    act(() => options().onLost());
    expect(container.querySelector('canvas')).toBeNull();
    expect(fake.dispose).toHaveBeenCalledTimes(1);
    expect(button('Показать: Умная лампа')).toHaveAttribute('aria-pressed', 'true');
  });

  it('has a button that really stops the movement, also when it was pressed too early', async () => {
    const { user } = open();
    fireEvent.click(button('Остановить движение'));
    await waitFor(() => expect(fake.created).toHaveLength(1));
    act(() => options().onReady());
    expect(fake.setCalm).toHaveBeenLastCalledWith(true);
    await user.click(button('Включить движение'));
    expect(fake.setCalm).toHaveBeenLastCalledWith(false);

    // A chosen product stays in front but is still alive: there must be a way to stop it.
    await user.click(button('Показать: Умная лампа'));
    await user.click(button('Остановить движение'));
    expect(fake.setCalm).toHaveBeenLastCalledWith(true);
    expect(button('Показать: Умная лампа')).toHaveAttribute('aria-pressed', 'true');
  });

  it('goes on changing products after a tap on the play button, which keeps the focus', async () => {
    open();
    await waitFor(() => expect(fake.created).toHaveLength(1));
    act(() => options().onReady());
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1200, 700));
    fireEvent.click(button('Остановить движение'));
    const play = button('Включить движение');
    fireEvent.pointerEnter(play, { pointerType: 'touch' });
    fireEvent.pointerLeave(play, { pointerType: 'touch' });
    act(() => play.focus());
    fireEvent.click(play);
    act(() => vi.advanceTimersByTime(6100));
    expect(button('Показать: Наушники')).toHaveAttribute('aria-pressed', 'true');
  });

  it('does not change products under the mouse or around the keyboard focus', async () => {
    open();
    await waitFor(() => expect(fake.created).toHaveLength(1));
    vi.useFakeTimers();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1200, 700));
    const panel = screen.getByRole('group', { name: 'Товары на витрине' });
    const inFront = () => within(panel).getByRole('button', { pressed: true });
    // Starts the timer over, now on the clock of the test.
    fireEvent.click(button('Остановить движение'));
    fireEvent.click(button('Включить движение'));

    fireEvent.pointerEnter(panel, { pointerType: 'mouse' });
    act(() => vi.advanceTimersByTime(20_000));
    expect(inFront()).toHaveAccessibleName('Показать: Ноутбук');
    fireEvent.pointerLeave(panel, { pointerType: 'mouse' });
    act(() => vi.advanceTimersByTime(6100));
    expect(inFront()).toHaveAccessibleName('Показать: Наушники');

    act(() => button('Показать: Смартфон').focus());
    act(() => vi.advanceTimersByTime(20_000));
    expect(inFront()).toHaveAccessibleName('Показать: Наушники');
    act(() => button('Показать: Смартфон').blur());
    act(() => vi.advanceTimersByTime(6100));
    expect(inFront()).toHaveAccessibleName('Показать: Смартфон');
  });

  it('repaints the wall behind the products at once when the theme changes', async () => {
    open();
    await waitFor(() => expect(fake.created).toHaveLength(1));
    act(() => setTheme('dark'));
    expect(fake.setBackdrop).toHaveBeenLastCalledWith(expect.any(String), true);
  });
});
