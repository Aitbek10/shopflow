import {
  Color,
  Fog,
  Group,
  MathUtils,
  Scene,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import { nearestAngle, Spring } from '../lib/motion';
import { FrameLoop } from './FrameLoop';
import { Ground } from './ground';
import type { SceneContext, SceneSetup, Stage } from './protocol';
import { createProductModel, type ProductModel } from './models';
import { clamp01, smoothstep } from './models/kit';
import { AIM, createRenderer, EYE, floorUnder, productCamera, studioEnvironment, studioLights } from './studio';

/** The ring the products stand on. It is so wide that only one of them is in the picture at a time. */
const RING_Z = 2.2;
const DRAG = 0.0052;
/** How far the camera follows the pointer sideways. */
const LOOK = 0.6;
/** Height of the floor all products share. */
const FLOOR = -0.8;

interface Exhibit {
  model: ProductModel;
  holder: Group;
  power: number;
}

export type ShowcaseSceneOptions = SceneContext &
  SceneSetup['showcase'] & {
    onReady: () => void;
    onLost: () => void;
    /** The visitor turned the ring to another product. */
    onSelect: (index: number) => void;
  };

/** The home page scene: a ring of products; the one in front comes to life. */
export class ShowcaseScene {
  private readonly options: ShowcaseSceneOptions;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly ground = new Ground({
    level: FLOOR,
    area: { x: [-4.2, 4.2], z: [-3.6, 1.9] },
    gloss: 0.5,
    darkness: 1.25,
  });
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
  private stage: Stage = { width: 0, height: 0, pixelRatio: 1, anchor: { x: 0, y: 0, size: 0 } };
  private index: number;
  /** Half the width of the ring: depends on the shape of the opening. */
  private reach = 4;
  private dragging = false;
  private clock = 0;
  private ready = false;
  private shown = false;

  constructor(options: ShowcaseSceneOptions) {
    this.options = options;
    this.index = options.initial;
    this.step = (Math.PI * 2) / options.slugs.length;
    this.ring = new Spring(this.index * this.step, 4.8);
    this.renderer = createRenderer(options.canvas);
    options.canvas.addEventListener('webglcontextlost', this.lost);

    // The same camera as the poster, so the picture and the first frame are one and the same.
    this.camera = productCamera();
    const distance = EYE.distanceTo(AIM);
    this.fogTarget = new Color(options.backdrop);
    this.fog = new Fog(this.fogTarget.clone(), distance + 0.7, distance + RING_Z * 2 + 0.2);
    this.scene.fog = this.fog;
    this.scene.environment = studioEnvironment(this.renderer);
    this.scene.add(studioLights(), this.ground.mesh);

    this.loop = new FrameLoop({
      renderer: this.renderer,
      resize: this.resize,
      frame: this.frame,
    });
    void this.start();
  }

  /** The chosen product is centred in `stage.anchor` (the poster fills exactly this box). */
  setStage(stage: Stage): void {
    this.stage = stage;
    this.loop.setSize(stage);
  }

  setVisible(visible: boolean): void {
    this.loop.setVisible(visible);
  }

  select(index: number): void {
    if (index === this.index && !this.dragging) return;
    this.index = index;
    this.ring.target = nearestAngle(index * this.step, this.ring.value);
    if (this.options.still) this.ring.snap();
    this.loop.wake();
  }

  setBackdrop(color: string, atOnce = this.options.still): void {
    this.fogTarget.set(color);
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
    this.choose(MathUtils.euclideanModulo(slot, this.options.slugs.length));
    this.loop.wake();
  }

  private choose(index: number): void {
    if (index === this.index) return;
    this.index = index;
    this.options.onSelect(index);
  }

  private async start(): Promise<void> {
    for (const slug of this.options.slugs) {
      const model = createProductModel(slug);
      const holder = new Group();
      holder.add(model.root);
      this.scene.add(holder);
      this.exhibits.push({ model, holder, power: -1 });
    }
    // All products still stand in the middle: the graphics card gets to know every one of them.
    await this.ground.prepare(this.renderer, this.scene, this.camera);
    // The first frame replaces the picture: it shows the product chosen while the models were being built.
    if (!this.dragging) this.ring.snap();
    this.ready = true;
    this.loop.wake();
  }

  private readonly lost = (): void => this.options.onLost();

  /** Fits the camera so that the front product fills the anchor box, wherever the layout puts it. */
  private readonly resize = (width: number, height: number): void => {
    const { x, y, size } = this.stage.anchor;
    if (size === 0) return;
    const poster = Math.tan(MathUtils.degToRad(productCamera().fov / 2));
    this.camera.fov = MathUtils.radToDeg(Math.atan((poster * height) / size)) * 2;
    this.camera.aspect = width / height;
    const distance = EYE.distanceTo(AIM);
    /** Half the width of the picture where the product in front stands. */
    const half = (Math.max(x, width - x) * 2 * poster * distance) / size;
    // The neighbours wait just outside the picture, also when the camera has followed the pointer.
    const behind = (1 - Math.cos(this.step)) * RING_Z;
    const swing = Math.atan(LOOK / EYE.z);
    this.reach =
      ((half * (distance + behind)) / distance + 1.45 + behind * Math.sin(swing)) /
      (Math.cos(swing) - (half / distance) * Math.sin(swing)) /
      Math.sin(this.step);
    this.ground.setHalfWidth(half * 1.3 + 0.5);
    this.camera.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
  };

  /** Moves the products; returns the height of the floor under the one in front. */
  private place(): number {
    const still = this.options.still;
    let floors = 0;
    let weights = 0;
    this.exhibits.forEach((exhibit, i) => {
      const { model, holder } = exhibit;
      // Angle from the front of the ring, -PI..PI.
      const angle = nearestAngle(i * this.step - this.ring.value, 0);
      const front = (1 + Math.cos(angle)) / 2;
      const focus = smoothstep(0.62, 0.995, front);
      const x = Math.sin(angle) * this.reach;
      // The far side of the ring is behind the wall; when the ring rests, only one product is there.
      holder.visible = front > 0.5 && (front > 0.99 || !this.ring.settled || this.dragging);
      const z = (Math.cos(angle) - 1) * RING_Z;
      // Only what hangs in the air may float: the others stand on the floor.
      const float = still ? 0 : (Math.sin(this.clock * 1.15 + angle * 2) - 1) * 0.3 * model.hover;
      holder.position.set(x, FLOOR + model.hover + float - model.floor, z);
      const weight = 1e-6 + front ** 24;
      floors += floorUnder(model) * weight;
      weights += weight;
      // Products turn as they travel and face the visitor at the front.
      model.root.rotation.set(
        model.pose.pitch,
        model.pose.yaw + angle * 1.15,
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
    });
    return floors / weights;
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
    // The camera keeps the product in front exactly where its picture was, however tall it is.
    const lift = FLOOR - this.place();
    const faded = this.fade(dt);

    const scroll = this.scroll.step(dt);
    this.camera.position.set(
      EYE.x + this.look.x.step(dt) * LOOK,
      lift + EYE.y - this.look.y.step(dt) * 0.32 + scroll * 1.8,
      EYE.z,
    );
    this.camera.lookAt(AIM.x, lift + AIM.y - scroll * 0.4, AIM.z);
    this.ground.render(this.renderer, this.scene, this.camera);
    if (!this.shown) {
      this.shown = true;
      this.options.onReady();
    }
    // Without its own movement the scene rests until the next choice, pointer move or resize.
    if (this.dragging || !this.ring.settled || !faded) return true;
    if (still) return false;
    const { life, look } = this;
    return (life.value > 0 && this.alive()) || [life, look.x, look.y, this.scroll].some((s) => !s.settled);
  };

  /** Does the product in front move by itself? One that just stands there needs no new frames. */
  private alive(): boolean {
    return this.exhibits.some(
      ({ model, holder, power }) => holder.visible && (model.hover > 0 || (power > 0.5 && Boolean(model.tick))),
    );
  }
}
