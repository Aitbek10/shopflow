import {
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  WebGLRenderer,
  type Texture,
} from 'three';
import { drawTexture, disposeObject, type ProductModel } from './models/kit';

/** Pixels per CSS pixel: sharp enough on phones and 4K screens without quadrupling the work. */
export const MAX_PIXEL_RATIO = 2;

/**
 * Throws when the browser can only draw in software: 3D would stutter there, the pictures do not.
 * `picture`: for rendering a still, where the speed does not matter and the pixels are read back.
 */
export function createRenderer(canvas: HTMLCanvasElement | OffscreenCanvas, { picture = false } = {}): WebGLRenderer {
  // The same method in both kinds of canvas, but TypeScript cannot call the union of its overloads.
  const context = (canvas as HTMLCanvasElement).getContext('webgl2', {
    alpha: true,
    antialias: true,
    depth: true,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: picture,
    failIfMajorPerformanceCaveat: !picture,
  });
  if (!context) throw new Error('3D is not available on this device');
  const renderer = new WebGLRenderer({ canvas, context });
  // Checking every shader waits for the graphics card; mistakes in them are found in development.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.02;
  return renderer;
}

/**
 * Reflections of a photo studio: a grey room with a few bright softboxes. Built from plain
 * geometry, so there is no HDR picture to download.
 */
export function studioEnvironment(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  room.add(
    new Mesh(new BoxGeometry(20, 14, 20), new MeshBasicMaterial({ color: new Color(0.4, 0.42, 0.47), side: BackSide })),
  );
  const softbox = (
    width: number,
    height: number,
    power: number,
    position: [number, number, number],
    tint: [number, number, number] = [1, 1, 1],
  ) => {
    const panel = new Mesh(
      new PlaneGeometry(width, height),
      new MeshBasicMaterial({ color: new Color(tint[0] * power, tint[1] * power, tint[2] * power) }),
    );
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    room.add(panel);
  };
  softbox(8, 4.5, 8.5, [-5, 6.2, 5]); // key: large, from the upper left
  softbox(2.2, 9, 5, [8.5, 1, 3], [1, 0.97, 0.92]); // tall strip on the right: long edge highlights
  softbox(8, 2, 6, [0, 5.5, -8], [0.92, 0.96, 1]); // rim from behind
  softbox(3, 7, 2.2, [-9, 0, -2]);
  // Floor bounce.
  softbox(16, 16, 0.6, [0, -6.8, 0]);

  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(room, 0.025).texture;
  generator.dispose();
  disposeObject(room);
  return environment;
}

export function studioLights(): Group {
  const lights = new Group();
  const key = new DirectionalLight(0xffffff, 1.35);
  key.position.set(-3, 5, 4);
  const rim = new DirectionalLight(0xdbeafe, 0.7);
  rim.position.set(4, 2.5, -4);
  lights.add(key, rim);
  return lights;
}

/** Soft contact shadow under a model (a drawn gradient: no shadow maps to compute every frame). */
export function contactShadow(model: ProductModel, strength = 0.42): Mesh<PlaneGeometry, MeshBasicMaterial> {
  const material = new MeshBasicMaterial({
    map: drawTexture(256, 256, (ctx, w, h) => {
      const gradient = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      gradient.addColorStop(0, 'rgb(10 16 32 / 1)');
      gradient.addColorStop(0.32, 'rgb(10 16 32 / 0.72)');
      gradient.addColorStop(0.62, 'rgb(10 16 32 / 0.24)');
      gradient.addColorStop(1, 'rgb(10 16 32 / 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
    }),
    transparent: true,
    opacity: strength,
    depthWrite: false,
    toneMapped: false,
  });
  const shadow = new Mesh(new PlaneGeometry(2, 2), material);
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(model.footprint[0] * 1.45, model.footprint[1] * 1.7, 1);
  shadow.renderOrder = -2;
  return shadow;
}

/* ---------- the framing shared by the poster and the viewer ---------- */

const FIELD_OF_VIEW = 26;
/** How far the model floats above its shadow. */
export const HOVER = 0.13;

export function productCamera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 40);
  camera.position.set(0, 1.35, 6.3);
  camera.lookAt(0, -0.1, 0);
  return camera;
}

/** Puts a model into its best pose. */
export function applyPose(model: ProductModel, yaw = 0, pitch = 0): void {
  model.root.rotation.set(model.pose.pitch + pitch, model.pose.yaw + yaw, model.pose.roll, 'XYZ');
}
