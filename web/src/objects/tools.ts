import { Shape, Vector2, Vector3 } from 'three';
import colors from '../art/wrench.webp?url';
import bumps from '../art/wrench_bumps.webp?url';
import surface from '../art/wrench_surface.webp?url';
import { loadPictures } from '../engine/art';
import type { Builder, Uv } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { metalPaint } from './metal';
import { along, draw, extrude, grain, plate, PLAIN, ROUGH, slide, threeWays } from './sheet';

const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);

/** Tools lie along z with their working end at -z, as src/items places them. */

/** tools/art/wrench.py makes these: the front, the back and the edge, one above the other. */
const WRENCH = await loadPictures({ colors, bumps, surface }, ['bumps', 'surface']);
const WRENCH_ROWS = { front: [0, 248], back: [248, 248], edge: [496, 80] };
export const wrenchPaint = () => metalPaint(WRENCH);

/** An adjustable wrench of 28 cm. A nut between its jaws is at z -0.15. */
export function drawWrench(): Builder {
  const [long, high] = [0.285, 0.069];
  const middle: [number, number] = [0.59, 0.5];
  const b = draw().add(along(plate('wrench', [long, high], middle, 0.013, 0.0022, [[0.946, 0.5, 0.0095]]), Z, X, Y));
  const u = (p: Vector3) => p.z / long + middle[0];
  const on = (row: keyof typeof WRENCH_ROWS, v: (p: Vector3) => number): Uv => (p) => {
    const [first, count] = WRENCH_ROWS[row];
    return [Math.max(0.002, Math.min(0.998, u(p))), (first + Math.max(0.01, Math.min(0.99, v(p))) * count) / 576];
  };
  const front = on('front', (p) => middle[1] - p.x / high);
  const back = on('back', (p) => middle[1] + p.x / high);
  const edge = on('edge', (p) => 0.5 - p.y / 0.02);
  b.project(threeWays(edge, (p, n) => (n.y > 0 ? front : back)(p, n), edge));
  // The worm that moves the lower jaw stands out on both sides.
  const from = b.corners;
  b.rod(0.0088, 0.017, [-0.0005, 0, (0.208 - middle[0]) * long], { turn: [0, 8, 90], sides: 10 });
  return b.project((p, n) => (n.y > 0 ? front : back)(p, n), from);
}

/** A crowbar of 62 cm: the flat tip in front, the bent claw at the back. */
export function drawCrowbar(): Builder {
  const [long, high] = [0.5, 0.096];
  const middle: [number, number] = [0.478, 0.41];
  const b = draw().add(along(plate('crowbar_side', [long, high], middle, 0.021, 0.005), Z.clone().negate(), Y, X));
  // Both ends are wider than the bar.
  for (let i = 0; i < b.corners; i++) {
    const z = b.positions[i * 3 + 2];
    b.positions[i * 3] *= 1 + 0.9 * Math.max(0, (-0.16 - z) / 0.097) + 0.75 * Math.max(0, (z - 0.177) / 0.065);
  }
  const u = (p: Vector3) => middle[0] - p.z / long;
  const side = slide('crowbar_side', u, (p) => middle[1] - p.y / high);
  const top = slide('crowbar_top', u, (p) => 0.5 + p.x / 0.043);
  return b.project(threeWays(side, top, side));
}

/**
 * An oil dipstick of 34 cm: a yellow ring with a steel blade under it. The middle of the ring is at 0. The oil on its end
 * comes up to just under the upper mark.
 */
export function drawDipstick(): Builder {
  const b = draw();
  const yellow = 0xd8ad14;
  b.pipe([...Array(15)].map((_, i): V3 => [Math.sin(i * 0.4488) * 0.017, Math.cos(i * 0.4488) * 0.017, 0]), 0.004, { sides: 6, color: yellow, uv: PLAIN, gloss: 0.3 });
  b.rod(0.0055, 0.022, [0, -0.028, 0], { sides: 9, color: yellow, uv: PLAIN, gloss: 0.3 }).rod(0.0075, 0.006, [0, -0.041, 0], { sides: 9, color: 0x222222, uv: PLAIN });
  const strip = (from: number, to: number, wide: number, thick: number, color: number, gloss: number) => b.box([wide, from - to, thick], [0, (from + to) / 2, 0], { color, uv: PLAIN, gloss });
  strip(-0.042, DIPSTICK_END, 0.0085, 0.0016, 0xa9abaa, 0.5);
  const [full, low] = [-0.262, -0.302];
  // Between the marks the steel is scored crosswise. Letters say which is full and which is low.
  for (let i = 1; i < 9; i++) strip(full - i * 0.0044, full - i * 0.0044 - 0.0008, 0.0086, 0.0018, 0x5c5e5e, 0.2);
  for (const y of [full, low]) strip(y + 0.0008, y - 0.0008, 0.0092, 0.0024, 0x151515, 0);
  for (const s of [1, -1]) {
    const stroke = (x: number, y: number, w: number, h: number) => b.box([w, h, 0.0004], [s * x, y, s * 0.0009], { color: 0x101010, uv: PLAIN });
    stroke(-0.0018, full + 0.0075, 0.001, 0.0075);
    stroke(0, full + 0.0108, 0.0045, 0.001);
    stroke(-0.0004, full + 0.0078, 0.0035, 0.001);
    stroke(-0.0018, low - 0.007, 0.001, 0.0075);
    stroke(0, low - 0.0103, 0.0045, 0.001);
  }
  // A film of oil that is thicker toward the tip, with a drop that hangs there.
  strip(full - 0.007, DIPSTICK_END - 0.0005, 0.0094, 0.0027, 0x5e3205, 0.45);
  b.ball(0.0024, [0, DIPSTICK_END - 0.001, 0], { sides: 8, color: 0x5a3206, uv: PLAIN, gloss: 0.6 });
  return b;
}
export const DIPSTICK_END = -0.325;

/** The pressure cap of a radiator, 7 cm across, with two ears to turn it by. Its rubber seal is below. */
export function drawRadiatorCap(): Builder {
  const b = draw();
  const steel = 0xb4b7b9;
  b.lathe([[0, -0.004], [0.031, -0.004], [0.034, -0.007], [0.035, -0.005], [0.034, 0.003], [0.026, 0.006], [0.022, 0.0065], [0.02, 0.0095], [0, 0.011]], [0, 0, 0], { sides: 22, color: steel, uv: PLAIN, gloss: 0.6 });
  for (const s of [-1, 1]) b.box([0.017, 0.008, 0.022], [s * 0.037, -0.0005, 0], { color: steel, uv: PLAIN, gloss: 0.6 });
  // A black ring round a red warning, as on the real thing, but without letters nobody could read.
  b.rod(0.0145, 0.0008, [0, 0.0112, 0], { sides: 18, color: 0x8e1c18, uv: PLAIN, gloss: 0.2 });
  for (const turn of [0, 120, 240]) b.box([0.0022, 0.0006, 0.009], [Math.sin(turn / 57.3) * 0.0075, 0.0118, Math.cos(turn / 57.3) * 0.0075], { turn: [0, turn, 0], color: 0xe8e2d4, uv: PLAIN });
  b.rod(0.021, 0.012, [0, -0.01, 0], { sides: 16, color: 0x8d8f90, uv: PLAIN, gloss: 0.4 }).rod(0.022, 0.003, [0, -0.0165, 0], { sides: 16, color: 0x1b1b1c, uv: PLAIN });
  return b;
}

/** The cap of a generator's tank: pressed steel with a grip all round and a hole for the air. */
export function drawTankCap(): Builder {
  const b = draw().lathe([[0, -0.012], [0.043, -0.012], [0.045, -0.009], [0.045, 0.006], [0.041, 0.011], [0.024, 0.0125], [0.022, 0.0165], [0, 0.0175]], [0, 0, 0], { sides: 24, color: 0xa5a29a, uv: PLAIN, gloss: 0.4 });
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.box([0.004, 0.014, 0.007], [Math.cos(a) * 0.0455, -0.002, Math.sin(a) * 0.0455], { turn: [0, -a * 57.3, 0], color: 0x8d8a83, uv: PLAIN, gloss: 0.3 }); }
  return b.rod(0.003, 0.001, [0, 0.0177, 0], { sides: 8, color: 0x141414, uv: PLAIN }).rod(0.03, 0.003, [0, -0.0135, 0], { sides: 16, color: 0x1b1a18, uv: PLAIN });
}

/** A tin flashlight for two large batteries. The switch is on top. Its glass is at z -0.135. */
export function drawFlashlight(): Builder {
  const step = 0.235 / 325; // metres for each point of the picture
  const slim = 0.84;
  const outline: [number, number][] = [
    [0, 45], [0, 54], [4, 59], [12, 60], [14, 57], [20, 57], [22, 60], [36, 60], [38, 57], [50, 56], [58, 48], [66, 43], [78, 41], [96, 41], [272, 41], [273, 44], [286, 44], [288, 42], [292, 44], [304, 43], [310, 37], [311, 0],
  ];
  const b = draw();
  b.lathe(outline.map(([z, r]) => [r * step * slim, z * step - 0.135]), [0, 0, 0], { turn: [90, 0, 0], sides: 20, gloss: 0.35 });
  b.project(slide('flashlight', (p) => (p.z + 0.135) / 0.235, (p) => 0.5 - p.x / (134 * step * slim)));
  let from = b.corners;
  const cap = (r: number, z: number, way: number) => b.rod(r, 0.001, [0, 0, z], { turn: [90 * way, 0, 0], sides: 20 });
  cap(47 * step * slim, -0.1345, -1);
  b.project(slide('flashlight_lens', (p) => 0.5 + p.x / 0.066, (p) => 0.5 - p.y / 0.066), from);
  from = b.corners;
  cap(38 * step * slim, 0.0905, 1);
  b.project(slide('flashlight_cap', (p) => 0.5 + p.x / 0.066, (p) => 0.5 - p.y / 0.066), from);
  // The switch.
  from = b.corners;
  b.box([0.022, 0.006, 0.058], [0, 0.0255, -0.03], { gloss: 0.4 }).box([0.013, 0.005, 0.02], [0, 0.0305, -0.03], { gloss: 0.4 });
  return b.project(slide('flashlight', (p) => (p.z + 0.135) / 0.235, (p) => 0.5 - p.x / (134 * step * slim)), from);
}

const PLUG_LINE: [number, number][] = [
  [380, 0], [378, 7], [368, 9], [366, 21], [360, 33], [358, 38], [268, 38], [266, 46], [258, 50], [238, 50], [232, 45], [226, 50], [190, 50], [184, 39], [180, 25], [134, 25],
  [130, 28], [124, 24], [118, 28], [112, 24], [104, 28], [96, 24], [88, 28], [80, 24], [70, 28], [62, 26], [57, 22], [56, 15], [36, 14], [28, 8], [20, 11], [4, 10], [0, 6], [0, 0],
];
/** A spark plug of 11 cm, or a long one of 20 cm with far more thread. It screws in with its lower end. */
export function drawPlug(long = false): Builder {
  const step = 0.11 / 390;
  const extra = long ? 0.09 : 0;
  // The long one is stretched only in its thread.
  const down = (y: number) => 0.055 + extra / 2 - y * step - (extra * Math.max(0, Math.min(1, (y - 270) / 85)));
  const b = draw();
  b.lathe(PLUG_LINE.map(([y, r]) => [r * step, down(y)]), [0, 0, 0], { sides: 12, gloss: 0.3 });
  const back = (y: number) => {
    const under = 0.055 + extra / 2 - 270 * step;
    if (y > under) return (0.055 + extra / 2 - y) / (390 * step);
    const part = (under - y) / (85 * step + extra);
    return (270 + (part < 1 ? (long ? (part * 3) % 1 : part) * 85 : (under - extra - y) / step)) / 390;
  };
  b.project(slide('plug', (p) => 0.5 + p.x / (118 * step), (p) => back(p.y)));
  // The bent wire over which the spark jumps.
  const end = -0.055 - extra / 2;
  b.pipe([[0.0095, end + 0.008, 0], [0.0095, end + 0.002, 0], [0.007, end, 0], [-0.001, end, 0]], 0.0016, { sides: 4, color: 0x9a9a96, uv: PLAIN });
  return b;
}

/** The town picnic in its frame, 24 cm wide. It is seen from +z and leans on the stand at its back. */
export function drawFrame(): Builder {
  const [w, h] = [0.24, 0.178];
  const b = draw();
  const [edge, deep] = [0.022, 0.016];
  b.box([w - 0.03, h - 0.03, 0.006], [0, 0, 0]);
  for (const s of [-1, 1]) {
    b.box([w, edge, deep], [0, s * (h / 2 - edge / 2), 0]);
    b.box([edge, h - edge * 2, deep], [s * (w / 2 - edge / 2), 0, 0]);
  }
  b.box([0.06, 0.014, 0.003], [0, -0.0785, deep / 2 + 0.001], { gloss: 0.3 });
  const front = slide('frame_front', (p) => 0.5 + p.x / w, (p) => 0.5 - p.y / h);
  const back = slide('frame_back', (p) => 0.5 - p.x / w, (p) => 0.5 - p.y / h);
  const side = slide('frame_front', (p) => 0.5 + (p.x / w) * 0.97, (p) => 0.5 - (p.y / h) * 0.97);
  b.project((p, n) => (n.z > 0.5 ? front : n.z < -0.5 ? back : side)(p, n));
  // The cardboard leg.
  b.quad([[0.018, 0.03, -0.0085], [-0.018, 0.03, -0.0085], [-0.03, -h / 2 + 0.002, -0.045], [0.03, -h / 2 + 0.002, -0.045]].reverse() as [V3, V3, V3, V3], { color: 0x9a6a42 });
  b.quad([[-0.018, 0.03, -0.0085], [0.018, 0.03, -0.0085], [0.03, -h / 2 + 0.002, -0.045], [-0.03, -h / 2 + 0.002, -0.045]].reverse() as [V3, V3, V3, V3], { color: 0x7c5434 });
  return b;
}
