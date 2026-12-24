import type { PerspectiveCamera } from 'three';
import {
  Color,
  Fog,
  Group,
  MathUtils,
  Scene,
  Vector3,
  type Mesh,
  type MeshBasicMaterial,
  type WebGLRenderer,
} from 'three';
import { nearestAngle, Spring } from '../lib/motion';
import type { ModelSlug } from '../lib/productModels';
import { FrameLoop } from './FrameLoop';
import { createProductModel, disposeObject, type ProductModel } from './models';
import { clamp01, lerp, smoothstep } from './models/kit';
import { contactShadow, createRenderer, HOVER, productCamera, studioEnvironment, studioLights } from './studio';

/** The ring the products stand on: wide, and deep enough for the far side to fade away. */
const RING_X = 2.2;
const RING_Z = 2.9;
const DRAG = 0.0052;
const SHADOW = 0.4;

interface Exhibit {
  model: ProductModel;
  holder: Group;
  shadow: Mesh<Mesh['geometry'], MeshBasicMaterial>;
  power: number;
  entry: Spring;
  delay: number;
}

export interface ShowcaseSceneOptions {
  canvas: HTMLCanvasElement;
  /** Square element the chosen product is centred in (the poster fills exactly this box). */
  anchor: HTMLElement;
  slugs: readonly ModelSlug[];
  initial: number;
  still: boolean;
  /** Colour of the backdrop: products on the far side of the ring dissolve into it. */
  backdrop: string;
  onReady: () => void;
  onLost: () => void;
  /** The visitor turned the ring to another product. */
  onSelect: (index: number) => void;
}

/** The backdrop is lit from above, so the wall behind the products is a little lighter than its colour. */
const wallColor = (color: string) => new Color(color).lerp(new Color(0xffffff), 0.06);

const nextFrame = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** The home page scene: a ring of products; the one in front comes to life. */
export class ShowcaseScene {
  private readonly options: ShowcaseSceneOptions;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly home: Vector3;
  private readonly aim = new Vector3(0, -0.1, 0);
  private readonly fog: Fog;
  private readonly fogTarget: Color;
  private readonly exhibits: Exhibit[] = [];
  private readonly loop: FrameLoop;
  private readonly step: number;
  private readonly ring: Spring;
  private readonly look = { x: new Spring(0, 3.5), y: new Spring(0, 3.5) };
  private readonly scroll = new Spring(0, 11);
  /** 1 = products float and glow, 0 = everything stands still. */
  private readonly life = new Spring(1, 3);
  private index: number;
  private dragging = false;
  private clock = 0;
  private ready = false;
  private shown = false;
  private disposed = false;

  constructor(options: ShowcaseSceneOptions) {
    this.options = options;
    this.index = options.initial;
    this.step = (Math.PI * 2) / options.slugs.length;
    this.ring = new Spring(this.index * this.step, 3.6);
    this.renderer = createRenderer(options.canvas);
    options.canvas.addEventListener('webglcontextlost', this.lost);

    // The same camera as the poster, so the picture and the first frame are one and the same.
    this.camera = productCamera();
    this.home = this.camera.position.clone();
    const distance = this.home.distanceTo(this.aim);
    this.fogTarget = wallColor(options.backdrop);
    this.fog = new Fog(this.fogTarget.clone(), distance + 0.9, distance + RING_Z * 2 + 0.6);
    this.scene.fog = this.fog;
    this.scene.environment = studioEnvironment(this.renderer);
    this.scene.add(studioLights());

    this.loop = new FrameLoop({
      canvas: options.canvas,
      renderer: this.renderer,
      resize: this.resize,
      frame: this.frame,
    });
    void this.start();
  }

  select(index: number): void {
    if (index === this.index && !this.dragging) return;
    this.index = index;
    this.ring.target = nearestAngle(index * this.step, this.ring.value);
    if (this.options.still) this.ring.snap();
    this.loop.wake();
  }

  setBackdrop(color: string, atOnce = this.options.still): void {
    this.fogTarget.copy(wallColor(color));
    if (atOnce) this.fog.color.copy(this.fogTarget);
    this.loop.wake();
  }

  /** Slows the idle movement down to a stop, or starts it again. */
  setCalm(calm: boolean): void {
    this.life.target = calm ? 0 : 1;
    this.loop.wake();
  }

  /** Pointer position over the hero, -1..1 from its centre: the camera shifts a little. */
  lookAt(x: number, y: number): void {
    if (this.options.still) return;
    this.look.x.target = x;
    this.look.y.target = y;
    this.loop.wake();
  }

  /** How far the hero is scrolled out of view, 0..1. */
  setScroll(progress: number): void {
    if (this.options.still) return;
    this.scroll.target = clamp01(progress);
    this.loop.wake();
  }

  drag(dx: number): void {
    this.dragging = true;
    this.ring.target -= dx * DRAG;
    this.loop.wake();
  }

  /** Snaps to the closest product; `speed` (CSS px per second) carries a flick one further. */
  release(speed: number): void {
    if (!this.dragging) return;
    this.dragging = false;
    const flick = Math.abs(speed) > 350 ? -Math.sign(speed) * 0.45 : 0;
    const slot = Math.round(this.ring.target / this.step + flick);
    this.ring.target = slot * this.step;
    // Not the number of exhibits: a quick visitor swipes while they are still being built.
    this.choose(MathUtils.euclideanModulo(slot, this.options.slugs.length));
    this.loop.wake();
  }

  /** Picks the product under a click, if any. Coordinates are CSS pixels inside the canvas. */
  pick(x: number, y: number): void {
    const { clientWidth, clientHeight } = this.options.canvas;
    const reach = this.options.anchor.clientWidth * 0.3;
    let best = -1;
    let bestDistance = Infinity;
    this.exhibits.forEach(({ holder }, i) => {
      const point = holder.position.clone().project(this.camera);
      const distance = Math.hypot(((point.x + 1) / 2) * clientWidth - x, ((1 - point.y) / 2) * clientHeight - y);
      if (distance < reach && distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });
    if (best === -1 || best === this.index) return;
    this.select(best);
    this.options.onSelect(best);
  }

  dispose(): void {
    this.disposed = true;
    this.options.canvas.removeEventListener('webglcontextlost', this.lost);
    this.loop.dispose();
    this.scene.environment?.dispose();
    disposeObject(this.scene);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  private choose(index: number): void {
    if (index === this.index) return;
    this.index = index;
    this.options.onSelect(index);
  }

  private async start(): Promise<void> {
    const { slugs, initial, still } = this.options;
    // One model per task: building all of them at once would freeze scrolling for a moment.
    for (const [i, slug] of slugs.entries()) {
      await nextFrame();
      if (this.disposed) return;
      const model = createProductModel(slug);
      const holder = new Group();
      holder.add(model.root);
      const shadow = contactShadow(model, SHADOW);
      shadow.material.fog = false;
      this.scene.add(holder, shadow);
      const order = Math.abs(
        MathUtils.euclideanModulo(i - initial + slugs.length / 2, slugs.length) - slugs.length / 2,
      );
      const entry = new Spring(still || i === initial ? 1 : 0, 2.6);
      entry.target = 1;
      this.exhibits.push({ model, holder, shadow, power: -1, entry, delay: order * 0.12 });
    }
    this.place(0);
    await this.renderer.compileAsync(this.scene, this.camera);
    if (this.disposed) return;
    // The first frame replaces the picture: it shows the product chosen while the models were being built.
    if (!this.dragging) this.ring.snap();
    this.exhibits[this.index].entry.snap();
    this.ready = true;
    this.loop.wake();
  }

  private readonly lost = (event: Event): void => {
    event.preventDefault();
    if (!this.disposed) this.options.onLost();
  };

  /** Fits the camera so that the front product fills the anchor box, wherever the layout puts it. */
  private readonly resize = (width: number, height: number): void => {
    const canvas = this.options.canvas.getBoundingClientRect();
    const box = this.options.anchor.getBoundingClientRect();
    if (box.width === 0) return;
    const poster = Math.tan(MathUtils.degToRad(productCamera().fov / 2));
    this.camera.fov = MathUtils.radToDeg(Math.atan((poster * height) / box.width)) * 2;
    this.camera.aspect = width / height;
    const x = box.left + box.width / 2 - canvas.left;
    const y = box.top + box.height / 2 - canvas.top;
    this.camera.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
  };

  private place(dt: number): void {
    const still = this.options.still;
    this.exhibits.forEach((exhibit, i) => {
      const { model, holder, shadow, entry } = exhibit;
      if (exhibit.delay > 0) exhibit.delay -= dt;
      else entry.step(dt);
      // Angle from the front of the ring, -PI..PI.
      const angle = nearestAngle(i * this.step - this.ring.value, 0);
      const front = (1 + Math.cos(angle)) / 2;
      const focus = smoothstep(0.62, 0.995, front);
      const x = Math.sin(angle) * RING_X;
      const z = (Math.cos(angle) - 1) * RING_Z;
      const size = lerp(0.62, 1, smoothstep(0.3, 1, front)) * lerp(0.6, 1, entry.value);
      const float = still ? 0 : Math.sin(this.clock * 1.15 + angle * 2) * 0.035 * lerp(0.6, 1, focus);
      const rise = (1 - front) * 0.42;

      holder.position.set(x, rise + float - (1 - entry.value) * 1.7, z);
      holder.scale.setScalar(size);
      // Products turn as they travel and face the visitor at the front.
      model.root.rotation.set(
        model.pose.pitch,
        model.pose.yaw + angle * 1.15 + (1 - entry.value) * 2.2,
        model.pose.roll,
      );
      const power = Math.round(focus * 500) / 500;
      if (power !== exhibit.power) {
        exhibit.power = power;
        model.setPower(power);
      }
      if (focus > 0.5 && !still && model.tick) {
        model.setPower(power);
        model.tick(this.clock);
      }
      shadow.position.set(x, rise + (model.floor - HOVER) * size, z);
      shadow.scale.set(model.footprint[0] * 1.45 * size, model.footprint[1] * 1.7 * size, 1);
      shadow.material.opacity = SHADOW * lerp(0, 1, front ** 3.2) * entry.value * (1 - float * 3);
    });
  }

  /** Moves the haze towards the colour of the wall; true when it has arrived. */
  private fade(dt: number): boolean {
    const { color } = this.fog;
    const goal = this.fogTarget;
    color.lerp(goal, 1 - Math.exp(-3.2 * dt));
    if (Math.abs(color.r - goal.r) + Math.abs(color.g - goal.g) + Math.abs(color.b - goal.b) > 0.003) return false;
    color.copy(goal);
    return true;
  }

  private readonly frame = (dt: number): boolean => {
    if (!this.ready) return false;
    const still = this.options.still;
    if (!still) this.clock += dt * this.life.step(dt);
    this.ring.step(dt);
    this.place(dt);
    const faded = this.fade(dt);

    const scroll = this.scroll.step(dt);
    this.camera.position.set(
      this.home.x + this.look.x.step(dt) * 0.55,
      this.home.y - this.look.y.step(dt) * 0.32 + scroll * 1.5,
      this.home.z,
    );
    this.camera.lookAt(this.aim.x, this.aim.y - scroll * 0.55, this.aim.z);
    this.renderer.render(this.scene, this.camera);
    if (!this.shown) {
      this.shown = true;
      this.options.onReady();
    }
    // Without its own movement the scene rests until the next choice, pointer move or resize.
    if (this.dragging || !this.ring.settled || !faded) return true;
    if (still) return false;
    const { life, look, exhibits } = this;
    return (
      life.value > 0 || [life, look.x, look.y, this.scroll, ...exhibits.map((e) => e.entry)].some((s) => !s.settled)
    );
  };
}
