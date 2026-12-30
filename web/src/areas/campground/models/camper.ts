import type { V3 } from '../../../engine/shapes';
import { Gear, gear, mix, spot } from './camping';
import type { Model, Models } from './model';
export { tentDoor } from '../../../objects/canvasTent';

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

export const MODELS: Models = {
  sock_grey: () => sock(0xd6d0c2, 0x9c3a30),
  sock_blue: () => sock(0xe4e0d6, 0x35507e),
  sock_green: () => sock(0xb9b7a6, 0x4a6b3c),
  line_pole: linePole,
  clothes_peg: clothesPeg,
};
