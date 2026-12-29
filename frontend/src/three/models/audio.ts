import {
  CapsuleGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  MeshPhysicalMaterial,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Material,
} from 'three';
import {
  aluminium,
  cutRoundedBox,
  drawTexture,
  face,
  gloss,
  glow,
  holeTexture,
  leather,
  lerp,
  matt,
  mesh,
  metal,
  plastic,
  roundedBox,
  smoothstep,
  tiled,
  type ProductModel,
} from './kit';

/** Smooth outline through a few points (from the top down), turned around the y axis. */
function turned(points: readonly (readonly [number, number])[], segments = 72): LatheGeometry {
  const curve = new CatmullRomCurve3(
    points.map(([x, y]) => new Vector3(x, y, 0)),
    false,
    'centripetal',
  );
  // The surface faces outwards when the outline runs upwards.
  const outline = curve.getPoints(56).map((p) => new Vector2(Math.max(0, p.x), p.y));
  return new LatheGeometry(outline.reverse(), segments);
}

/** What is inside a cup, from the ear outwards: driver, battery, circuit board. */
function cupInside() {
  const driver = new Group();
  const copper = metal('#d08a55', 0.28);
  const frame = matt('#23262b');
  driver.add(mesh(new TorusGeometry(0.25, 0.022, 14, 72), frame, [0, 0, 0], [Math.PI / 2, 0, 0]));
  driver.add(mesh(new CylinderGeometry(0.25, 0.21, 0.05, 72, 1, true), frame, [0, 0.02, 0]));
  // The membrane faces the ear (-y): a soft ring, a cone and a dome.
  const membrane = new MeshPhysicalMaterial({
    color: '#c9cdd2',
    roughness: 0.32,
    metalness: 0.35,
    clearcoat: 0.7,
    clearcoatRoughness: 0.15,
    side: DoubleSide,
  });
  const cone = turned([
    [0, -0.028],
    [0.05, -0.024],
    [0.085, -0.002],
    [0.1, 0.006],
    [0.15, -0.012],
    [0.2, -0.03],
    [0.235, -0.012],
  ]);
  driver.add(mesh(cone, membrane));
  driver.add(mesh(new CylinderGeometry(0.105, 0.105, 0.052, 56), copper, [0, 0.045, 0]));
  for (let i = 0; i < 7; i += 1) {
    driver.add(mesh(new TorusGeometry(0.1065, 0.0034, 6, 56), copper, [0, 0.024 + i * 0.007, 0], [Math.PI / 2, 0, 0]));
  }
  driver.add(mesh(new CylinderGeometry(0.15, 0.15, 0.03, 56), metal('#b8bdc4', 0.24), [0, 0.086, 0]));
  driver.add(mesh(new CylinderGeometry(0.12, 0.12, 0.03, 56), metal('#8b9097', 0.32), [0, 0.112, 0]));

  const battery = new Group();
  battery.add(mesh(roundedBox(0.34, 0.07, 0.25, 0.022, 5), gloss('#2c5fa8', 0.42)));
  battery.add(mesh(roundedBox(0.345, 0.03, 0.05, 0.01, 3), matt('#d7a92c'), [0, 0, -0.115]));
  for (const [x, color] of [
    [-0.03, '#c0392b'],
    [0.03, '#1b1d20'],
  ] as const) {
    const wire = new CatmullRomCurve3([
      new Vector3(x, 0, -0.14),
      new Vector3(x * 1.4, 0.035, -0.18),
      new Vector3(x * 1.2, 0.09, -0.16),
    ]);
    battery.add(mesh(new TubeGeometry(wire, 16, 0.007, 8), plastic(color, 0.45)));
  }

  const board = new Group();
  const print = drawTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#0d5a41';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1b8a64';
    ctx.lineWidth = 3;
    for (let i = 0; i < 26; i += 1) {
      const from = (i / 26) * Math.PI * 2;
      const [x, y] = [w / 2 + Math.cos(from) * 92, h / 2 + Math.sin(from) * 92];
      const [u, v] = [w / 2 + Math.cos(from) * (150 + (i % 4) * 20), h / 2 + Math.sin(from) * (150 + (i % 3) * 22)];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(u, v);
      ctx.lineTo(u + (i % 2 ? 22 : -22), v + 14);
      ctx.stroke();
      ctx.fillStyle = '#d9b65a';
      ctx.beginPath();
      ctx.arc(u + (i % 2 ? 22 : -22), v + 14, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  const green = plastic('#ffffff', 0.4);
  green.map = print;
  const edge = plastic('#0b4a36', 0.5);
  board.add(mesh(new CylinderGeometry(0.255, 0.255, 0.018, 64), edge));
  for (const side of [1, -1]) {
    board.add(mesh(new CircleGeometry(0.253, 64), green, [0, side * 0.0095, 0], [side * -(Math.PI / 2), 0, 0]));
  }
  const chip = plastic('#17191c', 0.48);
  const tin = metal('#c4c9cf', 0.3);
  const parts: [number, number, number, number, number, Material][] = [
    [0, 0, 0.12, 0.022, 0.12, chip],
    [-0.13, 0.08, 0.06, 0.016, 0.05, chip],
    [0.13, 0.09, 0.075, 0.02, 0.055, tin],
    [0.14, -0.07, 0.05, 0.014, 0.05, chip],
    [-0.12, -0.09, 0.03, 0.02, 0.02, tin],
    [-0.07, -0.13, 0.03, 0.02, 0.02, tin],
    [0.03, -0.15, 0.09, 0.03, 0.05, tin],
    [0.02, 0.15, 0.024, 0.014, 0.04, chip],
    [-0.04, 0.15, 0.024, 0.014, 0.04, chip],
  ];
  for (const [x, z, w, h, d, material] of parts) {
    board.add(mesh(roundedBox(w, h, d, 0.004, 2), material, [x, 0.01 + h / 2, z]));
  }
  return { driver, battery, board };
}

export interface HeadphonesOptions {
  /** Builds the right cup with its insides, so that explode() can take it apart. */
  apart?: boolean;
}

/** How far each part of the right cup travels along its axis when it is taken apart. */
export const CUP_SPREAD = { cushion: -0.24, driver: 0.2, battery: 0.6, board: 0.98, shell: 1.42 } as const;

/** Headphones: the cups swing in when folded; the right one can be taken apart. */
export function bassline700({ apart = false }: HeadphonesOptions = {}): ProductModel {
  const root = new Group();
  const shell = matt('#24272c');
  const inner = plastic('#101113', 0.9);
  const steel = aluminium('#c3c6ca', 0.26, 5);
  const accent = glow('#ffd2a1');
  const span = 0.74;
  const bandY = 0.2;

  // Headband: a spring-steel arc between a soft-touch cover and a leather pad.
  const band = mesh(new TorusGeometry(span, 0.034, 20, 96, Math.PI), shell, [0, bandY, 0]);
  band.scale.z = 3.6;
  const spring = mesh(new TorusGeometry(span - 0.03, 0.02, 12, 96, Math.PI), steel, [0, bandY, 0]);
  spring.scale.z = 5.2;
  const cover = leather('#2a2320', 14, 4);
  const pad = mesh(
    new TorusGeometry(span - 0.078, 0.05, 22, 90, Math.PI * 0.72),
    cover,
    [0, bandY, 0],
    [0, 0, Math.PI * 0.14],
  );
  pad.scale.z = 2.3;
  root.add(band, spring, pad);
  // Rounded ends: a torus arc is an open tube.
  for (const side of [-1, 1]) {
    const bandEnd = mesh(new SphereGeometry(0.034, 24, 16), shell, [side * span, bandY, 0]);
    bandEnd.scale.z = 3.6;
    const angle = Math.PI * (side === 1 ? 0.14 : 0.86);
    const padEnd = mesh(new SphereGeometry(0.05, 24, 16), cover, [
      Math.cos(angle) * (span - 0.078),
      bandY + Math.sin(angle) * (span - 0.078),
      0,
    ]);
    padEnd.scale.z = 2.3;
    root.add(bandEnd, padEnd);
  }

  const shellShape = [
    [0, 0.172],
    [0.16, 0.172],
    [0.225, 0.164],
    [0.285, 0.132],
    [0.322, 0.08],
    [0.335, 0.015],
    [0.33, -0.045],
    [0.305, -0.08],
  ] as const;
  const closed = turned([...shellShape, [0.2, -0.086], [0, -0.086]]);
  // An empty bowl: only for the cup that is taken apart.
  const hollow = turned([...shellShape, [0.292, -0.062], [0.286, 0.01], [0.25, 0.09], [0.15, 0.13], [0, 0.135]]);

  const cups: Group[] = [];
  const moving: { part: Group; travel: number }[] = [];
  for (const side of [-1, 1]) {
    // Slider that comes out of the band.
    root.add(mesh(roundedBox(0.03, 0.32, 0.12, 0.012, 4), steel, [side * span, bandY - 0.12, 0]));
    const hinge = new Group();
    hinge.position.set(side * span, -0.08, 0);
    // The fork that holds the cup from both sides.
    const fork = mesh(
      new TorusGeometry(0.4, 0.017, 14, 64, Math.PI),
      steel,
      [side * 0.01, -0.33, 0],
      [0, Math.PI / 2, 0],
    );
    fork.scale.set(0.9, 1.12, 1.5);
    hinge.add(fork);
    for (const z of [-1, 1]) {
      hinge.add(mesh(new SphereGeometry(0.034, 20, 14), steel, [side * 0.01, -0.33, z * 0.355]));
    }

    const cup = new Group();
    cup.position.set(0, -0.33, 0);
    cup.rotation.z = Math.PI / 2;
    // Built along y, then laid on its side: +y points out of the ear after the mirror below.
    const body = new Group();
    body.scale.set(1.2, 1, 1);
    const opens = apart && side === 1;
    const bowl = new Group();
    const material = shell.clone();
    material.side = opens ? DoubleSide : shell.side;
    bowl.add(mesh(opens ? hollow : closed, material));
    // Turned aluminium dish with a thin light around it.
    bowl.add(
      mesh(
        turned([
          [0, 0.176],
          [0.1, 0.178],
          [0.16, 0.184],
          [0.184, 0.19],
          [0.192, 0.184],
          [0.193, 0.165],
        ]),
        steel,
      ),
    );
    bowl.add(mesh(new TorusGeometry(0.203, 0.0065, 10, 96), accent, [0, 0.171, 0], [Math.PI / 2, 0, 0]));
    // Microphone holes.
    for (const turn of [-0.16, 0, 0.16]) {
      const a = Math.PI / 2 + turn;
      bowl.add(mesh(new SphereGeometry(0.009, 12, 8), inner, [Math.cos(a) * 0.333, 0.03, Math.sin(a) * 0.333]));
    }
    const cushion = new Group();
    cushion.add(
      mesh(new TorusGeometry(0.232, 0.092, 26, 80), leather('#2a2320', 13, 5), [0, -0.135, 0], [Math.PI / 2, 0, 0]),
    );
    cushion.add(mesh(new TorusGeometry(0.301, 0.006, 8, 80), inner, [0, -0.095, 0], [Math.PI / 2, 0, 0]));
    const cloth = plastic('#1a1c20', 0.95);
    cloth.map = tiled(holeTexture('#34383f', '#15171a', 0.26), 20, 20);
    cloth.side = DoubleSide;
    if (!opens) cushion.add(mesh(new CylinderGeometry(0.17, 0.17, 0.02, 48), cloth, [0, -0.1, 0]));
    body.add(bowl, cushion);
    if (opens) {
      const { driver, battery, board } = cupInside();
      const parts = [
        [cushion, 0, CUP_SPREAD.cushion],
        [driver, -0.075, CUP_SPREAD.driver],
        [battery, 0.03, CUP_SPREAD.battery],
        [board, 0.095, CUP_SPREAD.board],
        [bowl, 0, CUP_SPREAD.shell],
      ] as const;
      for (const [part, rest, travel] of parts) {
        const carriage = new Group();
        part.position.y = rest;
        carriage.add(part);
        body.add(carriage);
        moving.push({ part: carriage, travel });
      }
    }
    cup.add(body);
    cup.scale.y = side === -1 ? 1 : -1;
    hinge.add(cup);
    root.add(hinge);
    cups.push(hinge);
  }

  return {
    root,
    pose: { yaw: -0.58, pitch: 0, roll: 0 },
    action: 'unfold',
    floor: -0.815,
    hover: 0,
    setPower(power) {
      const open = smoothstep(0, 1, power);
      cups.forEach((cup, i) => {
        const side = i === 0 ? -1 : 1;
        cup.rotation.y = side * lerp(1.45, 0, open);
        cup.rotation.z = side * lerp(-0.34, apart ? 0 : 0.05, open);
      });
      accent.emissiveIntensity = lerp(0.04, 1.25, smoothstep(0.5, 1, power));
    },
    explode(amount) {
      // The outer parts leave first and arrive last.
      moving.forEach(({ part, travel }, i) => {
        const order = (moving.length - 1 - i) * 0.07;
        part.position.y = travel * smoothstep(order, order + 0.72, amount);
      });
    },
  };
}

/** Portable speaker with a carrying strap. */
export function boomMini(): ProductModel {
  const root = new Group();
  const shell = matt('#27456f', 8);
  const rubber = matt('#1c1e22', 4);
  const speaker = new Group();
  root.add(speaker);
  speaker.add(mesh(roundedBox(1.72, 1.16, 0.78, 0.36, 12), shell));

  // Grille: a perforated face on a darker rubber rim, front and back.
  const holes = tiled(holeTexture('#2f5283', '#0d1a2e', 0.3), 1, 1);
  const cloth = plastic('#ffffff', 0.72);
  cloth.map = holes;
  cloth.bumpMap = holes;
  cloth.bumpScale = 1.4;
  holes.repeat.set(34, 19);
  for (const side of [1, -1]) {
    const turn = side === 1 ? 0 : Math.PI;
    speaker.add(mesh(face(1.26, 0.78, 0.3), rubber, [0, 0, side * 0.391], [0, turn, 0]));
    speaker.add(mesh(face(1.2, 0.72, 0.27), cloth, [0, 0, side * 0.394], [0, turn, 0]));
  }

  for (const x of [-0.24, 0, 0.24]) speaker.add(mesh(roundedBox(0.17, 0.06, 0.17, 0.028, 4), rubber, [x, 0.585, 0]));
  const led = glow('#7dd3fc');
  speaker.add(mesh(new SphereGeometry(0.022, 16, 12), led, [0.44, 0.572, 0.02]));

  const strap = new CatmullRomCurve3(
    [
      [-0.8, 0.22, 0],
      [-1.0, 0.26, 0.02],
      [-1.13, 0.08, 0.05],
      [-1.13, -0.16, 0.05],
      [-1.0, -0.33, 0.02],
      [-0.8, -0.28, 0],
    ].map(([x, y, z]) => new Vector3(x, y, z)),
  );
  speaker.add(mesh(new TubeGeometry(strap, 48, 0.042, 12), rubber));
  speaker.position.x = 0.08;

  return {
    root,
    pose: { yaw: 0.46, pitch: 0, roll: 0 },
    action: 'power',
    floor: -0.58,
    hover: 0,
    setPower(power) {
      led.emissiveIntensity = lerp(0.03, 1.3, power);
      if (power < 0.01) speaker.scale.setScalar(1);
    },
    tick(seconds) {
      // A soft beat, as if music was playing.
      const beat = Math.exp(-4.5 * ((seconds * 1.6) % 1));
      speaker.scale.set(1 + beat * 0.012, 1 + beat * 0.012, 1 + beat * 0.03);
    },
  };
}

/** Wireless earbuds: the lid opens and the buds rise out of the case. */
export function waveTws(): ProductModel {
  const root = new Group();
  const white = gloss('#f3f3f1', 0.3);
  const inner = plastic('#dddddb', 0.6);
  const grey = plastic('#8f9296', 0.75);
  const dark = plastic('#2b2d31', 0.7);
  const size = [1.36, 1.02, 0.66] as const;
  const cut = 0.14;
  const caseGroup = new Group();
  caseGroup.position.y = -0.36;
  root.add(caseGroup);
  caseGroup.add(mesh(cutRoundedBox(size, 0.32, cut, 'below'), white));
  caseGroup.add(mesh(face(1.18, 0.5, 0.25), inner, [0, cut + 0.003, 0], [-Math.PI / 2, 0, 0]));
  for (const x of [-0.28, 0.28]) {
    caseGroup.add(mesh(face(0.4, 0.38, 0.19), dark, [x, cut + 0.006, 0], [-Math.PI / 2, 0, 0]));
  }
  const led = glow('#fb5f74');
  caseGroup.add(mesh(new SphereGeometry(0.026, 16, 12), led, [0, -0.1, size[2] / 2 - 0.006]));

  const lid = new Group();
  lid.position.set(0, cut, -size[2] / 2 + 0.03);
  const cover = mesh(cutRoundedBox(size, 0.32, cut, 'above'), white, [0, -cut, size[2] / 2 - 0.03]);
  lid.add(cover);
  lid.add(mesh(face(1.18, 0.5, 0.25), inner, [0, -0.003, size[2] / 2 - 0.03], [Math.PI / 2, 0, 0]));
  caseGroup.add(lid);
  caseGroup.add(
    mesh(
      new CylinderGeometry(0.03, 0.03, 0.5, 16),
      metal('#b6c1d1', 0.3),
      [0, cut, -size[2] / 2 + 0.025],
      [0, 0, Math.PI / 2],
    ),
  );

  const buds = [-1, 1].map((side) => {
    const bud = new Group();
    bud.add(mesh(new CapsuleGeometry(0.066, 0.44, 8, 24), white, [0, -0.2, 0]));
    const head = mesh(new SphereGeometry(0.17, 36, 24), white, [side * 0.02, 0.09, 0.02]);
    head.scale.set(1.05, 1, 0.92);
    bud.add(head);
    const tip = mesh(new SphereGeometry(0.105, 28, 20), grey, [side * -0.15, 0.11, 0.05]);
    tip.scale.set(0.95, 1, 1);
    bud.add(tip);
    bud.add(mesh(new CylinderGeometry(0.05, 0.05, 0.01, 24), dark, [side * -0.248, 0.112, 0.056], [0, 0, Math.PI / 2]));
    bud.add(mesh(new SphereGeometry(0.024, 16, 12), glow('#fb5f74'), [side * 0.06, 0.1, 0.17]));
    // Charging contact.
    bud.add(mesh(new CylinderGeometry(0.05, 0.045, 0.03, 20), metal('#cbd5e1', 0.25), [0, -0.485, 0]));
    root.add(bud);
    return { bud, side };
  });

  return {
    root,
    pose: { yaw: -0.36, pitch: 0, roll: 0 },
    action: 'open',
    floor: -0.87,
    hover: 0,
    setPower(power) {
      lid.rotation.x = -lerp(0, 1.75, smoothstep(0, 0.55, power));
      const rise = smoothstep(0.35, 1, power);
      for (const { bud, side } of buds) {
        // Inside the case the buds are hidden by its walls.
        bud.visible = power > 0.3;
        bud.position.set(side * lerp(0.28, 0.35, rise), lerp(-0.42, 0.58, rise), lerp(0, 0.06, rise));
        bud.rotation.set(0, side * lerp(0, -0.35, rise), side * lerp(0, -0.2, rise));
      }
      led.emissiveIntensity = lerp(0.05, 1.2, smoothstep(0.1, 0.4, power));
    },
    tick(seconds) {
      for (const { bud, side } of buds) bud.position.y += Math.sin(seconds * 1.5 + side) * 0.012;
    },
  };
}
