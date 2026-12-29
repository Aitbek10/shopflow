import {
  Color,
  CylinderGeometry,
  Group,
  LatheGeometry,
  MathUtils,
  MeshBasicMaterial,
  Path,
  PlaneGeometry,
  RepeatWrapping,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import { asEffect } from '../ground';
import {
  drawTexture,
  extrude,
  gloss,
  glow,
  holeTexture,
  lerp,
  mesh,
  metal,
  plastic,
  roundedRect,
  slab,
  smoothstep,
  tiled,
  type ProductModel,
} from './kit';

/** Colour bulb: the light slowly walks through the palette while it is on. */
export function lumiE27(): ProductModel {
  const root = new Group();
  const lamp = new Group();
  root.add(lamp);

  // Classic pear shape: most of a sphere, then a soft neck down to the socket.
  const centre = 0.36;
  const radius = 0.66;
  const outline: Vector2[] = [];
  const last = -0.62;
  for (let i = 0; i <= 40; i += 1) {
    const angle = lerp(Math.PI / 2, last, i / 40);
    outline.push(new Vector2(Math.max(0, Math.cos(angle) * radius), centre + Math.sin(angle) * radius));
  }
  const from = outline[outline.length - 1];
  const neck = new Vector2(0.3, -0.52);
  const control = new Vector2(from.x - 0.2, from.y - 0.26);
  for (let i = 1; i <= 16; i += 1) {
    const t = i / 16;
    outline.push(
      new Vector2(
        (1 - t) ** 2 * from.x + 2 * (1 - t) * t * control.x + t ** 2 * neck.x,
        (1 - t) ** 2 * from.y + 2 * (1 - t) * t * control.y + t ** 2 * neck.y,
      ),
    );
  }
  // The glow is a vertical gradient of three neighbouring colours that moves along the palette.
  const palette = ['#ffd45e', '#ff9d7a', '#f47fb6', '#bd8cfb', '#7f8ff8', '#4cc0f5', '#3fd6c0'].map(
    (c) => new Color(c),
  );
  const shade = (position: number) => {
    const at = MathUtils.euclideanModulo(position, palette.length);
    const first = Math.floor(at);
    return palette[first].clone().lerp(palette[(first + 1) % palette.length], at - first);
  };
  const light = drawTexture(4, 128, () => undefined);
  const lightCanvas = light.image as HTMLCanvasElement;
  const paintLight = (position: number) => {
    const ctx = lightCanvas.getContext('2d');
    if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, lightCanvas.height, 0, 0);
    gradient.addColorStop(0, `#${shade(position).lerp(new Color('#ffffff'), 0.55).getHexString()}`);
    gradient.addColorStop(0.3, `#${shade(position).getHexString()}`);
    gradient.addColorStop(0.62, `#${shade(position + 1).getHexString()}`);
    gradient.addColorStop(1, `#${shade(position + 3).getHexString()}`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, lightCanvas.width, lightCanvas.height);
    light.needsUpdate = true;
  };
  paintLight(0);
  const bulb = gloss('#8f8a86', 0.3);
  bulb.emissive = new Color('#ffffff');
  bulb.emissiveMap = light;
  outline.reverse();
  lamp.add(mesh(new LatheGeometry(outline, 72), bulb));

  // White collar, then the threaded E27 cap.
  const collar = [
    [0.0, -0.5],
    [0.315, -0.5],
    [0.325, -0.53],
    [0.3, -0.64],
    [0.27, -0.68],
    [0, -0.68],
  ].map(([x, y]) => new Vector2(x, y));
  lamp.add(mesh(new LatheGeometry(collar.reverse(), 56), plastic('#e8ecf2', 0.45)));
  const thread: Vector2[] = [];
  for (let i = 0; i <= 60; i += 1) {
    const t = i / 60;
    thread.push(new Vector2(0.236 + Math.cos(t * Math.PI * 2 * 4) * 0.016, lerp(-1.02, -0.67, t)));
  }
  lamp.add(mesh(new LatheGeometry(thread, 48), metal('#b9c4d3', 0.26)));
  lamp.add(mesh(new CylinderGeometry(0.236, 0.12, 0.08, 40), plastic('#1f2937', 0.6), [0, -1.06, 0]));
  lamp.add(mesh(new CylinderGeometry(0.1, 0.085, 0.03, 32), metal('#d6b25e', 0.3), [0, -1.112, 0]));

  // Halo behind the bulb; it always faces the camera because the lamp turns inside `root`.
  const halo = new MeshBasicMaterial({
    map: drawTexture(256, 256, (ctx, w, h) => {
      const gradient = ctx.createRadialGradient(w / 2, h / 2, w * 0.1, w / 2, h / 2, w / 2);
      gradient.addColorStop(0, 'rgb(255 255 255 / 0.85)');
      gradient.addColorStop(0.45, 'rgb(255 255 255 / 0.28)');
      gradient.addColorStop(1, 'rgb(255 255 255 / 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
    }),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const glowPlane = asEffect(mesh(new PlaneGeometry(2.7, 2.7), halo, [0, centre, 0]));
  glowPlane.castShadow = false;
  glowPlane.renderOrder = -1;
  glowPlane.onBeforeRender = (_renderer, _scene, camera) => {
    glowPlane.quaternion.copy(root.getWorldQuaternion(glowPlane.quaternion).invert().multiply(camera.quaternion));
    glowPlane.updateMatrixWorld();
  };
  lamp.add(glowPlane);
  lamp.position.y = 0.06;

  const white = new Color('#f4f3f0');
  const dim = new Color('#6b6763');
  let painted = 0;
  halo.color.copy(shade(0.2));

  return {
    root,
    pose: { yaw: 0.3, pitch: 0, roll: -0.16 },
    action: 'power',
    floor: -1.12,
    hover: 0.1,
    setPower(power) {
      // The glass is milky white when off and takes the colour of the light when on.
      const on = smoothstep(0, 1, power);
      bulb.color.copy(white).lerp(dim, on);
      bulb.emissiveIntensity = on;
      halo.opacity = 0.62 * on;
    },
    tick(seconds) {
      // Repainting a few pixels ten times a second is enough: the colours change slowly.
      if (Math.abs(seconds - painted) < 0.1) return;
      painted = seconds;
      const position = seconds * 0.22;
      paintLight(position);
      halo.color.copy(shade(position + 0.2));
    },
  };
}

/** Voice assistant: a fabric cylinder with a light ring that runs around the top. */
export function domoVoice(): ProductModel {
  const root = new Group();
  const h = 1.5;
  const r = 0.56;
  const side: Vector2[] = [];
  // Rounded bottom edge, straight wall, rounded top edge.
  for (let i = 0; i <= 8; i += 1) {
    const a = lerp(-Math.PI / 2, 0, i / 8);
    side.push(new Vector2(r - 0.07 + Math.cos(a) * 0.07, -h / 2 + 0.07 + Math.sin(a) * 0.07));
  }
  for (let i = 1; i <= 10; i += 1) side.push(new Vector2(r, lerp(-h / 2 + 0.07, h / 2 - 0.05, i / 10)));
  side.push(new Vector2(r - 0.02, h / 2));
  const weave = tiled(holeTexture('#d8d6d2', '#77756f', 0.27), 46, 19);
  const cloth = plastic('#ffffff', 0.9);
  cloth.map = weave;
  cloth.bumpMap = weave;
  cloth.bumpScale = 1.2;
  root.add(mesh(new LatheGeometry(side, 80), cloth));
  root.add(mesh(new CylinderGeometry(r - 0.06, r - 0.08, 0.05, 56), plastic('#4d4e52', 0.8), [0, -h / 2 + 0.005, 0]));

  const lidShell = gloss('#ffffff', 0.32);
  const cap = [
    [0, h / 2 + 0.028],
    [0.3, h / 2 + 0.03],
    [0.47, h / 2 + 0.034],
    [0.535, h / 2 + 0.02],
    [0.548, h / 2 - 0.02],
  ].map(([x, y]) => new Vector2(x, y));
  root.add(mesh(new LatheGeometry(cap.reverse(), 72), lidShell));

  const sweep = drawTexture(512, 4, (ctx, w, ch) => {
    const gradient = ctx.createLinearGradient(0, 0, w, 0);
    gradient.addColorStop(0, '#0ea5e9');
    gradient.addColorStop(0.3, '#2dd4bf');
    gradient.addColorStop(0.55, '#99f6e4');
    gradient.addColorStop(0.8, '#2dd4bf');
    gradient.addColorStop(1, '#0ea5e9');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, ch);
  });
  sweep.wrapS = RepeatWrapping;
  const ring = glow('#2dd4bf', sweep);
  root.add(mesh(new TorusGeometry(0.42, 0.024, 16, 96), ring, [0, h / 2 + 0.034, 0], [Math.PI / 2, 0, 0]));
  const button = plastic('#94a3b8', 0.6);
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    root.add(
      mesh(new CylinderGeometry(0.034, 0.034, 0.012, 24), button, [
        Math.cos(a) * 0.2,
        h / 2 + 0.032,
        Math.sin(a) * 0.2,
      ]),
    );
  }

  return {
    root,
    pose: { yaw: 0.35, pitch: 0, roll: 0 },
    action: 'power',
    floor: -h / 2,
    hover: 0,
    setPower(power) {
      ring.emissiveIntensity = lerp(0.03, 1.15, power);
    },
    tick(seconds) {
      sweep.offset.x = -(seconds * 0.22) % 1;
    },
  };
}

/** Smart socket: the round well is a real hole in the front plate. */
export function plugWifi(): ProductModel {
  const root = new Group();
  const white = gloss('#f8fafc', 0.4);
  const w = 1.24;
  const h = 1.62;
  const well = 0.43;

  root.add(mesh(slab(w, h, 0.3, 0.3, 0.05), white, [0, 0, -0.13]));
  const plate = roundedRect(w, h, 0.3);
  const hole = new Path();
  hole.absarc(0, 0.06, well, 0, Math.PI * 2, true);
  plate.holes.push(hole);
  root.add(mesh(extrude(plate, 0.2, 0.035, 48), white, [0, 0, 0.1]));

  const floorOfWell = plastic('#e3e8f0', 0.6);
  root.add(
    mesh(new CylinderGeometry(well + 0.02, well + 0.02, 0.02, 56), floorOfWell, [0, 0.06, 0.03], [Math.PI / 2, 0, 0]),
  );
  const pinHole = plastic('#1b2433', 0.9);
  for (const x of [-0.16, 0.16]) {
    root.add(mesh(new CylinderGeometry(0.056, 0.056, 0.02, 28), pinHole, [x, 0.06, 0.034], [Math.PI / 2, 0, 0]));
  }
  // Earth contacts at the top and bottom of the well.
  const brass = metal('#c9d2de', 0.25);
  for (const y of [0.06 + well - 0.03, 0.06 - well + 0.03]) {
    root.add(mesh(slab(0.15, 0.045, 0.12, 0.02, 0.008), brass, [0, y, 0.09]));
  }

  const led = glow('#10b981');
  const ledRing = plastic('#d5f5e6', 0.5);
  root.add(
    mesh(new CylinderGeometry(0.078, 0.078, 0.016, 32), ledRing, [w * 0.29, -h * 0.36, 0.2], [Math.PI / 2, 0, 0]),
  );
  root.add(mesh(new CylinderGeometry(0.046, 0.046, 0.022, 32), led, [w * 0.29, -h * 0.36, 0.2], [Math.PI / 2, 0, 0]));

  // The round plug on the back.
  root.add(mesh(new CylinderGeometry(0.42, 0.42, 0.24, 56), white, [0, 0.06, -0.38], [Math.PI / 2, 0, 0]));
  for (const x of [-0.17, 0.17]) {
    root.add(mesh(new CylinderGeometry(0.045, 0.045, 0.34, 24), brass, [x, 0.06, -0.64], [Math.PI / 2, 0, 0]));
    root.add(mesh(new SphereGeometry(0.045, 20, 12), brass, [x, 0.06, -0.81]));
  }

  return {
    root,
    pose: { yaw: -0.5, pitch: 0, roll: 0 },
    action: 'power',
    floor: -h / 2,
    hover: 0.1,
    setPower(power) {
      led.emissiveIntensity = lerp(0.03, 1.3, power);
    },
  };
}
