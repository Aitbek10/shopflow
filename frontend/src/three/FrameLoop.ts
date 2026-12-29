import type { WebGLRenderer } from 'three';
import type { Stage } from './protocol';
import { MAX_PIXEL_RATIO } from './studio';

/** Frames slower than this on average make the picture less detailed instead of jerky. */
const SLOW_FRAME_MS = 24;
const SAMPLE = 45;
const MIN_PIXEL_RATIO = 0.75;

export interface FrameLoopOptions {
  renderer: WebGLRenderer;
  /** Called when the canvas got a new size (CSS pixels). */
  resize: (width: number, height: number) => void;
  /** Draws one frame; returns false when nothing moves any more, so the loop can rest. */
  frame: (dt: number) => boolean;
}

/**
 * Runs a scene only when somebody can see it (the page tells through setVisible) and not while
 * nothing moves. Lowers the resolution on slow devices.
 */
export class FrameLoop {
  private readonly options: FrameLoopOptions;
  private last = 0;
  private visible = false;
  private running = false;
  private width = 0;
  private height = 0;
  /** Of the screen, and the one in use: slow devices get fewer pixels. */
  private screenRatio = 0;
  private pixelRatio = 1;
  private slowness = 0;
  private samples = 0;
  /** Where the current attempt to get faster has started. */
  private attempt: { ratio: number; average: number; steps: number } | null = null;
  private adaptive = true;

  constructor(options: FrameLoopOptions) {
    this.options = options;
  }

  /** Off screen or in a background tab nothing is drawn. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    this.wake();
  }

  /** The canvas has this size on the page now, in CSS pixels, on a screen with this density. */
  setSize({ width, height, pixelRatio }: Pick<Stage, 'width' | 'height' | 'pixelRatio'>): void {
    if (width === 0 || height === 0) return;
    const { renderer, resize, frame } = this.options;
    const repixeled = pixelRatio !== this.screenRatio;
    if (repixeled) {
      // Another number of pixels: what was found out about the speed is no longer true.
      this.screenRatio = pixelRatio;
      this.pixelRatio = Math.min(MAX_PIXEL_RATIO, pixelRatio);
      this.attempt = null;
      this.adaptive = true;
      this.slowness = 0;
      this.samples = 0;
    }
    if (repixeled || width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      renderer.setPixelRatio(this.pixelRatio);
      renderer.setSize(width, height, false);
    }
    resize(width, height);
    // A new size has cleared the canvas: draw at once, or it would blink while the window is resized.
    if (this.visible) frame(0);
    this.wake();
  }

  /** Starts (or keeps) drawing; call it whenever something changed. */
  readonly wake = (): void => {
    if (this.running || !this.visible) return;
    this.running = true;
    this.last = 0;
    requestAnimationFrame(this.tick);
  };

  private readonly tick = (now: number): void => {
    if (!this.visible) {
      this.running = false;
      return;
    }
    const elapsed = this.last === 0 ? 1000 / 60 : now - this.last;
    this.last = now;
    // Before drawing: a new resolution clears the canvas.
    this.adapt(elapsed);
    // A long pause (a dialog, a blocked tab) continues the movement instead of jumping ahead.
    const moving = this.options.frame(Math.min(elapsed, 50) / 1000);
    if (moving) requestAnimationFrame(this.tick);
    else this.running = false;
  };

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
