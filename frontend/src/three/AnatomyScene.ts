import { MathUtils, Scene, Vector3, type PerspectiveCamera, type WebGLRenderer } from 'three';
import { ANATOMY_PARTS, APART, partProgress, TOGETHER } from '../lib/anatomy';
import { Spring } from '../lib/motion';
import { FrameLoop } from './FrameLoop';
import { Ground } from './ground';
import { createOpenHeadphones, type ProductModel } from './models';
import { CUP_SPREAD } from './models/audio';
import { clamp01, lerp, smoothstep } from './models/kit';
import type { SceneContext, SceneSetup, Stage } from './protocol';
import { createRenderer, floorUnder, productCamera, studioEnvironment, studioLights } from './studio';

/** Middle of the right cup: its parts travel from here along the x axis of the headphones. */
const CUP = { x: 0.74, y: -0.41 } as const;

interface View {
  at: number;
  /** What the camera looks at, in the coordinates of the headphones. */
  x: number;
  y: number;
  distance: number;
  /** Turn of the headphones, and the angle of the camera above the horizon. */
  yaw: number;
  height: number;
}

const WHOLE: Omit<View, 'at'> = { x: 0, y: -0.08, distance: 6.2, yaw: -0.62, height: 0.2 };
const OVERVIEW: Omit<View, 'at'> = { x: 0.72, y: -0.2, distance: 7.6, yaw: -0.42, height: 0.24 };

const CLOSE: Record<(typeof ANATOMY_PARTS)[number], Pick<View, 'distance' | 'yaw' | 'height'>> = {
  cushion: { distance: 3.5, yaw: 0.82, height: 0.16 },
  // From the side of the ear: the membrane.
  driver: { distance: 3, yaw: 0.7, height: 0.2 },
  battery: { distance: 2.9, yaw: -0.55, height: 0.34 },
  board: { distance: 2.9, yaw: -0.98, height: 0.22 },
  shell: { distance: 3.4, yaw: -0.92, height: 0.18 },
};

const VIEWS: readonly View[] = [
  { at: 0, ...WHOLE },
  { at: APART.from, ...WHOLE },
  { at: APART.to, ...OVERVIEW },
  { at: APART.to + 0.03, ...OVERVIEW },
  ...ANATOMY_PARTS.flatMap((part, i) => {
    const view = { x: CUP.x + CUP_SPREAD[part], y: CUP.y, ...CLOSE[part] };
    // Stands still for a moment in front of every part.
    return [
      { at: partProgress(i) - 0.025, ...view },
      { at: partProgress(i) + 0.03, ...view },
    ];
  }),
  { at: TOGETHER.from + 0.02, ...OVERVIEW },
  { at: TOGETHER.to, ...WHOLE },
  { at: 1.01, ...WHOLE },
];

/** The camera and the headphones at a point of the way, 0..1. */
export function viewAt(progress: number): Omit<View, 'at'> {
  const next = Math.max(
    1,
    VIEWS.findIndex(({ at }) => at > progress),
  );
  const [a, b] = [VIEWS[next - 1], VIEWS[next]];
  const t = smoothstep(a.at, b.at, progress);
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    distance: lerp(a.distance, b.distance, t),
    yaw: lerp(a.yaw, b.yaw, t),
    height: lerp(a.height, b.height, t),
  };
}

/** Moves the headphones and the camera to a point of the way. Also used for the picture. */
export function poseAnatomy(model: ProductModel, camera: PerspectiveCamera, progress: number, sway = 0): void {
  const { x, y, distance, yaw, height } = viewAt(progress);
  model.explode?.(
    smoothstep(APART.from, APART.to, progress) * (1 - smoothstep(TOGETHER.from, TOGETHER.to, progress)),
  );
  model.root.rotation.y = yaw;
  const focus = new Vector3(x * Math.cos(yaw), y, -x * Math.sin(yaw));
  camera.position.set(
    focus.x + Math.sin(sway) * Math.cos(height) * distance,
    focus.y + Math.sin(height) * distance,
    focus.z + Math.cos(sway) * Math.cos(height) * distance,
  );
  camera.lookAt(focus);
}

/** The floor under the headphones and everything that comes out of them. */
export const anatomyGround = (model: ProductModel): Ground =>
  new Ground({
    level: floorUnder(model),
    area: { x: [-2.2, 3.4], z: [-2.4, 2.9] },
    gloss: 0.42,
    darkness: 1.2,
  });

export type AnatomySceneOptions = SceneContext &
  SceneSetup['anatomy'] & {
    onReady: () => void;
    onLost: () => void;
  };

/** Headphones that come apart and together again as the page is scrolled. */
export class AnatomyScene {
  private readonly options: AnatomySceneOptions;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = productCamera();
  private readonly model = createOpenHeadphones();
  private readonly ground = anatomyGround(this.model);
  private readonly loop: FrameLoop;
  private readonly progress: Spring;
  private readonly sway = new Spring(0, 4);
  private stage: Stage = { width: 0, height: 0, pixelRatio: 1, anchor: { x: 0, y: 0, size: 0 } };
  private ready = false;
  private shown = false;

  constructor(options: AnatomySceneOptions) {
    this.options = options;
    this.progress = new Spring(clamp01(options.progress), 7);
    this.renderer = createRenderer(options.canvas);
    options.canvas.addEventListener('webglcontextlost', () => options.onLost());
    this.scene.environment = studioEnvironment(this.renderer);
    this.scene.add(studioLights(), this.model.root, this.ground.mesh);
    this.model.setPower(1);
    this.loop = new FrameLoop({
      renderer: this.renderer,
      resize: this.resize,
      frame: this.frame,
    });
    void this.start();
  }

  setStage(stage: Stage): void {
    this.stage = stage;
    this.loop.setSize(stage);
  }

  setVisible(visible: boolean): void {
    this.loop.setVisible(visible);
  }

  /** How far the visitor has scrolled through the section, 0..1. */
  setProgress(progress: number): void {
    this.progress.target = clamp01(progress);
    if (this.options.still) this.progress.snap();
    this.loop.wake();
  }

  /** Pointer position across the section, -1..1: the camera walks around a little. */
  lookAt(x: number): void {
    if (this.options.still) return;
    this.sway.target = x * 0.09;
    this.loop.wake();
  }

  private async start(): Promise<void> {
    await this.ground.prepare(this.renderer, this.scene, this.camera);
    this.ready = true;
    this.loop.wake();
  }

  /** The point of interest is always in the middle of the anchor box. */
  private readonly resize = (width: number, height: number): void => {
    const { x, y, size } = this.stage.anchor;
    if (size === 0) return;
    const half = Math.tan(MathUtils.degToRad(productCamera().fov / 2));
    this.camera.fov = MathUtils.radToDeg(Math.atan((half * height) / size)) * 2;
    this.camera.aspect = width / height;
    this.camera.setViewOffset(width, height, width / 2 - x, height / 2 - y, width, height);
  };

  private readonly frame = (dt: number): boolean => {
    if (!this.ready) return false;
    poseAnatomy(this.model, this.camera, this.progress.step(dt), this.sway.step(dt));
    this.ground.render(this.renderer, this.scene, this.camera);
    if (!this.shown) {
      this.shown = true;
      this.options.onReady();
    }
    return !this.progress.settled || !this.sway.settled;
  };
}
