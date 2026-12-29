import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ANATOMY_PARTS, partProgress } from '../../../lib/anatomy';
import { renderWithProviders } from '../../../test/renderWithProviders';
import type { SceneClientOptions } from '../../../three/SceneClient';
import { Anatomy } from './Anatomy';

/** The section with a stand-in for the 3D scene (jsdom has no WebGL and no layout). */
const fake = vi.hoisted(() => ({
  supported: true,
  still: false,
  created: [] as unknown[],
  start: vi.fn(),
  call: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('../../../three/support', () => ({ canUse3D: () => fake.supported }));
vi.mock('../../../lib/usePrefersReducedMotion', () => ({
  usePrefersReducedMotion: () => fake.still,
  prefersReducedMotion: () => fake.still,
}));
vi.mock('../../../lib/whenIdle', () => ({ whenIdle: () => Promise.resolve() }));
vi.mock('../../../three/SceneClient', () => ({
  SceneClient: class {
    start = fake.start;
    call = fake.call;
    dispose = fake.dispose;
    constructor(options: unknown) {
      fake.created.push(options);
    }
  },
}));

const VIEW = 800;
const WAY = 3200;
let comeClose: () => void;

/** Scrolls so that the pinned view is at `progress` of its way. */
function scrollTo(section: HTMLElement, progress: number) {
  vi.spyOn(section, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -progress * WAY, 1200, VIEW + WAY));
  fireEvent.scroll(window);
}

function open() {
  const view = renderWithProviders(<Anatomy />, { route: '/' });
  const section = screen.getByRole('region', { name: 'Разберём наушники' });
  Object.defineProperty(section, 'offsetHeight', { value: VIEW + WAY });
  Object.defineProperty(section.firstElementChild, 'offsetHeight', { value: VIEW });
  return { ...view, section };
}

const current = (section: HTMLElement) =>
  within(section)
    .getAllByRole('listitem')
    .findIndex((item) => /current/.test(item.className));

beforeEach(() => {
  fake.supported = true;
  fake.still = false;
  fake.created = [];
  vi.clearAllMocks();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        comeClose = () => act(() => callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never));
      }
      observe() {}
      disconnect() {}
    },
  );
});

describe('Anatomy', () => {
  it('starts the 3D scene only when the visitor comes close, and stops it afterwards', async () => {
    const { container, unmount } = open();
    expect(container.querySelector('canvas')).toBeNull();
    expect(fake.created).toHaveLength(0);
    comeClose();
    await waitFor(() => expect(fake.start).toHaveBeenCalledTimes(1));
    unmount();
    expect(fake.dispose).toHaveBeenCalledTimes(1);
  });

  it('shows the caption of the part in front of the camera and tells the scene the progress', async () => {
    const { section } = open();
    comeClose();
    await waitFor(() => expect(fake.start).toHaveBeenCalledTimes(1));
    expect(current(section)).toBe(-1);
    ANATOMY_PARTS.forEach((_, i) => {
      scrollTo(section, partProgress(i));
      expect(current(section)).toBe(i);
      expect(fake.call).toHaveBeenLastCalledWith('setProgress', expect.closeTo(partProgress(i), 5));
    });
    scrollTo(section, 1);
    expect(current(section)).toBe(-1);
  });

  it('goes back to the picture when the 3D context is lost, in a section of the same height', async () => {
    const { container, section } = open();
    comeClose();
    await waitFor(() => expect(fake.start).toHaveBeenCalledTimes(1));
    const scene = fake.created[0] as SceneClientOptions<'anatomy'>;
    act(() => scene.onReady({ type: 'ready' }));
    act(() => scene.onLost());
    expect(section.className).not.toMatch(/plain/);
    expect(container.querySelector('canvas')).toBeNull();
    expect(container.querySelector('img')).toHaveAttribute('src', '/images/products/3d/bassline-700-apart.webp');
  });

  it('becomes the plain version when the device refuses 3D, whatever caption was shown', async () => {
    const { section } = open();
    comeClose();
    await waitFor(() => expect(fake.start).toHaveBeenCalledTimes(1));
    scrollTo(section, partProgress(2));
    act(() => (fake.created[0] as SceneClientOptions<'anatomy'>).onLost());
    expect(section.className).toMatch(/plain/);
    expect(current(section)).toBe(-1);
    expect(screen.getByRole('heading', { level: 2 }).parentElement?.className).not.toMatch(/away/);
    expect(within(section).queryByText(/Листайте вниз/)).toBeNull();
  });

  it.each([
    ['without 3D', { supported: false, still: false }],
    ['with less movement', { supported: true, still: true }],
  ])('%s is a picture and a plain list, and does not ask to scroll', (_, device) => {
    Object.assign(fake, device);
    const { container, section } = open();
    expect(section.className).toMatch(/plain/);
    expect(container.querySelector('canvas')).toBeNull();
    expect(within(section).getAllByRole('heading', { level: 3 })).toHaveLength(ANATOMY_PARTS.length);
    expect(within(section).queryByText(/Листайте вниз/)).toBeNull();
    expect(within(section).getByText(/придуманы для демо/)).toBeInTheDocument();
    expect(within(section).getByRole('link', { name: 'Открыть Bassline 700' })).toHaveAttribute(
      'href',
      '/product/bassline-700',
    );
  });
});
