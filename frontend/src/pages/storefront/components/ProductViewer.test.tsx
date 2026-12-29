import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import type { SceneClientOptions, SceneStart } from '../../../three/SceneClient';
import { ProductViewer } from './ProductViewer';

const scene = vi.hoisted(() => ({
  options: null as unknown,
  started: null as unknown,
  call: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('../../../three/SceneClient', () => ({
  SceneClient: class {
    call = scene.call;
    dispose = scene.dispose;
    constructor(options: unknown) {
      scene.options = options;
    }
    start(setup: unknown) {
      scene.started = setup;
    }
  },
}));

const options = () => scene.options as SceneClientOptions<'product'>;
const ready = () => act(() => options().onReady({ type: 'ready', action: 'open' }));

async function open() {
  const view = renderWithProviders(<ProductViewer slug="vega-14" name="Ноутбук Vega 14" />, { route: '/' });
  await waitFor(() => expect(scene.started).not.toBeNull());
  return view;
}

beforeEach(() => {
  scene.options = null;
  scene.started = null;
  vi.clearAllMocks();
});

describe('ProductViewer', () => {
  it('offers its controls only after the first frame', async () => {
    const { user } = await open();
    expect((scene.started as SceneStart<'product'>).setup.slug).toBe('vega-14');
    expect(screen.queryByRole('button')).toBeNull();
    ready();
    expect(screen.getByRole('group', { name: '3D-модель: Ноутбук Vega 14' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Повернуть вправо' }));
    expect(scene.call).toHaveBeenLastCalledWith('turn', Math.PI / 4);
    await user.keyboard('{ArrowLeft}');
    expect(scene.call).toHaveBeenLastCalledWith('turn', -Math.PI / 4);

    await user.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(scene.call).toHaveBeenLastCalledWith('setPower', false);
    await user.click(screen.getByRole('button', { name: 'Открыть' }));
    expect(scene.call).toHaveBeenLastCalledWith('setPower', true);
  });

  it('turns with one finger and leaves the second one to the zoom of the page', async () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    const { container } = await open();
    ready();
    const canvas = container.querySelector('canvas')!;
    const finger = { pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };
    fireEvent.pointerDown(canvas, { ...finger, clientX: 100 });
    fireEvent.pointerDown(canvas, { ...finger, pointerId: 2, isPrimary: false, clientX: 300 });
    fireEvent.pointerMove(canvas, { ...finger, clientX: 130 });
    expect(scene.call).toHaveBeenLastCalledWith('drag', 30, 0, expect.any(Number));
    fireEvent.pointerUp(canvas, { ...finger, clientX: 130 });
    expect(scene.call).toHaveBeenLastCalledWith('release', false);
    // Held in place before letting go: the model stays as it was left.
    fireEvent.pointerDown(canvas, { ...finger, clientX: 100 });
    fireEvent.pointerMove(canvas, { ...finger, clientX: 130 });
    await new Promise((resolve) => setTimeout(resolve, 120));
    fireEvent.pointerUp(canvas, { ...finger, clientX: 130 });
    expect(scene.call).toHaveBeenLastCalledWith('release', true);
  });

  it('gives way to the picture when the graphics context is lost', async () => {
    await open();
    ready();
    act(() => options().onLost());
    expect(screen.queryByRole('group')).toBeNull();
    expect(scene.dispose).toHaveBeenCalled();
  });

  it('frees the scene when the page is left', async () => {
    const { unmount } = await open();
    unmount();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
  });
});
