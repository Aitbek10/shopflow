import {
  CapsuleGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  LatheGeometry,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import {
  cutRoundedBox,
  face,
  gloss,
  glow,
  holeTexture,
  lerp,
  mesh,
  metal,
  plastic,
  roundedBox,
  smoothstep,
  tiled,
  type ProductModel,
} from './kit';

/** Over-ear headphones: the cups swing in when folded. */
export function bassline700(): ProductModel {
  const root = new Group();
  const shell = gloss('#1f2937', 0.46);
  const soft = plastic('#111723', 0.92);
  const steel = metal('#94a3b8', 0.24);
  const accent = glow('#ff5d78');
  const span = 0.74;
  const bandY = 0.2;

  // Headband: a flattened arc, a padded inner arc under it.
  const band = mesh(new TorusGeometry(span, 0.052, 20, 72, Math.PI), shell, [0, bandY, 0]);
  band.scale.z = 2.5;
  const pad = mesh(
    new TorusGeometry(span - 0.078, 0.052, 20, 60, Math.PI * 0.72),
    soft,
    [0, bandY, 0],
    [0, 0, Math.PI * 0.14],
  );
  pad.scale.z = 2.2;
  root.add(band, pad);
  // Rounded ends: a torus arc is an open tube.
  for (const side of [-1, 1]) {
    const bandEnd = mesh(new SphereGeometry(0.052, 24, 16), shell, [side * span, bandY, 0]);
    bandEnd.scale.z = 2.5;
    const angle = Math.PI * (side === 1 ? 0.14 : 0.86);
    const padEnd = mesh(new SphereGeometry(0.052, 24, 16), soft, [
      Math.cos(angle) * (span - 0.078),
      bandY + Math.sin(angle) * (span - 0.078),
      0,
    ]);
    padEnd.scale.z = 2.2;
    root.add(bandEnd, padEnd);
  }

  const cups: Group[] = [];
  for (const side of [-1, 1]) {
    // Slider that comes out of the band, and the fork that holds the cup.
    root.add(mesh(roundedBox(0.05, 0.34, 0.15, 0.022, 4), steel, [side * span, bandY - 0.13, 0]));
    const hinge = new Group();
    hinge.position.set(side * span, -0.08, 0);
    const cup = new Group();
    cup.position.set(0, -0.32, 0);
    cup.rotation.z = Math.PI / 2;
    // Built along y, then laid on its side: +y points out of the ear after the mirror below.
    const profile = [
      [0, 0.17],
      [0.17, 0.168],
      [0.25, 0.15],
      [0.31, 0.105],
      [0.335, 0.04],
      [0.335, -0.03],
      [0.31, -0.075],
      [0.25, -0.09],
      [0, -0.09],
    ].map(([x, y]) => new Vector2(x, y));
    const smooth = new CatmullRomCurve3(
      profile.map((p) => new Vector3(p.x, p.y, 0)),
      false,
      'centripetal',
    )
      .getPoints(48)
      .map((p) => new Vector2(Math.max(0, p.x), p.y));
    const body = new Group();
    body.scale.set(1.22, 1, 1);
    body.add(mesh(new LatheGeometry(smooth, 56), shell));
    body.add(mesh(new TorusGeometry(0.2, 0.013, 12, 56), accent, [0, 0.164, 0], [Math.PI / 2, 0, 0]));
    body.add(mesh(new CylinderGeometry(0.115, 0.115, 0.02, 40), steel, [0, 0.166, 0]));
    const cushion = mesh(new TorusGeometry(0.235, 0.095, 22, 56), soft, [0, -0.13, 0], [Math.PI / 2, 0, 0]);
    body.add(cushion);
    body.add(mesh(new CylinderGeometry(0.17, 0.17, 0.02, 36), plastic('#2b3547', 0.95), [0, -0.1, 0]));
    cup.add(body);
    cup.scale.y = side === -1 ? 1 : -1;
    hinge.add(cup);
    root.add(hinge);
    cups.push(hinge);
  }
  root.position.y = 0;

  return {
    root,
    pose: { yaw: -0.58, pitch: 0.08, roll: 0 },
    action: 'unfold',
    floor: -0.84,
    footprint: [0.98, 0.5],
    setPower(power) {
      const open = smoothstep(0, 1, power);
      cups.forEach((cup, i) => {
        const side = i === 0 ? -1 : 1;
        cup.rotation.y = side * lerp(1.45, 0, open);
        cup.rotation.z = side * lerp(-0.34, 0.05, open);
      });
      accent.emissiveIntensity = lerp(0.04, 1.15, smoothstep(0.5, 1, power));
    },
  };
}

/** Portable speaker with a carrying strap. */
export function boomMini(): ProductModel {
  const root = new Group();
  const shell = gloss('#f43f5e', 0.42);
  const rubber = plastic('#1b2333', 0.8);
  const speaker = new Group();
  root.add(speaker);
  speaker.add(mesh(roundedBox(1.72, 1.16, 0.78, 0.36, 12), shell));

  // Grille: a perforated face on a darker rubber rim, front and back.
  const holes = tiled(holeTexture('#cf1f43', '#7a0f27', 0.3), 1, 1);
  const cloth = plastic('#ffffff', 0.72);
  cloth.map = holes;
  cloth.bumpMap = holes;
  cloth.bumpScale = 1.4;
  holes.repeat.set(24, 13);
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
    pose: { yaw: 0.46, pitch: 0.1, roll: 0 },
    action: 'power',
    floor: -0.58,
    footprint: [1.02, 0.5],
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
  const white = gloss('#f7f8fb', 0.36);
  const inner = plastic('#dfe5ee', 0.6);
  const grey = plastic('#9aa7ba', 0.7);
  const dark = plastic('#39455a', 0.7);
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
    pose: { yaw: -0.36, pitch: 0.12, roll: 0 },
    action: 'open',
    floor: -0.87,
    footprint: [0.8, 0.44],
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
