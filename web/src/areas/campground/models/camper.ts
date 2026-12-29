import { Float32BufferAttribute, Sphere, type BufferGeometry } from 'three';
import type { V3 } from '../../../engine/shapes';
import { cloth, FLAP, Gear, gear, mix, spot } from './camping';
import type { Model, Models } from './model';

/** What campers bring along: socks, a clothesline and the door of the canvas tent. */

// --- Socks ----------------------------------------------------------------------------------------------------------

/** Lying on its side: wide, thick, and from its opening to under its foot. The opening is at -z and the toes point to +x. */
export const SOCK: V3 = [0.2, 0.045, 0.27];
/** The middle line of a sock from its opening round the heel to the toes: x, z, half its width there and half its thickness. */
const LINE: [x: number, z: number, wide: number, thick: number][] = [
  [-0.052, -0.135, 0.046, 0.02], [-0.052, -0.125, 0.047, 0.018], [-0.05, -0.09, 0.043, 0.015], [-0.05, -0.04, 0.042, 0.016], [-0.053, 0.015, 0.045, 0.018],
  [-0.05, 0.058, 0.053, 0.022], [-0.022, 0.088, 0.05, 0.02], [0.02, 0.092, 0.042, 0.016], [0.055, 0.092, 0.04, 0.015], [0.082, 0.092, 0.034, 0.015], [0.098, 0.092, 0.018, 0.011],
];
const along = (v: number, k: 0 | 1 | 2 | 3) => {
  const at = Math.min(LINE.length - 1.001, Math.max(0, v * (LINE.length - 1)));
  const i = Math.floor(at);
  return mix(LINE[i][k], LINE[i + 1][k], at - i);
};

/** A woollen sock with two stripes, a heel and a toe of another colour. */
function sock(wool: number, dye: number): Model {
  const b = new Gear();
  b.loose = true;
  const parts: [from: number, to: number, color: number, rings: number][] = [
    [0, 0.2, wool, 3], [0.2, 0.235, dye, 1], [0.235, 0.27, wool, 1], [0.27, 0.305, dye, 1], [0.305, 0.42, wool, 2], [0.42, 0.62, dye, 4], [0.62, 0.8, wool, 2], [0.8, 1, dye, 3],
  ];
  const ring = (u: number, v: number): V3 => {
    const [x, z] = [along(v, 0), along(v, 1)];
    const [dx, dz] = [along(v + 0.03, 0) - along(v - 0.03, 0), along(v + 0.03, 1) - along(v - 0.03, 1)];
    const long = Math.hypot(dx, dz);
    const a = u * Math.PI * 2;
    // It lies in soft folds.
    const fold = 1 + 0.16 * Math.sin(v * 31) * Math.sin(a) ** 2;
    const side = Math.cos(a) * along(v, 2);
    return [x + (dz / long) * side, Math.sin(a) * along(v, 3) * fold, z - (dx / long) * side];
  };
  for (const [from, to, color, rings] of parts) b.surface(10, rings, (u, v) => ring(u, mix(from, to, v)), { color, uvAt: (u, v) => spot('rough', u, mix(from, to, v)), tintAt: (u) => 0.94 + 0.06 * Math.sin(u * 62) });
  // Into the opening.
  b.surface(10, 1, (u, v) => { const [x, y, z] = ring(1 - u, 0); return [mix(x, -0.052, v), y * (1 - v), z + 0.012 * v]; }, { color: 0x4a4640 });
  return gear(b, []);
}

/** A pole with a hook for the line, 1.9 m high. */
function linePole(): Model {
  const b = new Gear();
  b.log([0, -0.05, 0], [0, 1.9, 0], 0.035, { cells: 4, top: 0.028, dug: 0.06, sides: 7, color: 0xd9c4a4 });
  b.rope([0, 1.8, 0], [0.75, 0, 0.12]);
  return gear(b, [{ box: [0.08, 1.9, 0.08], at: [0, 0.95, 0], unseen: true }, { box: [0.05, 1.9, 0.05], at: [0, 0.95, 0], shade: true }]);
}

function clothesPeg(): Model {
  const b = new Gear();
  b.loose = true;
  for (const s of [-1, 1]) b.board([0.011, 0.075, 0.007], [0, 0, s * 0.006], { color: 0xe2c696, turn: [s * 3, 0, 0] });
  b.box([0.013, 0.006, 0.02], [0, 0.008, 0], { color: 0x9a9ea0, gloss: 0.4 });
  return gear(b, []);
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
  const move = (side: 0 | 1, open: number) => {
    for (const name of ['position', 'normal', 'color'] as const) {
      const [to, a, b] = [door.attributes[name] as Float32BufferAttribute, shut.attributes[name].array, gathered.attributes[name].array];
      for (let i = side * half * 3; i < (side + 1) * half * 3; i++) to.array[i] = a[i] + (b[i] - a[i]) * open;
      to.needsUpdate = true;
    }
  };
  return { door, move };
}

export const MODELS: Models = {
  sock_grey: () => sock(0xd6d0c2, 0x9c3a30),
  sock_blue: () => sock(0xe4e0d6, 0x35507e),
  sock_green: () => sock(0xb9b7a6, 0x4a6b3c),
  line_pole: linePole,
  clothes_peg: clothesPeg,
};
