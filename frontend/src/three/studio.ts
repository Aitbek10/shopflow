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
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  Vector3,
  WebGLRenderer,
  type Texture,
} from 'three';
import { EFFECTS_LAYER, type GroundOptions } from './ground';
import { disposeObject, drawTexture, type ProductModel } from './models/kit';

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
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

/**
 * Reflections of a photo studio. What makes metal and glass look real is contrast: large softboxes
 * that fade towards their edges, and black flags between them. Built from plain geometry, so there is
 * no HDR picture to download.
 */
export function studioEnvironment(renderer: WebGLRenderer): Texture {
  const room = new Scene();
  room.add(
    new Mesh(new BoxGeometry(20, 14, 20), new MeshBasicMaterial({ color: new Color(0.3, 0.31, 0.33), side: BackSide })),
  );
  const panel = (
    width: number,
    height: number,
    power: number,
    position: [number, number, number],
    tint: [number, number, number] = [1, 1, 1],
    soft = true,
  ) => {
    const material = new MeshBasicMaterial({
      color: new Color(tint[0] * power, tint[1] * power, tint[2] * power),
      transparent: soft,
      // Brighter in the middle, like a lamp behind cloth.
      alphaMap: soft
        ? drawTexture(128, 128, (ctx, w, h) => {
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, w, h);
            ctx.filter = 'blur(9px)';
            const light = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.7);
            light.addColorStop(0, '#ffffff');
            light.addColorStop(1, '#9a9a9a');
            ctx.fillStyle = light;
            ctx.fillRect(14, 14, w - 28, h - 28);
          })
        : null,
    });
    const mesh = new Mesh(new PlaneGeometry(width, height), material);
    mesh.position.set(...position);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(11, 6.5, 9, [-4.5, 6.3, 4]); // key: large, above and to the left
  panel(3.2, 12, 6.5, [8.8, 1, 2.5], [1, 0.97, 0.93]); // tall strip on the right: long edge highlights
  panel(14, 3, 7, [0, 5.4, -8.4], [0.94, 0.97, 1]); // rim from behind
  panel(3.4, 10, 3.6, [-9.2, 0.5, -1.5], [0.95, 0.98, 1]);
  panel(9, 4, 1.5, [1, 1.5, 9.4]); // weak fill from the camera
  panel(18, 18, 0.95, [0, -6.8, 0], [1, 1, 1], false); // the paper on the floor
  // Black flags: the dark lines in the metal.
  panel(1.6, 12, 0.015, [5.4, 0, 6.4], [1, 1, 1], false);
  panel(1.6, 12, 0.015, [-7.8, 0, 4.4], [1, 1, 1], false);

  const generator = new PMREMGenerator(renderer);
  const environment = generator.fromScene(room, 0.012, 0.1, 100, { size: 512 }).texture;
  generator.dispose();
  disposeObject(room);
  return environment;
}

/** The lamps themselves; the key light makes the products throw shadows on their own parts. */
export function studioLights(): Group {
  const lights = new Group();
  const key = new DirectionalLight(0xfffaf3, 2.1);
  key.position.set(-3, 5.4, 3.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.7, bottom: -1.7, near: 2, far: 12 });
  const rim = new DirectionalLight(0xe6efff, 0.9);
  rim.position.set(4, 2.5, -4);
  lights.add(key, rim);
  return lights;
}

/* ---------- the framing shared by the poster and the viewer ---------- */

const FIELD_OF_VIEW = 26;
/** What the camera looks at, and from where: slightly from above, like a person at a table. */
export const AIM = new Vector3(0, -0.1, 0);
export const EYE = new Vector3(0, 1.62, 6.24);

export function productCamera(): PerspectiveCamera {
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 40);
  camera.layers.enable(EFFECTS_LAYER);
  camera.position.copy(EYE);
  camera.lookAt(AIM);
  return camera;
}

/** The floor a model stands on (or floats above). */
export const floorUnder = (model: ProductModel): number => model.floor - model.hover;

/** The piece of floor around a single product. */
export const PRODUCT_FLOOR: Omit<GroundOptions, 'level'> = {
  area: { x: [-1.75, 1.75], z: [-1.75, 1.75] },
  gloss: 0.42,
  darkness: 1.25,
};

/** Puts a model into its best pose. */
export function applyPose(model: ProductModel, yaw = 0): void {
  model.root.rotation.set(model.pose.pitch, model.pose.yaw + yaw, model.pose.roll, 'XYZ');
}
