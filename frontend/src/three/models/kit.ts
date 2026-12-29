import {
  CanvasTexture,
  Color,
  DataTexture,
  ExtrudeGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type ColorRepresentation,
  type Group,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

/** What the "in use" switch of a model does (picks the button label on the product page). */
export type ModelAction = 'open' | 'power' | 'unfold' | 'screen';

/** The angle a product looks best from: the poster, the first frame of the viewer and the showcase use it. */
export interface ModelPose {
  yaw: number;
  pitch: number;
  roll: number;
}

export interface ProductModel {
  /** Centred on the origin, about two units tall or wide. */
  root: Group;
  pose: ModelPose;
  action: ModelAction;
  /** Lowest point of the resting model (where it touches the floor). */
  floor: number;
  /** How far it floats above the floor; 0 = it stands. */
  hover: number;
  /** 0 = at rest (closed, off), 1 = in use (open, lit). */
  setPower(power: number): void;
  /** Small continuous animation of a switched-on product (a light that changes colour...). */
  tick?(seconds: number): void;
  /** Takes the model apart: 0 = whole, 1 = every part on its own. */
  explode?(amount: number): void;
}

/* ---------- numbers ---------- */

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** 0..1 progress of `x` between `from` and `to`, eased at both ends. */
export function smoothstep(from: number, to: number, x: number): number {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/* ---------- geometry ---------- */

export function roundedRect(width: number, height: number, radius: number): Shape {
  const x = width / 2;
  const y = height / 2;
  const r = Math.min(radius, x, y);
  const shape = new Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y);
  shape.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - r);
  shape.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  shape.lineTo(-x + r, y);
  shape.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + r);
  shape.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/** Extrudes a shape towards +z, centred on z = 0, with softly shaded bevelled edges. */
export function extrude(shape: Shape, depth: number, bevel: number, curveSegments = 14): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    curveSegments,
  });
  geometry.translate(0, 0, -depth / 2 + bevel);
  return toCreasedNormals(geometry, 0.7);
}

/** A plate with rounded corners: phone bodies, laptop lids, sockets. */
export function slab(width: number, height: number, depth: number, radius: number, bevel = 0.02): BufferGeometry {
  return extrude(roundedRect(width, height, radius), depth, bevel);
}

/** A flat rounded rectangle whose texture coordinates cover it from corner to corner. */
export function face(width: number, height: number, radius: number): BufferGeometry {
  const geometry = new ShapeGeometry(roundedRect(width, height, radius), 14);
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  }
  return geometry;
}

export function roundedBox(width: number, height: number, depth: number, radius: number, segments = 6) {
  return new RoundedBoxGeometry(width, height, depth, segments, radius);
}

/**
 * The part of a rounded box below (or above) the plane y = cut, closed with a flat cap:
 * the two halves of a case that opens.
 */
export function cutRoundedBox(
  size: readonly [number, number, number],
  radius: number,
  cut: number,
  keep: 'below' | 'above',
): BufferGeometry {
  const geometry = roundedBox(size[0], size[1], size[2], radius, 10);
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const outside = (y: number) => (keep === 'below' ? y >= cut : y <= cut);
  // The geometry is not indexed: every three vertices are one triangle.
  for (let i = 0; i < position.count; i += 3) {
    const corners = [i, i + 1, i + 2];
    const cap = corners.every((v) => outside(position.getY(v)));
    for (const v of corners) {
      if (outside(position.getY(v))) position.setY(v, cut);
      if (cap) normal.setXYZ(v, 0, keep === 'below' ? 1 : -1, 0);
    }
  }
  return geometry;
}

/* ---------- textures ---------- */

export function drawTexture(
  width: number,
  height: number,
  draw: (ctx: OffscreenCanvasRenderingContext2D, width: number, height: number) => void,
): Texture {
  // Not an element: the models are built in a worker.
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function tiled(texture: Texture, x: number, y: number): Texture {
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(x, y);
  return texture;
}

/** One round hole on a plain ground; tile it for speaker grilles and fabric. */
export function holeTexture(ground: string, hole: string, radius = 0.24): Texture {
  return drawTexture(64, 64, (ctx, w, h) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = hole;
    for (const [x, y] of [
      [0.25, 0.25],
      [0.75, 0.75],
    ]) {
      ctx.beginPath();
      ctx.arc(x * w, y * h, radius * w * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/* ---------- surfaces ---------- */

/** A repeating relief as a normal map: `height` gives a value for every pixel of the square. */
function relief(size: number, strength: number, height: (x: number, y: number) => number): DataTexture {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) heights[y * size + x] = height(x, y);
  const at = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (at(x - 1, y) - at(x + 1, y)) * strength;
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      data.set([(dx / length + 1) * 127.5, (dy / length + 1) * 127.5, (1 / length + 1) * 127.5, 255], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** The same "random" numbers every time: a picture and the live model must look alike. */
function dice(seed: number): () => number {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Fine leather: small soft cells with creases between them. */
export function leatherRelief(repeatX: number, repeatY: number): Texture {
  const size = 256;
  const cells = 22;
  const random = dice(7);
  const points = Array.from({ length: cells * cells }, () => [random(), random()] as const);
  const texture = relief(size, 2.2, (px, py) => {
    const x = (px / size) * cells;
    const y = (py / size) * cells;
    let nearest = 9;
    let second = 9;
    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const cx = Math.floor(x) + i;
        const cy = Math.floor(y) + j;
        const [ox, oy] = points[((cy + cells) % cells) * cells + ((cx + cells) % cells)];
        const distance = Math.hypot(cx + ox - x, cy + oy - y);
        if (distance < nearest) [nearest, second] = [distance, nearest];
        else if (distance < second) second = distance;
      }
    }
    return Math.min(1, (second - nearest) * 2.6);
  });
  texture.repeat.set(repeatX, repeatY);
  return texture;
}

/** The dull shimmer of bead-blasted metal and soft-touch plastic. */
export function grainRelief(repeat: number, strength = 0.35): Texture {
  const size = 128;
  const random = dice(19);
  const texture = relief(size, strength, () => random());
  texture.repeat.set(repeat, repeat);
  return texture;
}

/* ---------- materials ---------- */

export function metal(color: ColorRepresentation, roughness = 0.3) {
  return new MeshStandardMaterial({ color, metalness: 1, roughness });
}

export function plastic(color: ColorRepresentation, roughness = 0.5) {
  return new MeshStandardMaterial({ color, metalness: 0, roughness });
}

/** Anodised, bead-blasted aluminium. */
export function aluminium(color: ColorRepresentation, roughness = 0.38, repeat = 9) {
  const material = metal(color, roughness);
  material.normalMap = grainRelief(repeat);
  material.normalScale.set(0.22, 0.22);
  return material;
}

/** Soft-touch plastic. */
export function matt(color: ColorRepresentation, repeat = 6) {
  const material = plastic(color, 0.62);
  material.normalMap = grainRelief(repeat);
  material.normalScale.set(0.16, 0.16);
  return material;
}

export function leather(color: ColorRepresentation, repeatX: number, repeatY: number) {
  const material = plastic(color, 0.58);
  material.normalMap = leatherRelief(repeatX, repeatY);
  material.normalScale.set(0.55, 0.55);
  return material;
}

/** Lacquered plastic or glass: a sharp reflection above the base colour. */
export function gloss(color: ColorRepresentation, roughness = 0.35, metalness = 0) {
  return new MeshPhysicalMaterial({ color, roughness, metalness, clearcoat: 1, clearcoatRoughness: 0.06 });
}

/** A part that lights up: `emissiveIntensity` is driven by setPower(). */
export function glow(color: ColorRepresentation, map: Texture | null = null) {
  return new MeshStandardMaterial({
    color: new Color(color).multiplyScalar(0.12),
    emissive: map ? 0xffffff : color,
    emissiveMap: map,
    roughness: 0.35,
  });
}

/** Display glass: black when off, the drawn picture when on. */
export function screen(map: Texture) {
  return new MeshPhysicalMaterial({
    color: 0x05070d,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 1,
    roughness: 0.16,
    clearcoat: 0.6,
    clearcoatRoughness: 0.04,
  });
}

/* ---------- scene graph ---------- */

export function mesh(
  geometry: BufferGeometry,
  material: Material,
  position: readonly [number, number, number] = [0, 0, 0],
  rotation: readonly [number, number, number] = [0, 0, 0],
): Mesh {
  const result = new Mesh(geometry, material);
  result.castShadow = true;
  result.receiveShadow = true;
  result.position.set(...position);
  result.rotation.set(...rotation);
  return result;
}

/** Frees the GPU memory of everything below `object`. */
export function disposeObject(object: Object3D): void {
  object.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    (node.geometry as BufferGeometry).dispose();
    const materials: Material[] = Array.isArray(node.material) ? node.material : [node.material as Material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && 'isTexture' in value) (value as Texture).dispose();
      }
      material.dispose();
    }
  });
}
