import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../test/renderWithProviders';
import type { ProductSceneOptions } from '../../../three/ProductScene';
import { ProductViewer } from './ProductViewer';

const scene = vi.hoisted(() => ({
  options: null as unknown,
  turn: vi.fn(),
  setPower: vi.fn(),
  drag: vi.fn(),
  look: vi.fn(),
  release: vi.fn(),
  dispose: vi.fn(),
}));

vi.mock('../../../three/ProductScene', () => ({
  ProductScene: class {
    action = 'open';
    turn = scene.turn;
    setPower = scene.setPower;
    drag = scene.drag;
    look = scene.look;
    release = scene.release;
    dispose = scene.dispose;
    constructor(options: unknown) {
      scene.options = options;
    }
  },
}));

const options = () => scene.options as ProductSceneOptions;

async function open() {
  const view = renderWithProviders(<ProductViewer slug="vega-14" name="Ноутбук Vega 14" />, { route: '/' });
  await waitFor(() => expect(scene.options).not.toBeNull());
  return view;
}

beforeEach(() => {
  scene.options = null;
  vi.clearAllMocks();
});

describe('ProductViewer', () => {
  it('offers its controls only after the first frame', async () => {
    const { user } = await open();
    expect(options().slug).toBe('vega-14');
    expect(screen.queryByRole('button')).toBeNull();
    act(() => options().onReady());
    expect(screen.getByRole('group', { name: '3D-модель: Ноутбук Vega 14' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Повернуть вправо' }));
    expect(scene.turn).toHaveBeenLastCalledWith(Math.PI / 4);
    await user.keyboard('{ArrowLeft}');
    expect(scene.turn).toHaveBeenLastCalledWith(-Math.PI / 4);

    await user.click(screen.getByRole('button', { name: 'Закрыть' }));
    expect(scene.setPower).toHaveBeenLastCalledWith(false);
    await user.click(screen.getByRole('button', { name: 'Открыть' }));
    expect(scene.setPower).toHaveBeenLastCalledWith(true);
  });

  it('turns with one finger and leaves the second one to the zoom of the page', async () => {
    HTMLElement.prototype.setPointerCapture = vi.fn();
    const { container } = await open();
    act(() => options().onReady());
    const canvas = container.querySelector('canvas')!;
    const finger = { pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };
    fireEvent.pointerDown(canvas, { ...finger, clientX: 100 });
    fireEvent.pointerDown(canvas, { ...finger, pointerId: 2, isPrimary: false, clientX: 300 });
    fireEvent.pointerMove(canvas, { ...finger, clientX: 130 });
    expect(scene.drag).toHaveBeenLastCalledWith(30, 0, expect.any(Number));
    fireEvent.pointerUp(canvas, { ...finger, clientX: 130 });
    expect(scene.release).toHaveBeenLastCalledWith(false);
    // Held in place before letting go: the model stays as it was left.
    fireEvent.pointerDown(canvas, { ...finger, clientX: 100 });
    fireEvent.pointerMove(canvas, { ...finger, clientX: 130 });
    await new Promise((resolve) => setTimeout(resolve, 120));
    fireEvent.pointerUp(canvas, { ...finger, clientX: 130 });
    expect(scene.release).toHaveBeenLastCalledWith(true);
  });

  it('gives way to the picture when the graphics context is lost', async () => {
    await open();
    act(() => options().onReady());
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
