import type { Object3D } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModelSlug } from '../lib/productModels';
import type * as GroundModule from './ground';
import type * as Models from './models';
import type { ProductModel } from './models';
import { ProductScene } from './ProductScene';
import type { Stage } from './protocol';
import { ShowcaseScene } from './ShowcaseScene';
import type * as Studio from './studio';

/** The logic of both scenes without a graphics card: a renderer that only counts, small stand-in models. */
const fake = vi.hoisted(() => ({
  models: [] as { slug: string; power: number }[],
  /** Products that stand on the floor do not float; the others do. */
  standing: [] as string[],
  render: vi.fn(),
}));

vi.mock('./studio', async (original) => {
  const { Group } = await import('three');
  return {
    ...(await original<typeof Studio>()),
    createRenderer: () => ({
      setPixelRatio: () => undefined,
      setSize: () => undefined,
    }),
    studioEnvironment: () => ({ dispose: () => undefined }),
    studioLights: () => new Group(),
  };
});
vi.mock('./ground', async (original) => {
  const { Object3D } = await import('three');
  return {
    ...(await original<typeof GroundModule>()),
    Ground: class {
      mesh = new Object3D();
      render = fake.render;
      prepare = () => Promise.resolve();
      setHalfWidth = () => undefined;
    },
  };
});
vi.mock('./models', async (original) => {
  const { Group } = await import('three');
  return {
    ...(await original<typeof Models>()),
    createProductModel: (slug: string) => {
      const made = { slug, power: Number.NaN };
      fake.models.push(made);
      const model: Partial<ProductModel> = {
        root: new Group(),
        pose: { yaw: 0, pitch: 0, roll: 0 } as ProductModel['pose'],
        action: 'open',
        floor: -1,
        hover: fake.standing.includes(slug) ? 0 : 0.1,
        setPower: (value) => {
          made.power = value;
        },
      };
      return model;
    },
  };
});

const SLUGS: ModelSlug[] = ['vega-pro-16', 'bassline-700', 'nova-x-128gb', 'lumi-e27', 'wave-tws'];
let frames: FrameRequestCallback[];
let now: number;

beforeEach(() => {
  fake.models = [];
  fake.standing = [];
  vi.clearAllMocks();
  frames = [];
  now = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
});
afterEach(() => vi.unstubAllGlobals());

/** Draws until the scene rests, at most `limit` frames; returns how many it took. */
function play(limit: number): number {
  for (let i = 0; i < limit; i += 1) {
    const due = frames;
    if (due.length === 0) return i;
    frames = [];
    now += 1000 / 60;
    due.forEach((callback) => callback(now));
  }
  return limit;
}

const canvas = new EventTarget() as OffscreenCanvas;
const stage: Stage = { width: 800, height: 400, pixelRatio: 1, anchor: { x: 400, y: 200, size: 400 } };

describe('ShowcaseScene', () => {
  function create(still = false) {
    const events = { onReady: vi.fn(), onLost: vi.fn(), onSelect: vi.fn() };
    const scene = new ShowcaseScene({
      canvas,
      slugs: SLUGS,
      initial: 0,
      still,
      backdrop: '#ffffff',
      ...events,
    });
    scene.setStage(stage);
    scene.setVisible(true);
    return { scene, ...events };
  }
  const ready = async (events: { onReady: () => void }) =>
    vi.waitFor(() => {
      play(1);
      expect(events.onReady).toHaveBeenCalled();
    });

  it('survives a swipe before the first frame', async () => {
    const view = create();
    view.scene.drag(-400);
    view.scene.release(-900);
    expect(view.onSelect).toHaveBeenCalledTimes(1);
    const picked = view.onSelect.mock.calls[0][0] as number;
    expect(SLUGS[picked]).toBeDefined();
    expect(picked).not.toBe(0);

    // The first frame is already that product: it is switched on, the others are not.
    await ready(view);
    expect(fake.models.filter(({ power }) => power === 1).map(({ slug }) => slug)).toEqual([SLUGS[picked]]);
  });

  it('rests when it is stopped, but only after a new backdrop colour has arrived', async () => {
    const view = create();
    await ready(view);
    expect(play(600)).toBe(600); // alive: products float
    view.scene.setCalm(true);
    expect(play(600)).toBeLessThan(600);

    view.scene.setBackdrop('#000000');
    const fading = play(600);
    expect(fading).toBeGreaterThan(30);
    expect(fading).toBeLessThan(600);
    view.scene.setBackdrop('#ffffff', true);
    expect(play(600)).toBeLessThan(5);

    view.scene.setCalm(false);
    expect(play(100)).toBe(100);
  });

  it('rests while the product in front just stands there, with nobody else in the picture', async () => {
    fake.standing = ['vega-pro-16'];
    const view = create();
    await ready(view);
    expect(play(600)).toBeLessThan(600);
    const shown = () => {
      const scene = fake.render.mock.lastCall?.[1] as Object3D;
      return scene.children.filter(({ type, visible }) => type === 'Group' && visible).length - 1; // the lights
    };
    expect(shown()).toBe(1);
    // On the way to another product both are there; this one floats and keeps the scene awake.
    view.scene.select(2);
    play(20);
    expect(shown()).toBeGreaterThan(1);
    expect(play(600)).toBe(600);
    expect(shown()).toBe(1);
  });

  it('jumps instead of turning for visitors who prefer less movement', async () => {
    const view = create(true);
    await ready(view);
    view.scene.select(3);
    expect(play(100)).toBeLessThan(5);
    expect(fake.models[3].power).toBe(1);
  });
});

describe('ProductScene', () => {
  it('tells what its switch does, and when the graphics card is gone', async () => {
    const events = { onReady: vi.fn(), onLost: vi.fn() };
    const scene = new ProductScene({ canvas, slug: 'vega-14', still: false, ...events });
    scene.setStage(stage);
    scene.setVisible(true);
    await vi.waitFor(() => {
      play(1);
      expect(events.onReady).toHaveBeenCalledWith('open');
    });
    canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(events.onLost).toHaveBeenCalledTimes(1);
  });

  async function create(still: boolean) {
    const onReady = vi.fn();
    const scene = new ProductScene({
      canvas,
      slug: 'vega-14',
      still,
      onReady,
      onLost: vi.fn(),
    });
    scene.setStage(stage);
    scene.setVisible(true);
    await vi.waitFor(() => {
      play(1);
      expect(onReady).toHaveBeenCalled();
    });
    play(2000);
    return scene;
  }

  it.each([false, true])('opens and closes (less movement: %s)', async (still) => {
    const scene = await create(still);
    expect(fake.models[0].power).toBe(1);
    scene.setPower(false);
    expect(play(2000)).toBeLessThan(still ? 5 : 2000);
    expect(fake.models[0].power).toBeCloseTo(0, 3);
    scene.setPower(true);
    play(2000);
    expect(fake.models[0].power).toBeCloseTo(1, 3);
  });

  it('keeps turning after a flick, and stays where it was held', async () => {
    const scene = await create(false);
    scene.drag(40, 0, 0.016);
    scene.release(false);
    const flicked = play(2000);
    scene.drag(40, 0, 0.016);
    scene.release(true);
    expect(play(2000)).toBeLessThan(flicked);
  });
});
