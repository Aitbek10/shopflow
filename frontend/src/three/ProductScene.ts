import { Scene, type PerspectiveCamera, type WebGLRenderer } from 'three';
import type { ModelSlug } from '../lib/productModels';
import { FrameLoop } from './FrameLoop';
import { Ground } from './ground';
import type { SceneContext, Stage } from './protocol';
import { createProductModel, type ModelAction, type ProductModel } from './models';
import { Spring } from '../lib/motion';
import {
  AIM,
  applyPose,
  createRenderer,
  EYE,
  floorUnder,
  PRODUCT_FLOOR,
  productCamera,
  studioEnvironment,
  studioLights,
} from './studio';

/** How far the camera may sink towards the floor and climb above the product, in radians. */
const LOWEST = -0.2;
const HIGHEST = 0.75;
/** The camera of the pictures: its distance and its angle above the horizon. */
const DISTANCE = EYE.distanceTo(AIM);
const ELEVATION = Math.asin((EYE.y - AIM.y) / DISTANCE);
/** Radians per CSS pixel of dragging. */
const DRAG = 0.0095;
/** How quickly a flick runs out. */
const FRICTION = 2.6;

export interface ProductSceneOptions extends SceneContext {
  slug: ModelSlug;
  /** The first frame is on the canvas: the poster can fade out. */
  onReady: (action: ModelAction) => void;
  onLost: () => void;
}

/** The product page viewer: one model that turns under the pointer and keeps its momentum. */
export class ProductScene {
  private readonly options: ProductSceneOptions;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera = productCamera();
  private readonly model: ProductModel;
  private readonly ground: Ground;
  private readonly loop: FrameLoop;
  private readonly yaw = new Spring(0, 9);
  private readonly pitch = new Spring(0, 7);
  private readonly power = new Spring(1, 4.2);
  private readonly lean = { x: new Spring(0, 5), y: new Spring(0, 5) };
  private spin = 0;
  private dragging = false;
  private clock = 0;
  private ready = false;

  constructor(options: ProductSceneOptions) {
    this.options = options;
    const { canvas, slug } = options;
    this.renderer = createRenderer(canvas);
    canvas.addEventListener('webglcontextlost', this.lost);
    this.scene.environment = studioEnvironment(this.renderer);
    this.scene.add(studioLights());
    this.model = createProductModel(slug);
    this.ground = new Ground({ ...PRODUCT_FLOOR, level: floorUnder(this.model) });
    applyPose(this.model);
    this.scene.add(this.model.root, this.ground.mesh);
    this.loop = new FrameLoop({
      renderer: this.renderer,
      resize: (width, height) => {
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
      },
      frame: this.frame,
    });
    void this.start();
  }

  setStage(stage: Stage): void {
    this.loop.setSize(stage);
  }

  setVisible(visible: boolean): void {
    this.loop.setVisible(visible);
  }

  /** Follows the pointer: `dx`, `dy` in CSS pixels since the last call. */
  drag(dx: number, dy: number, dt: number): void {
    this.dragging = true;
    this.yaw.target += dx * DRAG;
    this.pitch.target = Math.min(HIGHEST, Math.max(LOWEST, this.pitch.target + dy * DRAG * 0.6));
    if (dt > 0) this.spin = this.spin * 0.6 + ((dx * DRAG) / dt) * 0.4;
    this.loop.wake();
  }

  /** The pointer let go: the model keeps turning for a moment (unless it was `held` in place) and levels out. */
  release(held: boolean): void {
    this.dragging = false;
    this.pitch.target = 0;
    if (held || this.options.still) this.spin = 0;
    this.spin = Math.max(-9, Math.min(9, this.spin));
    this.loop.wake();
  }

  /** Turns by a step (the arrow buttons and keys). */
  turn(angle: number): void {
    this.spin = 0;
    this.yaw.target += angle;
    if (this.options.still) this.yaw.snap();
    this.loop.wake();
  }

  /** The view shifts a little with the pointer; x and y are -1..1 from the centre. */
  look(x: number, y: number): void {
    if (this.options.still) return;
    this.lean.x.target = y * -0.07;
    this.lean.y.target = x * 0.16;
    this.loop.wake();
  }

  setPower(on: boolean): void {
    this.power.target = on ? 1 : 0;
    if (this.options.still) {
      this.power.snap();
      this.model.setPower(this.power.value);
    }
    this.loop.wake();
  }

  private async start(): Promise<void> {
    await this.ground.prepare(this.renderer, this.scene, this.camera);
    this.ready = true;
    this.loop.wake();
  }

  private readonly lost = (): void => this.options.onLost();

  private shown = false;

  private readonly frame = (dt: number): boolean => {
    if (!this.ready) return false;
    const { model, options } = this;
    if (!this.dragging && Math.abs(this.spin) > 0.01) {
      this.yaw.target += this.spin * dt;
      this.spin *= Math.exp(-FRICTION * dt);
    } else if (!this.dragging) {
      this.spin = 0;
    }
    const wasMoving = !this.power.settled;
    this.power.step(dt);
    if (wasMoving || !this.shown) model.setPower(this.power.value);
    const alive = Boolean(model.tick) && !options.still && this.power.value > 0.5;
    if (alive) {
      this.clock += dt;
      model.setPower(this.power.value);
      model.tick?.(this.clock);
    }
    applyPose(model, this.yaw.step(dt) + this.lean.y.step(dt));
    const height = ELEVATION + this.pitch.step(dt) + this.lean.x.step(dt);
    this.camera.position.set(AIM.x, AIM.y + Math.sin(height) * DISTANCE, AIM.z + Math.cos(height) * DISTANCE);
    this.camera.lookAt(AIM);
    this.ground.render(this.renderer, this.scene, this.camera);
    if (!this.shown) {
      this.shown = true;
      options.onReady(model.action);
      // A short hello, so it is clear that the product can be turned.
      if (!options.still) this.spin = 2.1;
    }
    return (
      alive ||
      this.dragging ||
      this.spin !== 0 ||
      [this.yaw, this.pitch, this.power, this.lean.x, this.lean.y].some((spring) => !spring.settled)
    );
  };
}
