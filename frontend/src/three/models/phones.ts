import { CylinderGeometry, Group, SphereGeometry, TorusGeometry, type Texture } from 'three';
import {
  aluminium,
  drawTexture,
  face,
  gloss,
  glow,
  lerp,
  mesh,
  metal,
  plastic,
  roundedBox,
  screen,
  slab,
  type ModelPose,
  type ProductModel,
} from './kit';

interface PhoneDesign {
  width: number;
  height: number;
  depth: number;
  radius: number;
  frame: string;
  back: string;
  wallpaper: (ctx: OffscreenCanvasRenderingContext2D, width: number, height: number) => void;
  cutout: 'hole' | 'pill';
  /** Lens centres on the camera island, in island units (-1..1). */
  lenses: readonly (readonly [number, number])[];
  island: { width: number; height: number; color: string };
  pose: ModelPose;
}

function clock(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number, color: string) {
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.font = `600 ${w * 0.23}px 'Onest Variable', system-ui, sans-serif`;
  ctx.fillText('12:30', w / 2, h * 0.24);
  // Dock.
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.roundRect(w * 0.34, h * 0.957, w * 0.32, h * 0.008, h * 0.004);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function waves(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, w * 0.4, h);
  sky.addColorStop(0, '#4338ca');
  sky.addColorStop(0.5, '#7c3aed');
  sky.addColorStop(1, '#c084fc');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  const layers = [
    ['rgb(129 140 248 / 0.55)', 0.42, 0.075],
    ['rgb(167 139 250 / 0.75)', 0.56, -0.07],
    ['rgb(216 180 254 / 0.85)', 0.7, 0.06],
    ['rgb(245 208 254 / 0.9)', 0.84, -0.045],
  ] as const;
  for (const [color, y, swing] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h * (y + swing));
    ctx.bezierCurveTo(w * 0.35, h * (y - swing * 1.6), w * 0.6, h * (y + swing * 1.8), w, h * (y - swing));
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  }
  clock(ctx, w, h, '#ffffff');
}

function sunset(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  sky.addColorStop(0, '#f472b6');
  sky.addColorStop(0.6, '#fb923c');
  sky.addColorStop(1, '#fdba74');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.5, w * 0.21, 0, Math.PI * 2);
  ctx.fill();
  const hills = [
    ['#c65a9d', 0.55],
    ['#8b3f97', 0.66],
    ['#5b2a86', 0.79],
  ] as const;
  hills.forEach(([color, y], i) => {
    const bend = i % 2 ? 0.05 : -0.05;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, h * y);
    ctx.bezierCurveTo(w * 0.3, h * (y + bend), w * 0.65, h * (y - bend), w, h * (y + bend * 0.4));
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.fill();
  });
  clock(ctx, w, h, '#ffffff');
}

/** Lock screen with a lens-like ring, shown by the Pro model. */
function aperture(ctx: OffscreenCanvasRenderingContext2D, w: number, h: number) {
  const ground = ctx.createLinearGradient(0, 0, w, h);
  ground.addColorStop(0, '#0f172a');
  ground.addColorStop(1, '#1e3a5f');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, w, h);
  const colors = ['#38bdf8', '#818cf8', '#c084fc', '#f472b6', '#fbbf24', '#34d399'];
  ctx.lineWidth = w * 0.045;
  ctx.lineCap = 'round';
  colors.forEach((color, i) => {
    const start = (i / colors.length) * Math.PI * 2;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.58, w * (0.2 + i * 0.045), start, start + Math.PI * 1.15);
    ctx.stroke();
  });
  clock(ctx, w, h, '#e2e8f0');
}

function buildPhone(design: PhoneDesign): ProductModel {
  const { width: w, height: h, depth: d, radius: r } = design;
  const root = new Group();
  const frame = aluminium(design.frame, 0.24, 5);

  root.add(mesh(slab(w, h, d, r, 0.03), frame));

  // Back glass, then the camera island on it (seen from behind, so x is mirrored).
  root.add(
    mesh(slab(w - 0.05, h - 0.05, 0.02, r - 0.02, 0.008), gloss(design.back, 0.36, 0.3), [0, 0, -d / 2 - 0.002]),
  );
  const { island } = design;
  const islandX = w / 2 - island.width / 2 - 0.075;
  const islandY = h / 2 - island.height / 2 - 0.075;
  const back = new Group();
  back.position.set(islandX, islandY, -d / 2 - 0.02);
  back.rotation.y = Math.PI;
  back.add(mesh(slab(island.width, island.height, 0.045, 0.11, 0.014), gloss(island.color, 0.3, 0.35), [0, 0, 0.012]));
  const ring = metal('#b9b9b8', 0.18);
  const glass = gloss('#07080b', 0.1);
  const pupil = gloss('#1b1f45', 0.08, 0.5);
  const lens = Math.min(island.width, island.height) * (design.lenses.length > 2 ? 0.192 : 0.34);
  for (const [lx, ly] of design.lenses) {
    const x = (lx * island.width) / 2;
    const y = (ly * island.height) / 2;
    back.add(mesh(new CylinderGeometry(lens, lens, 0.06, 40), ring, [x, y, 0.05], [Math.PI / 2, 0, 0]));
    back.add(
      mesh(new CylinderGeometry(lens * 0.84, lens * 0.84, 0.064, 40), glass, [x, y, 0.051], [Math.PI / 2, 0, 0]),
    );
    const bead = mesh(new SphereGeometry(lens * 0.46, 24, 16), pupil, [x, y, 0.066]);
    bead.scale.z = 0.35;
    back.add(bead);
  }
  if (design.lenses.length > 2) {
    // Flash in the free corner.
    const flash = glow('#ffe08a');
    flash.emissiveIntensity = 0.85;
    back.add(
      mesh(
        new CylinderGeometry(lens * 0.42, lens * 0.42, 0.02, 24),
        flash,
        [island.width * 0.235, -island.height * 0.235, 0.042],
        [Math.PI / 2, 0, 0],
      ),
    );
  }
  root.add(back);

  // Front: a black bezel under the display, so the edge stays thin and even.
  const picture: Texture = drawTexture(768, Math.round((768 * h) / w), design.wallpaper);
  const display = screen(picture);
  root.add(mesh(slab(w - 0.035, h - 0.035, 0.016, r - 0.015, 0.006), gloss('#06080f', 0.2), [0, 0, d / 2]));
  root.add(mesh(face(w - 0.1, h - 0.1, r - 0.045), display, [0, 0, d / 2 + 0.009]));
  const cutout = gloss('#020308', 0.15);
  if (design.cutout === 'hole') {
    root.add(
      mesh(
        new CylinderGeometry(0.032, 0.032, 0.004, 28),
        cutout,
        [0, h / 2 - 0.13, d / 2 + 0.011],
        [Math.PI / 2, 0, 0],
      ),
    );
  } else {
    root.add(mesh(face(0.24, 0.062, 0.031), cutout, [0, h / 2 - 0.125, d / 2 + 0.011]));
  }

  // Antenna lines in the frame.
  const line = plastic(design.frame, 0.7);
  for (const y of [h / 2 - 0.27, -h / 2 + 0.27]) {
    for (const side of [-1, 1]) root.add(mesh(roundedBox(0.004, 0.014, d * 0.9, 0.001, 1), line, [side * (w / 2), y, 0]));
  }
  // Side buttons.
  root.add(mesh(roundedBox(0.03, 0.2, 0.045, 0.012, 3), frame, [w / 2 + 0.004, h * 0.12, 0]));
  root.add(mesh(roundedBox(0.03, 0.32, 0.045, 0.012, 3), frame, [-w / 2 - 0.004, h * 0.2, 0]));
  // Charging port.
  root.add(mesh(new TorusGeometry(0.035, 0.008, 8, 20), metal('#0b1020', 0.5), [0, -h / 2, 0], [Math.PI / 2, 0, 0]));

  return {
    root,
    pose: design.pose,
    action: 'screen',
    floor: -h / 2,
    hover: 0.1,
    setPower(power) {
      display.emissiveIntensity = lerp(0.02, 1, power);
    },
  };
}

export const novaX = () =>
  buildPhone({
    width: 0.98,
    height: 2.06,
    depth: 0.1,
    radius: 0.17,
    frame: '#3b3486',
    back: '#4338ca',
    wallpaper: waves,
    cutout: 'hole',
    island: { width: 0.27, height: 0.56, color: '#312e81' },
    lenses: [
      [0, 0.46],
      [0, -0.46],
    ],
    pose: { yaw: -0.52, pitch: 0, roll: -0.1 },
  });

export const novaXPro = () =>
  buildPhone({
    width: 1.02,
    height: 2.12,
    depth: 0.105,
    radius: 0.17,
    frame: '#a9a7a2',
    back: '#3c3d40',
    wallpaper: aperture,
    cutout: 'hole',
    island: { width: 0.56, height: 0.56, color: '#232427' },
    lenses: [
      [-0.47, 0.47],
      [0.47, 0.47],
      [-0.47, -0.47],
    ],
    pose: { yaw: Math.PI + 0.55, pitch: 0, roll: 0.09 },
  });

export const lumenS = () =>
  buildPhone({
    width: 0.9,
    height: 1.84,
    depth: 0.105,
    radius: 0.19,
    frame: '#a78bfa',
    back: '#c4b5fd',
    wallpaper: sunset,
    cutout: 'pill',
    island: { width: 0.26, height: 0.26, color: '#8b5cf6' },
    lenses: [[0, 0]],
    pose: { yaw: 0.5, pitch: 0, roll: 0.09 },
  });
