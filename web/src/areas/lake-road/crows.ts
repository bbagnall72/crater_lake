import { InstancedMesh, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { barkAt } from '../../nature/bark';
import { dice, groundAt } from './layout';
import type { Paints } from './paints';
import { PICTURES, THINGS } from './pictures';

/** Outlines of the crow, traced from its two pictures. For each place from the beak to the tail: top, bottom, and how wide. */
const OUTLINE: [x: number, top: number, bottom: number, wide: number][] = [
  [312, 370, 388, 13], [332, 363, 390, 22], [352, 354, 409, 44], [372, 346, 440, 64], [392, 346, 478, 93], [412, 356, 520, 131], [432, 377, 552, 145], [452, 405, 574, 154],
  [472, 418, 583, 144], [492, 432, 586, 142], [512, 448, 585, 134], [532, 466, 577, 124], [552, 480, 579, 113], [572, 495, 583, 97], [592, 511, 588, 82], [612, 540, 595, 77], [632, 555, 608, 83], [652, 567, 621, 89], [672, 610, 625, 78],
];
/** From the pixels of the picture to metres: a crow is about 45 cm long. */
const PIXEL = 0.45 / 360;
/** The head and the rest of it, up to here. */
const NECK = 392;
/** Where the feet are on the picture. */
const [FEET, STAND] = [500, 640];
const RAIL = 1.12;
const POST = 2.44;

/** One crow. It looks along +x and stands on 0. The head is a part of its own, so that it can turn. */
function drawCrow(): { body: Builder; head: Builder } {
  const at = (x: number) => (FEET - x) * PIXEL;
  const up = (y: number) => (STAND - y) * PIXEL;
  const [left, top, wide, high] = THINGS.crow;
  // The picture is a cut of 400 by 332 points from 292, 340 on, on a square of 512.
  const look = (x: number, y: number): [number, number] => [left + ((x - 292) / 400) * wide, top + ((y - 340) / 332) * 0.83 * high];
  const loft = (rings: typeof OUTLINE, builder: Builder) => {
    const pick = (u: number) => {
      const t = Math.min(u * (rings.length - 1), rings.length - 1 - 1e-6);
      const i = Math.floor(t);
      return rings[i].map((n, k) => n + (rings[i + 1][k] - n) * (t - i));
    };
    builder.surface(rings.length - 1, 8, (u, v) => {
      const [x, t, b, w] = pick(u);
      const a = v * Math.PI * 2;
      const s = Math.sin(a);
      return [at(x), up((t + b) / 2) - Math.cos(a) * ((b - t) / 2) * PIXEL, -s * Math.abs(s) ** -0.15 * (w / 2) * PIXEL || 0];
    }, { uvAt: (u, v) => { const [x, t, b] = pick(u); return look(x, (t + b) / 2 + Math.cos(v * Math.PI * 2) * ((b - t) / 2) * 0.9); }, tintAt: (_, v) => 1.15 - 0.45 * Math.cos(v * Math.PI * 2) });
    return builder;
  };
  const head = loft([[300, 379, 383, 3], ...OUTLINE.filter(([x]) => x <= NECK), [404, 366, 470, 60]], new Builder());
  // The neck runs on under the head, so that nothing opens when it turns.
  const body = loft([[366, 396, 430, 26], [380, 372, 462, 72], ...OUTLINE.filter(([x]) => x >= NECK), [684, 622, 628, 60]], new Builder());
  const dark = () => look(470, 500);
  for (const side of [-1, 1]) {
    body.pipe([[-0.005, 0.085, side * 0.028], [0.005, 0.04, side * 0.03], [0, 0.004, side * 0.03]], 0.006, { sides: 4, uv: dark, color: 0x7d7d80 });
    for (const [toe, long] of [[-0.5, 0.045], [0, 0.05], [0.5, 0.045], [Math.PI, 0.035]]) {
      body.pipe([[0, 0.006, side * 0.03], [Math.cos(toe) * long * 0.6, 0.009, side * 0.03 + Math.sin(toe) * long * 0.6], [Math.cos(toe) * long, -0.002, side * 0.03 + Math.sin(toe) * long]], 0.0045, { sides: 3, uv: dark, color: 0x7d7d80 });
    }
  }
  return { body, head };
}
/** The head turns about this point. */
const TURNS: V3 = [(FEET - 398) * PIXEL, 0, 0];

/** An old split-rail fence on the left of the road, and thirteen crows on it. Their heads follow whatever `watch` returns. */
export function addCrows(area: Area, daylight: Daylight, paints: Paints, middle: number, watch: () => Vector3 | null): Object3D {
  const roll = dice(31);
  const wood = new Builder();
  const x = -3.55;
  const count = 14;
  const from = middle + (count / 2) * POST;
  const ground = (z: number) => groundAt(x, z);
  const rail = (z: number, high: number) => {
    const ends = [roll() * 0.05 - 0.025, roll() * 0.05 - 0.025];
    wood.surface(6, 4, (u, v) => {
      const a = (u + 0.08) * Math.PI * 2;
      const zz = z + 0.12 - (POST + 0.24) * v;
      const thick = 1 + 0.12 * Math.sin(v * 9 + high * 5);
      return [x + Math.cos(a) * 0.035 * thick, ground(zz) + high + ends[0] * (1 - v) + ends[1] * v + Math.sin(a) * 0.062 * thick, zz];
    }, { uvAt: (u, v) => barkAt('bare', u, v * POST * 0.8 + z), tintAt: (u) => 1.0 + 0.4 * Math.max(0, Math.sin((u + 0.08) * Math.PI * 2)), color: 0x9fb0b6 });
  };
  for (let i = 0; i <= count; i++) {
    const z = from - i * POST;
    const lean = (roll() - 0.5) * 0.05;
    wood.surface(4, 3, (u, v) => {
      const a = (u + 0.125) * Math.PI * 2;
      return [x + Math.cos(a) * 0.105 + lean * v, ground(z) - 0.1 + v * (RAIL + 0.2), z - Math.sin(a) * 0.105];
    }, { uvAt: (u, v) => barkAt('bare', u, v * 1.4 + i * 0.3), tintAt: (_, v) => 0.75 + 0.6 * v, color: 0x9fb0b6 });
    wood.box([0.15, 0.02, 0.15], [x + lean, ground(z) + RAIL + 0.095, z], { uv: (p) => barkAt('bare', p.x * 2, p.z), color: 0xb4c4c8 });
    if (i < count) { rail(z, RAIL - 0.085); rail(z, 0.52); }
  }
  area.scene.add(new Mesh(wood.build(), paints.bark));

  // Some sit on the posts and some on the rails, no two in the same way.
  const places: { at: Vector3; turn: number; size: number; head: number }[] = [];
  for (const [along, size] of [[1, 1.12], [1.62, 0.95], [2.45, 1], [3, 1.1], [3.55, 0.92], [4.3, 0.98], [5, 1.06], [5.7, 0.95], [7, 1], [7.6, 0.93], [8.35, 1.02], [9, 1.05], [10, 0.96]]) {
    const post = Number.isInteger(along);
    const z = from - along * POST;
    places.push({ at: new Vector3(x, ground(z) + (post ? RAIL + 0.103 : RAIL - 0.024), z), turn: (roll() - 0.5) * 1.1 + (roll() < 0.25 ? Math.PI : 0), size, head: (roll() - 0.5) * 1.6 });
  }
  const { body, head } = drawCrow();
  const paint = daylight.paint({ map: PICTURES.things, color: 0xb8b8c0 });
  const bodies = new InstancedMesh(body.build(), paint, places.length);
  const heads = new InstancedMesh(head.build(), paint, places.length);
  const [m, q, s, p, up] = [new Matrix4(), new Quaternion(), new Vector3(), new Vector3(), new Vector3(0, 1, 0)];
  const angles = places.map(({ turn, head: h }) => turn + h);
  const show = (dt: number) => {
    const at = watch();
    places.forEach((bird, i) => {
      // Now and then one looks somewhere else, until they all look at the same thing.
      const idle = bird.turn + bird.head * Math.sin(Math.floor(area.time / (2.1 + i * 0.37)) * 2.7 + i * 1.9);
      let wish = at ? Math.atan2(-(at.z - bird.at.z), at.x - bird.at.x) : idle;
      wish = angles[i] + Math.atan2(Math.sin(wish - angles[i]), Math.cos(wish - angles[i]));
      angles[i] += (wish - angles[i]) * Math.min(1, dt * (at ? 7 : 12));
      // The body follows when the head would have to turn too far.
      const twist = Math.atan2(Math.sin(angles[i] - bird.turn), Math.cos(angles[i] - bird.turn));
      if (Math.abs(twist) > 1.9) bird.turn += (twist - Math.sign(twist) * 1.9) * Math.min(1, dt * 5);
      s.setScalar(bird.size);
      bodies.setMatrixAt(i, m.compose(bird.at, q.setFromAxisAngle(up, bird.turn), s));
      p.set(...TURNS).multiplyScalar(bird.size).applyQuaternion(q).add(bird.at);
      heads.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, angles[i]), s).multiply(shift));
    });
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
  };
  const shift = new Matrix4().makeTranslation(-TURNS[0], 0, 0);
  show(1);
  bodies.computeBoundingSphere();
  heads.computeBoundingSphere();
  area.scene.add(bodies, heads);
  area.onUpdate((dt) => { if (area.game.player.head().distanceTo(places[5].at) < 70) show(dt); });
  // Where their voices come from.
  return area.group([x, 1.4, middle]);
}
