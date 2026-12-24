import type { WebGLRenderer } from 'three';
import { MAX_PIXEL_RATIO } from './studio';

/** Frames slower than this on average make the picture less detailed instead of jerky. */
const SLOW_FRAME_MS = 24;
const SAMPLE = 45;
const MIN_PIXEL_RATIO = 0.75;

export interface FrameLoopOptions {
  canvas: HTMLCanvasElement;
  renderer: WebGLRenderer;
  /** Called when the canvas got a new size (CSS pixels). */
  resize: (width: number, height: number) => void;
  /** Draws one frame; returns false when nothing moves any more, so the loop can rest. */
  frame: (dt: number) => boolean;
}

/**
 * Runs a scene only when somebody can see it: not off screen, not in a background tab, and not
 * while nothing moves. Follows the size of the canvas and lowers the resolution on slow devices.
 */
export class FrameLoop {
  private readonly options: FrameLoopOptions;
  private readonly resizer: ResizeObserver;
  private readonly watcher: IntersectionObserver;
  private request = 0;
  private last = 0;
  private visible = false;
  private running = false;
  private width = 0;
  private height = 0;
  private pixelRatio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
  private slowness = 0;
  private samples = 0;
  /** Where the current attempt to get faster has started. */
  private attempt: { ratio: number; average: number; steps: number } | null = null;
  private adaptive = true;

  constructor(options: FrameLoopOptions) {
    this.options = options;
    this.resizer = new ResizeObserver(() => this.measure());
    this.resizer.observe(options.canvas);
    this.watcher = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.wake();
    });
    this.watcher.observe(options.canvas);
    document.addEventListener('visibilitychange', this.wake);
    this.measure();
  }

  /** Starts (or keeps) drawing; call it whenever something changed. */
  readonly wake = (): void => {
    if (this.running || !this.visible || document.hidden) return;
    this.running = true;
    this.last = 0;
    this.request = requestAnimationFrame(this.tick);
  };

  dispose(): void {
    cancelAnimationFrame(this.request);
    this.running = false;
    this.visible = false;
    this.resizer.disconnect();
    this.watcher.disconnect();
    document.removeEventListener('visibilitychange', this.wake);
  }

  private readonly tick = (now: number): void => {
    if (!this.visible || document.hidden) {
      this.running = false;
      return;
    }
    const elapsed = this.last === 0 ? 1000 / 60 : now - this.last;
    this.last = now;
    // Before drawing: a new resolution clears the canvas.
    this.adapt(elapsed);
    // A long pause (a dialog, a blocked tab) continues the movement instead of jumping ahead.
    const moving = this.options.frame(Math.min(elapsed, 50) / 1000);
    if (moving) this.request = requestAnimationFrame(this.tick);
    else this.running = false;
  };

  private measure(): void {
    const { canvas, renderer, resize } = this.options;
    const { clientWidth, clientHeight } = canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    if (clientWidth === this.width && clientHeight === this.height) return;
    this.width = clientWidth;
    this.height = clientHeight;
    renderer.setPixelRatio(this.pixelRatio);
    renderer.setSize(clientWidth, clientHeight, false);
    resize(clientWidth, clientHeight);
    // The new size has cleared the canvas: draw at once, or it would blink while the window is resized.
    if (this.visible) this.options.frame(0);
    this.wake();
  }

  /**
   * Fewer pixels while that makes the frames faster. When two steps down change nothing, the limit is
   * not the graphics card (a phone in battery saver mode draws 30 frames whatever they cost): the
   * full resolution comes back for good.
   */
  private adapt(elapsed: number): void {
    if (!this.adaptive || elapsed > 250) return; // the tab was asleep, not slow
    this.slowness += elapsed;
    this.samples += 1;
    if (this.samples < SAMPLE) return;
    const average = this.slowness / this.samples;
    this.slowness = 0;
    this.samples = 0;
    if (average <= SLOW_FRAME_MS) {
      this.attempt = null;
      return;
    }
    if (!this.attempt || average < this.attempt.average * 0.9) {
      this.attempt = { ratio: this.pixelRatio, average, steps: 0 };
    }
    if (this.attempt.steps === 2 || this.pixelRatio <= MIN_PIXEL_RATIO) {
      this.adaptive = false;
      this.setPixelRatio(this.attempt.ratio);
      return;
    }
    this.attempt.steps += 1;
    this.setPixelRatio(Math.max(MIN_PIXEL_RATIO, this.pixelRatio * 0.8));
  }

  private setPixelRatio(ratio: number): void {
    if (ratio === this.pixelRatio) return;
    this.pixelRatio = ratio;
    this.options.renderer.setPixelRatio(ratio);
  }
}
