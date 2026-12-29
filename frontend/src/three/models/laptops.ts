import type { MeshStandardMaterial } from 'three';
import { Color, CylinderGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, type BufferGeometry } from 'three';
import {
  aluminium,
  drawTexture,
  face,
  gloss,
  glow,
  holeTexture,
  lerp,
  matt,
  mesh,
  metal,
  plastic,
  roundedBox,
  screen,
  slab,
  smoothstep,
  tiled,
  type ProductModel,
} from './kit';

interface LaptopDesign {
  width: number;
  depth: number;
  /** Thickness of the base; the lid is thinner. */
  base: number;
  radius: number;
  body: string;
  roughness: number;
  bezel: string;
  keys: string;
  legends: string;
  /** Colours of the keyboard backlight, left to right (gaming model only). */
  backlight?: readonly string[];
  picture: (ctx: OffscreenCanvasRenderingContext2D, width: number, height: number) => void;
  yaw: number;
}

function hills(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, w * 0.5, h);
  sky.addColorStop(0, '#0ea5e9');
  sky.addColorStop(1, '#a5b4fc');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(w * 0.72, h * 0.28, h * 0.09, 0, Math.PI * 2);
  ctx.fill();
  const ridges = [
    ['#7dd3fc', [0.62, 0.4, 0.56, 0.36, 0.6]],
    ['#60a5fa', [0.78, 0.6, 0.72, 0.52, 0.7]],
    ['#4f6fe8', [0.86, 0.82, 0.9, 0.76, 0.84]],
  ] as const;
  for (const [color, ys] of ridges) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ys.forEach((y, i) => ctx.lineTo((w * i) / (ys.length - 1), h * y));
    ctx.lineTo(w, h);
    ctx.fill();
  }
}

/** A dashboard of the demo shop itself. */
function dashboard(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  const box = (x: number, y: number, bw: number, bh: number, color: string | CanvasGradient, radius = 0.02) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x * w, y * h, bw * w, bh * h, radius * w);
    ctx.fill();
  };
  ctx.fillStyle = '#0b1324';
  ctx.fillRect(0, 0, w, h);
  box(0, 0, 0.15, 1, '#111c33', 0);
  for (let i = 0; i < 5; i += 1) box(0.035, 0.14 + i * 0.11, 0.08, 0.03, i === 0 ? '#2dd4bf' : '#26354f', 0.006);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = `700 ${h * 0.055}px 'Onest Variable', system-ui, sans-serif`;
  ctx.fillText('ShopFlow', 0.19 * w, 0.12 * h);
  const blue = ctx.createLinearGradient(0.19 * w, 0, 0.62 * w, 0);
  blue.addColorStop(0, '#2563eb');
  blue.addColorStop(1, '#38bdf8');
  box(0.19, 0.18, 0.47, 0.42, blue);
  // Sales line.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = h * 0.012;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  [0.5, 0.44, 0.47, 0.36, 0.39, 0.28, 0.25].forEach((y, i) => {
    const x = (0.22 + i * 0.068) * w;
    if (i === 0) ctx.moveTo(x, y * h);
    else ctx.lineTo(x, y * h);
  });
  ctx.stroke();
  box(0.69, 0.18, 0.27, 0.19, '#0d9488');
  box(0.69, 0.41, 0.27, 0.19, '#6366f1');
  box(0.72, 0.23, 0.12, 0.035, '#99f6e4', 0.006);
  box(0.72, 0.46, 0.12, 0.035, '#c7d2fe', 0.006);
  for (let i = 0; i < 3; i += 1) {
    box(0.19, 0.65 + i * 0.1, 0.77, 0.075, '#16223c', 0.01);
    box(0.21, 0.672 + i * 0.1, 0.03, 0.03, ['#f59e0b', '#fb7185', '#2dd4bf'][i], 0.006);
    box(0.26, 0.675 + i * 0.1, 0.24, 0.024, '#334866', 0.005);
    box(0.84, 0.675 + i * 0.1, 0.09, 0.024, '#4d648a', 0.005);
  }
}

function synthwave(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.66);
  sky.addColorStop(0, '#4c1d95');
  sky.addColorStop(0.6, '#c026d3');
  sky.addColorStop(1, '#fb7185');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.45, h * 0.22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e1065';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.62);
  [0.44, 0.58, 0.36, 0.56, 0.42, 0.6, 0.38, 0.58].forEach((y, i) => ctx.lineTo(((i + 0.5) * w) / 8, h * y));
  ctx.lineTo(w, h * 0.62);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.fill();
  ctx.fillStyle = '#1a0b3b';
  ctx.fillRect(0, h * 0.64, w, h * 0.36);
  ctx.strokeStyle = '#f0abfc';
  ctx.lineWidth = h * 0.005;
  for (let i = -10; i <= 10; i += 1) {
    ctx.beginPath();
    ctx.moveTo(w * (0.5 + i * 0.035), h * 0.64);
    ctx.lineTo(w * (0.5 + i * 0.16), h);
    ctx.stroke();
  }
  for (let i = 0; i < 7; i += 1) {
    const y = h * (0.64 + 0.36 * (i / 7) ** 1.7);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

const KEY_ROWS = 5;
const KEY_COLUMNS = 14;

function keyboard(width: number, depth: number, material: MeshStandardMaterial): InstancedMesh {
  const pitchX = width / KEY_COLUMNS;
  const pitchZ = depth / KEY_ROWS;
  const key: BufferGeometry = roundedBox(pitchX * 0.84, 0.022, pitchZ * 0.82, 0.009, 2);
  // The space bar replaces five keys of the last row.
  const spaceFrom = 4;
  const spaceKeys = 5;
  const count = KEY_ROWS * KEY_COLUMNS - spaceKeys + 1;
  const keys = new InstancedMesh(key, material, count);
  const matrix = new Matrix4();
  let index = 0;
  for (let row = 0; row < KEY_ROWS; row += 1) {
    for (let column = 0; column < KEY_COLUMNS; column += 1) {
      const space = row === KEY_ROWS - 1 && column >= spaceFrom && column < spaceFrom + spaceKeys;
      if (space && column > spaceFrom) continue;
      const centre = space ? spaceFrom + (spaceKeys - 1) / 2 : column;
      matrix.makeScale(space ? (spaceKeys - 0.16) / 0.84 : 1, 1, 1);
      matrix.setPosition((centre - (KEY_COLUMNS - 1) / 2) * pitchX, 0, (row - (KEY_ROWS - 1) / 2) * pitchZ);
      keys.setMatrixAt(index, matrix);
      index += 1;
    }
  }
  return keys;
}

const LEGENDS = [
  ['esc', '1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '=', '⌫'],
  ['tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[', ']', '\\'],
  ['caps', 'A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';', "'", '#', '↵'],
  ['⇧', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/', '⇧', '↑', 'end'],
  ['fn', 'ctrl', 'win', 'alt', '', '', '', '', '', 'alt', 'ctrl', '←', '↓', '→'],
];

/** All the letters in one transparent sheet just above the keys. */
function legendSheet(width: number, depth: number, color: string) {
  const map = drawTexture(1400, Math.round((1400 * depth) / width), (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    LEGENDS.forEach((row, y) =>
      row.forEach((text, x) => {
        ctx.font = `500 ${text.length > 1 ? 19 : 32}px 'Onest Variable', system-ui, sans-serif`;
        ctx.fillText(text, ((x + 0.5) * w) / KEY_COLUMNS, ((y + 0.5) * h) / KEY_ROWS);
      }),
    );
  });
  const sheet = mesh(
    face(width, depth, 0.001),
    new MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    [0, 0.0125, 0],
    [-Math.PI / 2, 0, 0],
  );
  sheet.castShadow = false;
  return sheet;
}

function buildLaptop(design: LaptopDesign): ProductModel {
  const { width: w, depth: d, base: t, radius: r } = design;
  const lidThickness = t * 0.55;
  const root = new Group();
  const machine = new Group();
  root.add(machine);
  const body = aluminium(design.body, design.roughness, 7);

  // Base: a slab lying on its back, so its "height" runs along z.
  machine.add(mesh(slab(w, d, t, r, Math.min(0.03, t * 0.3)), body, [0, 0, 0], [-Math.PI / 2, 0, 0]));
  const top = t / 2;
  const keyWidth = w * 0.86;
  const keyDepth = d * 0.46;
  const keyZ = -d * 0.16;
  // Dark well under the keys.
  let light: MeshStandardMaterial | null = null;
  const well = face(keyWidth + 0.05, keyDepth + 0.05, 0.03);
  if (design.backlight) {
    const colors = design.backlight;
    light = glow(
      '#ffffff',
      drawTexture(256, 32, (ctx, cw, ch) => {
        const gradient = ctx.createLinearGradient(0, 0, cw, 0);
        colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color));
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, cw, ch);
      }),
    );
    machine.add(mesh(well, light, [0, top + 0.002, keyZ], [-Math.PI / 2, 0, 0]));
  } else {
    machine.add(
      mesh(
        well,
        plastic(new Color(design.keys).multiplyScalar(0.55), 0.7),
        [0, top + 0.002, keyZ],
        [-Math.PI / 2, 0, 0],
      ),
    );
  }
  const keys = keyboard(keyWidth, keyDepth, matt(design.keys, 1));
  keys.castShadow = true;
  keys.receiveShadow = true;
  keys.position.set(0, top + 0.01, keyZ);
  keys.add(legendSheet(keyWidth, keyDepth, design.legends));
  machine.add(keys);
  // Speaker grilles beside the keys, ports on both sides.
  const grille = metal(design.body, 0.5);
  grille.map = tiled(holeTexture('#ffffff', '#101114', 0.2), 3, 34);
  const port = plastic('#08090b', 0.6);
  for (const side of [-1, 1]) {
    machine.add(
      mesh(
        face(w * 0.032, keyDepth, 0.008),
        grille,
        [side * (keyWidth / 2 + w * 0.042), top + 0.0025, keyZ],
        [-Math.PI / 2, 0, 0],
      ),
    );
    for (const z of [-0.36, -0.24, side === 1 ? -0.1 : -0.12]) {
      machine.add(
        mesh(slab(0.085, t * 0.34, 0.004, 0.012, 0), port, [side * (w / 2 + 0.0005), 0, z * d], [0, Math.PI / 2, 0]),
      );
    }
  }
  machine.add(
    mesh(
      face(w * 0.36, d * 0.27, 0.03),
      metal(new Color(design.body).multiplyScalar(0.8), design.roughness - 0.06),
      [0, top + 0.003, d * 0.29],
      [-Math.PI / 2, 0, 0],
    ),
  );
  // Rubber feet and the hinge.
  machine.add(
    mesh(
      new CylinderGeometry(t * 0.42, t * 0.42, w * 0.72, 24),
      metal('#1f2937', 0.45),
      [0, top - 0.004, -d / 2 + 0.03],
      [0, 0, Math.PI / 2],
    ),
  );

  // Lid: pivots around the hinge. At angle 0 it lies on the keyboard, facing down.
  const lid = new Group();
  lid.position.set(0, top + 0.006, -d / 2 + 0.03);
  const panel = new Group();
  panel.position.set(0, lidThickness / 2, d / 2 - 0.03);
  lid.add(panel);
  panel.add(
    mesh(slab(w, d, lidThickness, r, Math.min(0.018, lidThickness * 0.3)), body, [0, 0, 0], [-Math.PI / 2, 0, 0]),
  );
  const inside = -lidThickness / 2 - 0.002;
  panel.add(mesh(face(w - 0.05, d - 0.05, r * 0.8), gloss(design.bezel, 0.2), [0, inside, 0], [Math.PI / 2, 0, 0]));
  const screenWidth = w - 0.14;
  const screenHeight = d - 0.17;
  const display = screen(drawTexture(1536, Math.round((1536 * screenHeight) / screenWidth), design.picture));
  panel.add(mesh(face(screenWidth, screenHeight, 0.025), display, [0, inside - 0.002, -0.02], [Math.PI / 2, 0, 0]));
  // Mark on the lid.
  panel.add(
    mesh(face(0.24, 0.05, 0.025), metal('#f1f5f9', 0.18), [0, lidThickness / 2 + 0.002, 0], [-Math.PI / 2, 0, 0]),
  );
  machine.add(lid);

  const openAngle = 1.92;
  const openHeight = Math.sin(Math.PI - openAngle) * d;
  // Centre the open laptop on the origin.
  machine.position.set(0, -openHeight / 2 + 0.02, 0.24);

  return {
    root,
    pose: { yaw: design.yaw, pitch: 0, roll: 0 },
    action: 'open',
    floor: machine.position.y - t / 2,
    hover: 0,
    setPower(power) {
      lid.rotation.x = -lerp(0, openAngle, smoothstep(0, 1, power));
      const lit = smoothstep(0.45, 0.95, power);
      display.emissiveIntensity = lerp(0.01, 1, lit);
      if (light) light.emissiveIntensity = lit;
    },
  };
}

export const vega14 = () =>
  buildLaptop({
    width: 1.98,
    depth: 1.32,
    base: 0.075,
    radius: 0.09,
    body: '#d3d4d6',
    roughness: 0.36,
    bezel: '#0c0d0f',
    keys: '#1c1d20',
    legends: '#c9ccd1',
    picture: hills,
    yaw: -0.46,
  });

export const vegaPro16 = () =>
  buildLaptop({
    width: 2.14,
    depth: 1.44,
    base: 0.085,
    radius: 0.09,
    body: '#6f7378',
    roughness: 0.36,
    bezel: '#08090b',
    keys: '#15161a',
    legends: '#c9ccd1',
    picture: dashboard,
    yaw: 0.48,
  });

export const orion15 = () =>
  buildLaptop({
    width: 2.12,
    depth: 1.4,
    base: 0.13,
    radius: 0.05,
    body: '#2d2f34',
    roughness: 0.42,
    bezel: '#060708',
    keys: '#0e0f12',
    legends: '#ffd7f4',
    backlight: ['#fb7185', '#c026d3', '#6366f1', '#22d3ee'],
    picture: synthwave,
    yaw: -0.5,
  });
