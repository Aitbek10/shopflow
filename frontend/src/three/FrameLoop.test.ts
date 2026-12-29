import type { WebGLRenderer } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FrameLoop } from './FrameLoop';

let frames: Map<number, FrameRequestCallback>;
let now: number;

beforeEach(() => {
  frames = new Map();
  now = 1000;
  let id = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++id, callback);
    return id;
  });
});
afterEach(() => vi.unstubAllGlobals());

/** Lets the browser draw one frame; returns false when nobody asked for one. */
function paint(ms = 16): boolean {
  now += ms;
  const due = [...frames.values()];
  frames.clear();
  due.forEach((callback) => callback(now));
  return due.length > 0;
}

function setup(moving: () => boolean) {
  const log: string[] = [];
  const renderer = {
    setPixelRatio: (ratio: number) => log.push(`ratio ${ratio.toFixed(2)}`),
    setSize: () => log.push('size'),
  } as unknown as WebGLRenderer;
  const frame = vi.fn((_dt: number) => {
    log.push('draw');
    return moving();
  });
  const loop = new FrameLoop({ renderer, resize: () => log.push('resize'), frame });
  loop.setSize({ width: 800, height: 400, pixelRatio: 1 });
  return { loop, frame, log };
}

describe('FrameLoop', () => {
  it('draws only while visible and rests when nothing moves', () => {
    let moving = true;
    const { loop, frame } = setup(() => moving);
    loop.wake();
    expect(paint()).toBe(false);
    loop.setVisible(true);
    paint();
    paint();
    expect(frame).toHaveBeenCalledTimes(2);
    moving = false;
    paint();
    expect(paint()).toBe(false);
    loop.wake();
    expect(paint()).toBe(true);
    moving = true;
    loop.wake();
    paint();
    loop.setVisible(false);
    const drawn = frame.mock.calls.length;
    paint();
    expect(paint()).toBe(false);
    expect(frame).toHaveBeenCalledTimes(drawn);
  });

  it('draws right after a new size, which clears the canvas', () => {
    const { loop, log } = setup(() => false);
    loop.setVisible(true);
    paint();
    const small = { width: 500, height: 400, pixelRatio: 1 };
    log.length = 0;
    loop.setSize(small);
    expect(log.slice(-3)).toEqual(['size', 'resize', 'draw']);
    // The product has moved inside a canvas of the same size: nothing to clear, but a new picture.
    log.length = 0;
    loop.setSize(small);
    expect(log).toEqual(['resize', 'draw']);
    // A hidden canvas has no size.
    loop.setSize({ width: 0, height: 0, pixelRatio: 1 });
    expect(log).toHaveLength(2);
    // The same size on a sharper screen; more than two pixels per pixel are never drawn.
    log.length = 0;
    loop.setSize({ ...small, pixelRatio: 3 });
    expect(log).toEqual(['ratio 2.00', 'size', 'resize', 'draw']);
  });

  it('never jumps ahead after a pause', () => {
    const { loop, frame } = setup(() => true);
    loop.setVisible(true);
    paint();
    paint(5000);
    expect(frame).toHaveBeenLastCalledWith(0.05);
  });

  /** Draws `count` frames on a device whose frame time depends on the resolution. */
  function draw(log: string[], count: number, frameTime: (ratio: number) => number) {
    let ratio = 1;
    for (let i = 0; i < count; i += 1) {
      paint(frameTime(ratio));
      ratio = Number(log.findLast((entry) => entry.startsWith('ratio'))?.slice(6) ?? 1);
    }
    return ratio;
  }

  it('lowers the resolution on slow devices, always before drawing', () => {
    const { loop, log } = setup(() => true);
    loop.setVisible(true);
    // The cost of a frame is in its pixels.
    expect(draw(log, 400, (ratio) => 38 * ratio ** 2)).toBe(0.75);
    const change = log.indexOf('ratio 0.80');
    expect(log[change + 1]).toBe('draw');
    expect(log.at(-1)).toBe('draw');
  });

  it('keeps the full resolution where the browser itself draws only 30 frames a second', () => {
    const { loop, log } = setup(() => true);
    loop.setVisible(true);
    expect(draw(log, 400, () => 33.4)).toBe(1);
    // It tried, saw no gain and does not try again.
    log.length = 0;
    draw(log, 400, () => 33.4);
    expect(log.filter((entry) => entry.startsWith('ratio'))).toEqual([]);
    // Until the window moves to another screen.
    loop.setSize({ width: 800, height: 400, pixelRatio: 2 });
    expect(draw(log, 400, (at) => 20 * at ** 2)).toBeLessThan(1.3);
  });
});
