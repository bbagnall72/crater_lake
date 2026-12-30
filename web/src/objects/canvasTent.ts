import { Float32BufferAttribute, Sphere, type BufferGeometry } from 'three';
import type { V3 } from '../engine/shapes';
import type { Block, Model } from '../areas/campground/models/model';
import { all, cloth, Gear, gear, mix, spot, wrinkles } from './campGear';

// --- The canvas tent ------------------------------------------------------------------------------------------------

export const DECK = 0.28;
const CANVAS_FRONT = 1.15;
const ROOF_HALF = 1.78;
/** The curtain track and the clear width between the front walls. */
export const FLAP = { z: CANVAS_FRONT, foot: DECK + 0.004, top: DECK + 1.86, half: ROOF_HALF / 3 };
/** The front end of the ridge pole of the canvas tent, where a lantern hangs. */
export const POLE_END: V3 = [0, DECK + 2.265, CANVAS_FRONT + 0.985];
/** A cream wall tent on a wooden deck of 4 x 4.5 m. One steps up in front and walks in. Its door is below. */
export function canvas(): Model {
  const b = new Gear();
  const [CREAM, SEAM, half, back, front, eaves, ridge] = [0xe6dabc, 0xb8a47c, 1.6, -1.95, CANVAS_FRONT, DECK + 1.45, DECK + 2.3];
  for (let i = 0; i < 10; i++) b.board([4, 0.05, 0.44], [0, DECK - 0.025, -2.03 + i * 0.451], { color: i % 3 ? 0xdcc7a8 : 0xc9b08c });
  for (const s of [-1, 1]) b.board([0.06, 0.17, 4.4], [s * 1.95, DECK - 0.14, 0], { color: 0xb59c7a });
  b.board([3.84, 0.17, 0.06], [0, DECK - 0.14, 2.18], { color: 0xb59c7a }).board([3.84, 0.17, 0.06], [0, DECK - 0.14, -2.18], { color: 0xb59c7a });
  for (const px of [-1.8, 0, 1.8]) for (const pz of [-2, 0, 2]) b.rod(0.06, 0.2, [px, 0.05, pz], { sides: 6, color: 0x7a6a56 });
  b.board([1.5, 0.05, 0.34], [0, 0.14, 2.45], { color: 0xdcc7a8 }).board([1.4, 0.12, 0.05], [0, 0.055, 2.58], { color: 0xb59c7a });

  /** How high the roof is so far from the middle. */
  const roof = (px: number) => mix(ridge, eaves - 0.1, px / (half + 0.18)) - 0.09 * Math.sin((px / (half + 0.18)) * Math.PI);
  // The roof sags between its poles and reaches out over the porch.
  // Put a row of roof vertices on the gable so both canvas edges meet exactly.
  const roofFront = front + 0.95;
  const roofBack = back - 0.12;
  for (const s of [-1, 1]) for (const [near, far, rows, waves] of [[roofFront, front, 2, 1], [front, roofBack, 5, 3]]) {
    const alongRoof = (u: number) => mix(near, far, s > 0 ? u : 1 - u);
    const sag = (u: number) => 0.025 * Math.sin(u * Math.PI * waves) ** 2;
    cloth(b, rows, 3, (u, v) => {
      const px = ROOF_HALF * (1 - v);
      return [s * px, roof(px) - (1 - v) * sag(u), alongRoof(u)];
    }, { color: CREAM, uvAt: (u, v) => {
      const t = (roofFront - alongRoof(u)) / (roofFront - roofBack);
      return spot('cloth', s > 0 ? t : 1 - t, mix(0.95, 0.05, v));
    } });
    // The hanging edge follows the same straight spans as the roof above it.
    cloth(b, 2 * rows, 1, (u, v) => {
      const row = Math.min(rows - 1, Math.floor(u * rows));
      const drop = mix(sag(row / rows), sag((row + 1) / rows), u * rows - row);
      const scallop = 0.09 + 0.05 * (Math.round(u * 2 * rows) % 2);
      return [s * (ROOF_HALF + 0.01 * (1 - v)), roof(ROOF_HALF) - drop - scallop * (1 - v), alongRoof(u)];
    }, { color: SEAM });
  }
  for (const s of [-1, 1]) {
    cloth(b, 5, 2, (u, v) => [s * half - s * 0.02 * Math.sin(v * Math.PI), mix(DECK, roof(half) - 0.01, v), mix(front, back, s > 0 ? u : 1 - u)], { color: CREAM, uvAt: wrinkles(0, 0.1, 1, 0.9) });
    // The gables: beside the door, and the whole of the back.
    const edge = (px: number) => roof(px) - 0.01;
    for (const [inner, outer] of [[FLAP.half, 2 * FLAP.half], [2 * FLAP.half, half]]) {
      cloth(b, 1, 1, (u, v) => {
        const t = s > 0 ? u : 1 - u;
        return [s * mix(inner, outer, t), mix(DECK, mix(roof(inner), roof(outer) - (outer === half ? 0.006 : 0), t), v), front];
      }, { color: CREAM, uvAt: (u, v) => spot('cloth', 0.5 + s * mix(inner, outer, s > 0 ? u : 1 - u) / 4, 1 - v) });
    }
    cloth(b, 1, 1, (u, v) => {
      const t = s > 0 ? u : 1 - u;
      return [s * FLAP.half * t, mix(FLAP.top - 0.003, mix(ridge, roof(FLAP.half), t), v), front];
    }, { color: CREAM, uvAt: (u, v) => spot('cloth', 0.5 + s * (s > 0 ? u : 1 - u) * 0.15, 0.23 * (1 - v)) });
    cloth(b, 3, 3, (u, v) => { const px = half * (s < 0 ? u : 1 - u); return [-s * -px, mix(DECK, edge(px), v), back]; }, { color: CREAM, uvAt: wrinkles(s < 0 ? 0.5 : 0, 0, s < 0 ? 1 : 0.5, 1) });
    // The poles of the porch.
    b.log([s * 1.62, DECK, front + 0.85], [s * 1.62, eaves - 0.07, front + 0.85], 0.035, { sides: 6, ends: false });
    b.rope([s * 1.78, eaves - 0.12, 2], [s * 2.35, 0, 2.3]).rope([s * 1.78, eaves - 0.12, -1.9], [s * 2.35, 0, -2.2]);
  }
  // A folded facing and its line of stitching, visible on both sides of the gable.
  b.box([2 * FLAP.half, 0.025, 0.004], [0, FLAP.top + 0.0095, front], { color: 0xcebd9b, uv: all('cloth', 1.2) });
  for (const s of [-1, 1]) {
    b.surface(1, 1, (u, v) => [s * FLAP.half * (2 * u - 1), FLAP.top + 0.015 + 0.0015 * v, front + s * 0.0025], { color: SEAM });
    // The rope passes through the peak and forms a bight on either face.
    b.pipe([
      [-0.017, ridge - 0.038, front], [-0.031, ridge - 0.066, front + s * 0.019],
      [-0.029, ridge - 0.111, front + s * 0.025], [-0.014, ridge - 0.137, front + s * 0.027],
      [0.014, ridge - 0.137, front + s * 0.027], [0.029, ridge - 0.111, front + s * 0.025],
      [0.031, ridge - 0.066, front + s * 0.019], [0.017, ridge - 0.038, front],
    ], 0.006, { sides: 5, color: 0xa78d65 });
  }
  b.log([0, POLE_END[1], POLE_END[2] + 0.035], [0, ridge - 0.035, back - 0.2], 0.03, { sides: 6 });
  b.log([0, DECK, back + 0.06], [0, ridge - 0.04, back + 0.06], 0.035, { sides: 6, ends: false });
  // A rug beside the cot.
  b.inside(() => {
    b.box([1.5, 0.012, 1.5], [0, DECK + 0.007, 0.1], { color: 0x9a5a44, uv: all('rough', 0.8) }).box([1.24, 0.006, 1.24], [0, DECK + 0.016, 0.1], { color: 0xd8c39a, uv: all('rough', 0.8) });

  });
  return gear(b, [
    { box: [4, DECK, 4.5], at: [0, DECK / 2, 0], unseen: true }, { box: [1.5, 0.165, 0.4], at: [0, 0.0825, 2.43], unseen: true },
    { box: [3.8, 0.2, 4.28], at: [0, 0.12, 0], shade: true }, { box: [1.36, 0.1, 0.28], at: [0, 0.05, 2.4], shade: true },
    ...[-1, 1].flatMap((s): Block[] => [
      { box: [0.05, 1.45, 3.05], at: [s * 1.56, DECK + 0.72, -0.4] }, { box: [0.95, 1.75, 0.05], at: [s * 1.08, DECK + 0.87, front - 0.04] },
      { box: [1.7, 0.03, 3.9], at: [s * 0.86, 1.95, 0.05], turn: [0, 0, -s * 28], shade: true }, { box: [0.08, 1.4, 0.08], at: [s * 1.62, DECK + 0.7, front + 0.85], unseen: true },
    ]),
    { box: [3.1, 1.75, 0.05], at: [0, DECK + 0.87, back + 0.04] },
  ]);
}

// --- The door of the canvas tent ------------------------------------------------------------------------------------

/** Both halves of the door, shut (0) or gathered at the sides (1). Both have the same corners. */
function flaps(open: 0 | 1): BufferGeometry {
  const b = new Gear();
  const { z, foot, top, half } = FLAP;
  for (const s of [-1, 1]) {
    const place = (u: number, v: number): V3 => {
      const t = s > 0 ? u : 1 - u; // 0 is the free edge in the middle of the door
      const lap = 0.006 + 0.003 * s;
      const fold = (1 - Math.cos(t * 8 * Math.PI)) / 2;
      return [
        s * mix(open ? half - 0.10 : -0.006, half + 0.007, t),
        mix(foot, top, v),
        z + lap + fold * (open ? 0.035 + 0.11 * Math.sin(v * Math.PI) : 0.012 * Math.sin(v * Math.PI)),
      ];
    };
    const along = (u: number) => s > 0 ? u : 1 - u;
    cloth(b, 24, 6, place, {
      color: 0xe6dabc,
      uvAt: (u, v) => spot('cloth', 0.5 + s * 0.34 * along(u), 1 - v),
      tintAt: (u) => along(u) < 0.01 ? 0.77 : 1,
    });
  }
  b.shade((_, n) => 0.86 + 0.14 * n.y);
  return b.build();
}

/** The cloth of the door as one drawing, and a way to pull its left and right half to any place between shut and open. */
export function tentDoor() {
  const [shut, gathered] = [flaps(0), flaps(1)];
  const door = shut.clone();
  shut.computeBoundingBox();
  gathered.computeBoundingBox();
  door.boundingBox = shut.boundingBox!.union(gathered.boundingBox!);
  door.boundingSphere = door.boundingBox.getBoundingSphere(new Sphere());
  const half = door.attributes.position.count / 2;
  const move = (side: 0 | 1, open: number, dent = 0) => {
    for (const name of ['position', 'normal', 'color'] as const) {
      const [to, a, b] = [door.attributes[name] as Float32BufferAttribute, shut.attributes[name].array, gathered.attributes[name].array];
      for (let i = side * half * 3; i < (side + 1) * half * 3; i++) to.array[i] = a[i] + (b[i] - a[i]) * open;
      if (name === 'position' && dent) {
        for (let i = side * half * 3; i < (side + 1) * half * 3; i += 3) {
          const x = to.array[i] - 0.11;
          const y = to.array[i + 1] - 1.32;
          to.array[i + 2] -= dent * Math.exp(-22 * x * x - 25 * y * y);
        }
      }
      to.needsUpdate = true;
    }
  };
  return { door, move };
}
