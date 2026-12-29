import type { FromWorker, SceneArgs, SceneMethod, SceneName, SceneSetup, Stage, ToWorker } from './protocol';

export interface SceneClientOptions<N extends SceneName> {
  name: N;
  onReady: (message: Extract<FromWorker, { type: 'ready' }>) => void;
  /** 3D is not available or has stopped: show the picture (and dispose the client). */
  onLost: () => void;
  onSelect?: (index: number) => void;
}

export interface SceneStart<N extends SceneName> {
  canvas: HTMLCanvasElement;
  /** Square element the product is framed in; the canvas itself by default. */
  anchor?: HTMLElement;
  still: boolean;
  setup: SceneSetup[N];
}

/**
 * The page's end of a 3D scene. Everything heavy (three.js, the models, the graphics driver, which
 * may take seconds to start) runs in a worker, so the page never waits for it; this small class
 * tells the worker what only the page can know: sizes, visibility and what the visitor does.
 */
export class SceneClient<N extends SceneName> {
  private readonly name: N;
  private readonly worker: Worker;
  private canvas: HTMLCanvasElement | null = null;
  private anchor: HTMLElement | null = null;
  private resizer: ResizeObserver | null = null;
  private watcher: IntersectionObserver | null = null;
  private density: MediaQueryList | null = null;
  private onScreen = false;

  /** Starts downloading the 3D code; nothing is drawn before start(). */
  constructor({ name, onReady, onLost, onSelect }: SceneClientOptions<N>) {
    this.name = name;
    this.worker = new Worker(new URL('./scene.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (data.type === 'ready') onReady(data);
      else if (data.type === 'lost') onLost();
      else onSelect?.(data.index);
    };
    // The code could not be loaded, or something in it went wrong.
    this.worker.onerror = () => onLost();
  }

  /** Hands the canvas over to the worker: once per canvas, there is no way back. */
  start({ canvas, anchor = canvas, still, setup }: SceneStart<N>): void {
    this.canvas = canvas;
    this.anchor = anchor;
    const surface = canvas.transferControlToOffscreen();
    const message = {
      type: 'start',
      name: this.name,
      setup,
      still,
      canvas: surface,
      stage: this.measure(),
      visible: false,
    } as ToWorker;
    this.worker.postMessage(message, [surface]);

    this.resizer = new ResizeObserver(this.resized);
    this.resizer.observe(canvas);
    if (anchor !== canvas) this.resizer.observe(anchor);
    this.watcher = new IntersectionObserver((entries) => {
      this.onScreen = entries[entries.length - 1].isIntersecting;
      this.showOrHide();
    });
    this.watcher.observe(canvas);
    document.addEventListener('visibilitychange', this.showOrHide);
    this.watchDensity();
  }

  /** Calls a method of the scene in the worker. */
  call<M extends SceneMethod<N>>(method: M, ...args: SceneArgs<N, M>): void {
    this.send(method, args);
  }

  /** Stops the thread at once; the browser frees its graphics memory. */
  dispose(): void {
    this.resizer?.disconnect();
    this.watcher?.disconnect();
    this.density?.removeEventListener('change', this.watchDensity);
    document.removeEventListener('visibilitychange', this.showOrHide);
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.terminate();
  }

  private send(method: string, args: unknown[]): void {
    this.worker.postMessage({ type: 'call', method, args } satisfies ToWorker);
  }

  private readonly resized = (): void => this.send('setStage', [this.measure()]);

  /** The window may move to a sharper monitor without changing its size. */
  private readonly watchDensity = (): void => {
    if (this.density) this.resized();
    this.density?.removeEventListener('change', this.watchDensity);
    this.density = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.density.addEventListener('change', this.watchDensity);
  };

  private readonly showOrHide = (): void => {
    this.send('setVisible', [this.onScreen && !document.hidden]);
  };

  private measure(): Stage {
    const { canvas, anchor } = this;
    if (!canvas || !anchor) throw new Error('The scene has not started');
    const frame = canvas.getBoundingClientRect();
    const box = anchor.getBoundingClientRect();
    return {
      width: canvas.clientWidth,
      height: canvas.clientHeight,
      pixelRatio: window.devicePixelRatio || 1,
      anchor: {
        x: box.left + box.width / 2 - frame.left,
        y: box.top + box.height / 2 - frame.top,
        size: box.width,
      },
    };
  }
}
