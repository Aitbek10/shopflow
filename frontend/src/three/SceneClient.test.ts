import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FromWorker, ToWorker } from './protocol';
import { SceneClient } from './SceneClient';

/** The page's end of a scene, with a stand-in for the worker. */
class FakeWorker {
  static last: FakeWorker;
  onmessage: ((event: { data: FromWorker }) => void) | null = null;
  onerror: (() => void) | null = null;
  readonly sent: ToWorker[] = [];
  readonly transferred: unknown[] = [];
  readonly terminate = vi.fn();
  readonly url: URL;
  constructor(url: URL) {
    this.url = url;
    FakeWorker.last = this;
  }
  postMessage(message: ToWorker, transfer: unknown[] = []) {
    this.sent.push(message);
    this.transferred.push(...transfer);
  }
}

let resize: () => void;
let intersect: (...states: boolean[]) => void;
const disconnected = vi.fn();
let hidden = false;

beforeEach(() => {
  hidden = false;
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      disconnect = disconnected;
      constructor(callback: () => void) {
        resize = callback;
      }
    },
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      disconnect = disconnected;
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        intersect = (...states) => callback(states.map((isIntersecting) => ({ isIntersecting })));
      }
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

function box(element: HTMLElement, rect: DOMRect) {
  element.getBoundingClientRect = () => rect;
  Object.defineProperty(element, 'clientWidth', { configurable: true, value: rect.width });
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: rect.height });
}

function setup() {
  const events = { onReady: vi.fn(), onLost: vi.fn(), onSelect: vi.fn() };
  const client = new SceneClient({ name: 'showcase', ...events });
  const canvas = document.createElement('canvas');
  const anchor = document.createElement('div');
  const surface = {} as OffscreenCanvas;
  canvas.transferControlToOffscreen = () => surface;
  box(canvas, new DOMRect(10, 100, 1000, 600));
  box(anchor, new DOMRect(560, 200, 400, 400));
  const start = () =>
    client.start({
      canvas,
      anchor,
      still: false,
      setup: { slugs: ['vega-14', 'lumi-e27'], initial: 1, backdrop: '#fff' },
    });
  return { client, worker: FakeWorker.last, canvas, anchor, surface, start, ...events };
}

describe('SceneClient', () => {
  it('loads the code at once, but hands the canvas over only when it is told to', () => {
    const { worker, start, surface } = setup();
    expect(worker.url.href).toContain('scene.worker');
    expect(worker.sent).toEqual([]);
    start();
    expect(worker.sent[0]).toMatchObject({
      type: 'start',
      name: 'showcase',
      visible: false,
      setup: { initial: 1 },
      stage: { width: 1000, height: 600, pixelRatio: 1, anchor: { x: 750, y: 300, size: 400 } },
    });
    expect(worker.transferred).toEqual([surface]);
  });

  it('tells the worker about new sizes and about being seen', () => {
    const { worker, start, anchor } = setup();
    start();
    box(anchor, new DOMRect(110, 100, 200, 200));
    resize();
    expect(worker.sent.at(-1)).toEqual({
      type: 'call',
      method: 'setStage',
      args: [{ width: 1000, height: 600, pixelRatio: 1, anchor: { x: 200, y: 100, size: 200 } }],
    });

    const visible = () => worker.sent.at(-1);
    intersect(false, true); // only the latest state counts
    expect(visible()).toEqual({ type: 'call', method: 'setVisible', args: [true] });
    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(visible()).toEqual({ type: 'call', method: 'setVisible', args: [false] });
    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(visible()).toEqual({ type: 'call', method: 'setVisible', args: [true] });
  });

  it('tells the worker when the window moves to a sharper screen, and only until it is disposed', () => {
    const screens: { query: string; media: EventTarget }[] = [];
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
      const media = new EventTarget();
      screens.push({ query, media });
      return media as MediaQueryList;
    });
    vi.stubGlobal('devicePixelRatio', 1);
    const { client, worker, start } = setup();
    start();
    const moveTo = (ratio: number) => {
      vi.stubGlobal('devicePixelRatio', ratio);
      screens.at(-1)?.media.dispatchEvent(new Event('change'));
    };
    moveTo(2);
    expect(worker.sent.at(-1)).toMatchObject({ method: 'setStage', args: [{ width: 1000, pixelRatio: 2 }] });
    moveTo(1.5);
    expect(worker.sent.at(-1)).toMatchObject({ method: 'setStage', args: [{ width: 1000, pixelRatio: 1.5 }] });
    expect(screens.map(({ query }) => query)).toEqual(['(resolution: 1dppx)', '(resolution: 2dppx)', '(resolution: 1.5dppx)']);
    const sent = worker.sent.length;
    client.dispose();
    moveTo(1);
    expect(worker.sent).toHaveLength(sent);
  });

  it('passes calls to the scene and its events to the page', () => {
    const { client, worker, start, onReady, onLost, onSelect } = setup();
    start();
    client.call('drag', 12);
    expect(worker.sent.at(-1)).toEqual({ type: 'call', method: 'drag', args: [12] });
    worker.onmessage?.({ data: { type: 'ready', action: 'open' } });
    expect(onReady).toHaveBeenCalledWith({ type: 'ready', action: 'open' });
    worker.onmessage?.({ data: { type: 'select', index: 0 } });
    expect(onSelect).toHaveBeenCalledWith(0);
    worker.onmessage?.({ data: { type: 'lost' } });
    worker.onerror?.();
    expect(onLost).toHaveBeenCalledTimes(2);
  });

  it('stops the thread and stops listening when it is disposed, also before the start', () => {
    const early = setup();
    early.client.dispose();
    expect(early.worker.terminate).toHaveBeenCalledTimes(1);

    const { client, worker, start } = setup();
    start();
    client.dispose();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(worker.onmessage).toBeNull();
    expect(disconnected).toHaveBeenCalledTimes(2);
    const sent = worker.sent.length;
    document.dispatchEvent(new Event('visibilitychange'));
    expect(worker.sent).toHaveLength(sent);
  });
});
