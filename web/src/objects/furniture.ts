import { Color } from 'three';
import type { Vector3 } from 'three';
import type { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { draw, faces, PLAIN, slide, spot, threeWays, type Part } from './sheet';

/** Furniture after Brian's pictures. Everything stands on 0, and its front looks along z. */

const BRASS = 0x8a6f3a;

// --- The stove ------------------------------------------------------------------------------------------------------

/** From the floor to the collar for the pipe, and where that collar is. */
export const STOVE = { high: 0.69, pipe: [0, -0.204] as [number, number] };
export const STOVE_HINGE: V3 = [0.205, 0, 0.185];
export const STOVE_LATCH: V3 = [-0.165, 0.417, 0.213];
const doorHalf = 0.2;
const springLine = 0.425;
const arch = (half: number, rise: number, u: number) => [Math.cos(u * Math.PI) * half, springLine + Math.sin(u * Math.PI) * rise] as const;
const stoveFront = slide('stove_front', (p) => 0.5 + p.x / 0.7, (p) => 1 - p.y / STOVE.high);

/** A cast-iron stove on curved legs, 70 cm wide. */
export function drawStove(warm = false): Builder {
  const [wide, high, deep] = [0.7, STOVE.high, 0.575];
  const b = draw();
  b.box([0.62, 0.38, 0.035], [0, 0.413, -0.1835]);
  b.box([0.62, 0.045, 0.34], [0, 0.577, 0.004]);
  for (const x of [-0.246, 0.246]) b.box([0.128, 0.38, 0.34], [x, 0.413, 0.004]);
  b.box([0.364, 0.032, 0.34], [0, 0.24, 0.004]);
  b.surface(12, 1, (u, v) => {
    const [x, y] = arch(0.182, 0.099, 1 - u);
    return [x, y + (0.562 - y) * v, 0.174];
  });
  b.surface(12, 1, (u, v) => [...arch(0.182, 0.099, u), 0.174 - v * 0.035]);
  b.box([0.68, 0.036, 0.42], [0, 0.617, -0.013], { gloss: 0.2 }).box([0.64, 0.016, 0.39], [0, 0.598, -0.013]);
  b.box([0.66, 0.026, 0.4], [0, 0.216, -0.01]);
  b.box([0.44, 0.02, 0.13], [0, 0.212, 0.235]);
  b.box([0.28, 0.1, 0.3], [0, 0.145, -0.04]);
  b.rod(0.075, 0.056, [STOVE.pipe[0], high - 0.026, STOVE.pipe[1]], { sides: 16 }).box([0.13, 0.2, 0.09], [0, 0.52, -0.23]);
  const v = (p: Vector3) => 1 - p.y / high;
  b.project(threeWays(
    slide('stove_side', (p) => 0.5 - p.z / deep, v),
    slide('stove_top', (p) => 0.5 + (p.x / wide) * 0.96, (p) => 0.47 + p.z / 0.53),
    stoveFront,
  ));
  for (const x of [-1, 1]) for (const z of [1, -1]) {
    b.pipe([
      [x * 0.29, 0.215, z * 0.15 - 0.014],
      [x * 0.309, 0.182, z * 0.165 - 0.014],
      [x * 0.306, 0.15, z * 0.16 - 0.014],
      [x * 0.298, 0.095, z * 0.158 - 0.014],
      [x * 0.308, 0.034, z * 0.17 - 0.014],
      [x * 0.325, 0, z * 0.18 - 0.014],
    ], 0.026, { sides: 8, color: 0x6b6258, gloss: 0.24 });
  }
  // Refractory brick, a ribbed grate, and an ash bed.
  for (const x of [-0.16, 0.16]) for (let row = 0; row < 3; row++) for (let i = 0; i < 3; i++) {
    b.box([0.042, 0.076, 0.091], [x, 0.296 + row * 0.079, -0.117 + i * 0.094],
      { uv: PLAIN, color: [0x342823, 0x41312a, 0x4c3730][(i + row) % 3] });
  }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
    b.box([0.076, 0.076, 0.025], [-0.12 + i * 0.08, 0.296 + row * 0.079, -0.157],
      { uv: PLAIN, color: [0x29211f, 0x3e3029, 0x49372e][(i + row) % 3] });
  }
  b.box([0.276, 0.024, 0.26], [0, 0.26, 0.004], { color: 0x504540 });
  for (let i = -3; i <= 3; i++) b.box([0.014, 0.015, 0.25], [i * 0.043, 0.272, 0.01], { color: 0x26211d });
  for (let i = 0; i < 17; i++) {
    const x = 0.105 * Math.sin(i * 18.51);
    const z = 0.088 * Math.cos(i * 8.15) - 0.019;
    b.ball(0.009 + (i % 3) * 0.003, [x, 0.276, z], { sides: 5, color: warm && i % 3 ? new Color(0.85 + (i % 5) * 0.38, 0.08 + (i % 4) * 0.13, 0.021) : 0x4c413a, uv: PLAIN });
  }
  return b;
}

export function drawStoveDoor(): Builder {
  const b = draw();
  b.box([0.4, 0.17, 0.034], [0, 0.34, 0.186]);
  for (const s of [-1, 1]) b.surface(12, 1, (u, v) => {
    const [x, y] = arch(doorHalf, 0.115, s > 0 ? 1 - u : u);
    return [x * v, springLine + (y - springLine) * v, 0.186 + s * 0.017];
  });
  b.surface(12, 1, (u, v) => [...arch(doorHalf, 0.115, u), 0.169 + v * 0.034]);
  b.project((p, n) => n.z > 0.7 ? stoveFront(p, n) : PLAIN(p, n));
  b.shade((_, n) => n.z > 0.7 ? 1 : 0.22);
  b.box([0.35, 0.126, 0.008], [0, 0.35, 0.167], { color: 0x27231f });
  b.rod(0.034, 0.013, [0, 0.32, 0.16], { turn: [90, 0, 0], sides: 10, color: 0x332b26 });

  b.rod(0.008, 0.012, [0, 0.32, 0.209], { turn: [90, 0, 0], sides: 8, color: 0x695d50, gloss: 0.26 });
  return b;
}

// --- The bed --------------------------------------------------------------------------------------------------------

export const BED = { wide: 0.95, long: 1.9, top: 0.55 };
const ENAMEL = 0xcfc6ae;
/** An iron bed with a crumpled sheet. The head is at +z. */
export function drawBed(): Builder {
  const { wide, long, top } = BED;
  const b = draw();
  const x = wide / 2 - 0.035;
  const knob = (at: V3, r = 0.022) => b.ball(r, at, { sides: 7, color: ENAMEL });
  for (const [z, high, bar] of [[long / 2 - 0.02, 1.08, 0.93], [-long / 2 + 0.02, 0.76, 0.6]]) {
    b.pipe([[-x, 0, z], [-x, high - 0.14, z], [-x + 0.025, high - 0.05, z], [-x + 0.08, high - 0.01, z], [-x + 0.14, high, z], [x - 0.14, high, z], [x - 0.08, high - 0.01, z], [x - 0.025, high - 0.05, z], [x, high - 0.14, z], [x, 0, z]], 0.017, { sides: 8, color: ENAMEL, gloss: 0.15 });
    for (const y of [bar, 0.3]) b.rod(0.011, x * 2, [0, y, z], { turn: [0, 0, 90], sides: 6, color: ENAMEL });
    for (let i = 1; i < 6; i++) {
      const at = -x + (i * x) / 3;
      b.rod(0.008, bar - 0.3, [at, (bar + 0.3) / 2, z], { sides: 5, color: ENAMEL });
      knob([at, bar, z], 0.016);
    }
    for (const s of [-x, x]) { knob([s, bar, z]); knob([s, 0.3, z], 0.026); knob([s, 0.012, z]); }
  }
  for (const s of [-x, x]) b.box([0.035, 0.05, long - 0.08], [s, 0.33, 0], { color: ENAMEL });
  b.box([wide - 0.1, 0.03, long - 0.1], [0, 0.35, 0], { color: 0x3c3630 });
  // The mattress with its stripes.
  const soft: V3 = [wide - 0.06, 0.17, long - 0.1];
  b.box(soft, [0, 0.44, 0], { uv: faces(soft, { x: ['bed_side', 0.2, 0.545, 0.32, 0.68], y: ['bed_top', 0.1, 0.1, 0.9, 0.9], z: ['bed_side', 0.2, 0.545, 0.28, 0.68] }) });
  // The sheet lies crumpled over it and hangs down at both sides, further at some places than at others.
  const flat = soft[0] / 2 + 0.008;
  b.surface(30, 24, (u, v) => {
    const z = (0.5 - u) * (long - 0.1);
    const side = (0.5 - v) * 2;
    const hangs = 0.05 + 0.17 * Math.max(0, Math.sin(u * 7.2 + side * 0.6)) ** 1.5 + 0.02 * Math.sin(u * 31);
    const far = Math.abs(side) * (flat + hangs);
    const over = Math.max(0, far - flat);
    const crease = 0.011 * Math.sin(u * 21 + side * 4) * Math.sin(side * 7 + u * 9) + 0.006 * Math.sin(u * 47 - side * 13);
    const edge = Math.min(1, (1 - Math.abs(u - 0.5) * 2) * 9);
    return [Math.sign(side) * (Math.min(far, flat) + (over > 0 ? 0.012 + 0.012 * Math.sin(u * 60) * Math.min(1, over * 9) : 0)), top - 0.012 + (over > 0 ? -over : crease * edge + 0.008), z] as V3;
  }, { uvAt: (u, v) => spot('bed_top', 0.1 + u * 0.82, 0.05 + v * 0.9) });
  return b;
}

// --- The dresser ----------------------------------------------------------------------------------------------------

export const DRESSER = { wide: 1.1, high: 0.8, deep: 0.46 };
/** The drawers: from the floor to the middle, and how high they are. */
export const DRAWERS: [middle: number, high: number][] = [[0.665, 0.172], [0.453, 0.19], [0.233, 0.19]];
const DRAWER_WIDE = 0.964;
const front = (left: number, top: number, right: number, bottom: number): Part => ['dresser_front', left, top, right, bottom];

/** A chest of drawers, without its three drawers. */
export function drawDresser(): Builder {
  const { wide, high, deep } = DRESSER;
  const b = draw();
  const piece = (size: V3, at: V3) => {
    const part = (from: number, to: number, long: number): [number, number] => [0.5 + from / long, 0.5 + to / long];
    const [l, r] = part(at[0] - size[0] / 2, at[0] + size[0] / 2, wide);
    const [t, bottom] = [1 - (at[1] + size[1] / 2) / high, 1 - (at[1] - size[1] / 2) / high];
    const [f, k] = [0.5 - (at[2] + size[2] / 2) / deep, 0.5 - (at[2] - size[2] / 2) / deep];
    b.box(size, at, { gloss: 0.12, uv: faces(size, { x: ['dresser_side', f, t, k, bottom], y: ['dresser_top', l, 0.03, r, 0.95], z: front(l, t, r, bottom) }) });
  };
  piece([wide, 0.028, deep], [0, high - 0.014, 0]);
  for (const s of [-1, 1]) {
    piece([0.022, 0.69, deep - 0.04], [s * 0.519, 0.43, -0.008]);
    piece([0.048, 0.69, 0.024], [s * 0.505, 0.43, deep / 2 - 0.022]);
    for (const z of [deep / 2 - 0.035, -deep / 2 + 0.035]) piece([0.05, 0.1, 0.045], [s * 0.504, 0.05, z]);
    piece([0.1, 0.03, 0.02], [s * 0.43, 0.1, deep / 2 - 0.024]);
  }
  for (const [y, tall] of [[0.768, 0.03], [0.564, 0.028], [0.342, 0.03], [0.122, 0.03]]) piece([DRAWER_WIDE, tall, 0.022], [0, y, deep / 2 - 0.024]);
  b.box([wide - 0.04, 0.68, 0.012], [0, 0.43, -deep / 2 + 0.02], { color: 0x3a2a1e, uv: PLAIN });
  b.box([wide - 0.04, 0.012, deep - 0.06], [0, 0.115, 0], { color: 0x3a2a1e, uv: PLAIN });
  return b;
}

/** Drawer number `i`, from the top. The middle of its front is at 0. */
export function drawDrawer(i: number): Builder {
  const [middle, tall] = DRAWERS[i];
  const b = draw();
  const size: V3 = [DRAWER_WIDE - 0.006, tall - 0.004, 0.022];
  const v = (y: number) => 1 - (middle + y) / DRESSER.high;
  const side: Part = ['dresser_top', 0.1, 0.3, 0.9, 0.36];
  b.box(size, [0, 0, 0], { gloss: 0.12, uv: faces(size, { x: side, y: side, z: front(0.5 - size[0] / 2 / DRESSER.wide, v(size[1] / 2), 0.5 + size[0] / 2 / DRESSER.wide, v(-size[1] / 2)) }) });
  const pale = 0xc8ab84;
  const wood = (box: V3, at: V3) => b.box(box, at, { color: pale, uv: faces(box, { x: side, y: ['dresser_top', 0.2, 0.2, 0.8, 0.8], z: side }) });
  wood([0.93, 0.01, 0.38], [0, -tall / 2 + 0.012, -0.2]);
  for (const s of [-1, 1]) wood([0.012, tall - 0.05, 0.38], [s * 0.46, -0.014, -0.2]);
  wood([0.93, tall - 0.05, 0.012], [0, -0.014, -0.385]);
  // Brass handles over the painted ones.
  for (const x of [-0.304, 0.304]) {
    b.pipe([[x - 0.062, 0.003, 0.012], [x - 0.052, 0.002, 0.03], [x, -0.002, 0.036], [x + 0.052, 0.002, 0.03], [x + 0.062, 0.003, 0.012]], 0.0065, { sides: 7, color: BRASS, gloss: 0.4 });
    for (const s of [-0.062, 0.062]) b.rod(0.012, 0.005, [x + s, 0.003, 0.012], { turn: [90, 0, 0], sides: 9, color: BRASS, gloss: 0.4 });
  }
  return b;
}

// --- The workbench --------------------------------------------------------------------------------------------------

export const BENCH = { wide: 1.6, high: 0.883, deep: 0.5 };
export function drawBench(): Builder {
  const { wide, high, deep } = BENCH;
  const b = draw();
  const leg: Part = ['bench_front', 0.068, 0.2, 0.108, 0.98];
  const piece = (size: V3, at: V3, looks: { x?: Part; y?: Part; z?: Part }, turned = false) => b.box(size, at, {
    uv: faces(size, { x: looks.x ?? leg, y: looks.y ?? (turned ? leg : ['bench_top', 0.05, 0.05, 0.95, 0.4]), z: looks.z ?? leg }),
  });
  piece([wide, 0.095, deep], [0, high - 0.0475, 0], { x: ['bench_side', 0.01, 0.01, 0.99, 0.16], y: ['bench_top', 0, 0, 1, 1], z: ['bench_front', 0.005, 0.02, 0.995, 0.16] });
  for (const x of [-0.65, 0.65]) {
    for (const z of [-0.185, 0.185]) piece([0.085, high - 0.095, 0.085], [x, (high - 0.095) / 2, z], {}, true);
    piece([0.045, 0.08, 0.3], [x, 0.7, 0], { x: ['bench_top', 0.1, 0.3, 0.4, 0.45] });
    piece([0.05, 0.075, 0.3], [x, 0.2, 0], { x: ['bench_top', 0.5, 0.6, 0.8, 0.75] });
  }
  // The rail under its front edge stops at the drawer.
  for (const s of [-1, 1]) piece([0.4, 0.07, 0.035], [s * 0.415, 0.752, 0.19], { z: ['bench_top', 0.1, 0.3, 0.45, 0.45] });
  for (const s of [-1, 1]) piece([0.02, 0.1, 0.36], [s * 0.225, 0.738, 0], { x: ['bench_top', 0.1, 0.3, 0.4, 0.45] });
  piece([1.32, 0.04, 0.4], [0, 0.255, 0], { y: ['bench_top', 0.03, 0.52, 0.97, 0.98], z: ['bench_front', 0.11, 0.63, 0.89, 0.7] });
  return b;
}

/** The drawer of the bench: its size, the height of its middle, and where its front is. */
export const BENCH_DRAWER = { wide: 0.42, high: 0.13, deep: 0.36, middle: 0.72, front: 0.25 };
/** The drawer, open at the top. The middle of its front is at 0. */
export function drawBenchDrawer(): Builder {
  const { wide, high, deep } = BENCH_DRAWER;
  const b = draw();
  const inside: Part = ['bench_top', 0.1, 0.52, 0.6, 0.72];
  const piece = (size: V3, at: V3, front: Part = inside) => b.box(size, at, { uv: faces(size, { x: inside, y: inside, z: front }) });
  piece([wide, high, 0.022], [0, 0, -0.011], ['bench_front', 0.372, 0.185, 0.628, 0.35]);
  piece([wide - 0.03, 0.012, deep], [0, -high / 2 + 0.008, -deep / 2]);
  for (const s of [-1, 1]) piece([0.014, high - 0.03, deep], [s * (wide / 2 - 0.018), -0.012, -deep / 2]);
  piece([wide - 0.04, high - 0.03, 0.014], [0, -0.012, -deep + 0.008]);
  return b.pipe([[-0.045, 0.005, 0], [-0.036, 0.002, 0.018], [0.036, 0.002, 0.018], [0.045, 0.005, 0]], 0.006, { sides: 6, color: 0x2f2b28, uv: PLAIN });
}

// --- The electric meter ---------------------------------------------------------------------------------------------

/** The meter without its glass, 24 cm wide. The wall is at z 0 and the middle of the round part is at 0. */
export function drawMeter(): Builder {
  const step = 0.24 / 181; // metres for each point of the picture
  const at = (x: number, y: number, z: number): V3 => [(x - 499.5) * step, (357 - y) * step, z];
  const b = draw();
  b.lathe([[0.117, 0], [0.12, 0.006], [0.12, 0.042], [0.114, 0.05], [0.106, 0.05], [0.104, 0.036], [0, 0.036]], [0, 0, 0], { turn: [90, 0, 0], sides: 26 });
  for (const [x, y] of [[421, 287], [578, 287], [421, 432], [578, 432]]) b.box([0.034, 0.034, 0.016], at(x, y, 0.008), {});
  b.box([112 * step, 40 * step, 0.055], at(500, 453, 0.0275), {});
  b.box([119 * step, 70 * step, 0.004], at(499.5, 320, 0.116), {});
  b.box([66 * step, 25 * step, 0.014], at(499, 412, 0.1), {});
  b.box([110 * step, 34 * step, 0.03], at(499, 400, 0.055), {});
  const look = slide('meter_front', (p) => 0.5 + p.x / 0.24, (p) => (89 - p.y / step) / 205);
  const side = slide('meter_side', (p) => p.z / 0.24, (p) => (89 - p.y / step) / 205);
  b.project((p, n) => (n.z > 0.4 ? look : side)(p, n));
  // The wheel that goes round, its axle, the magnets with their copper coils, and the posts that hold the dials.
  b.rod(0.08, 0.003, at(499.5, 370, 0.078), { sides: 28, color: 0xb4b7ba, gloss: 0.5 });
  b.rod(0.004, 0.09, at(499.5, 376, 0.078), { sides: 6, color: 0x9a9da0, gloss: 0.4 });
  for (const x of [453, 546]) {
    b.rod(0.013, 0.03, at(x, 387, 0.085), { sides: 9, color: 0x8a4a2c, gloss: 0.2 });
    const s = Math.sign(x - 499);
    b.pipe([at(x, 398, 0.085), at(x + s * 22, 392, 0.08), at(x + s * 25, 366, 0.078), at(x + s * 20, 344, 0.075), at(x, 346, 0.075)], 0.008, { sides: 6, color: 0x77797b, gloss: 0.3 });
  }
  for (const x of [448, 551]) for (const y of [300, 346]) b.rod(0.0035, 0.08, at(x, y, 0.076), { turn: [90, 0, 0], sides: 6, color: 0x8c8e90, gloss: 0.4 });
  for (const r of [0.018, 0.012]) b.rod(r, 0.004, at(499.5 + r * 900, 350, 0.085), { turn: [90, 0, 0], sides: 12, color: BRASS, gloss: 0.4 });
  for (const x of [455, 477, 500, 522, 544]) b.rod(0.006, 0.006, at(x, 460, 0.057), { turn: [90, 0, 0], sides: 8, color: BRASS, gloss: 0.4 });
  return b.shade((p, n) => (Math.hypot(p.x, p.y) < 0.105 && p.z < 0.06 && n.z > 0 ? 0.16 : 1) * (n.y < -0.5 ? 0.6 : 1));
}

/** The glass that goes over it. */
export function drawMeterGlass(): Builder {
  return draw().lathe([[0.112, 0.048], [0.113, 0.056], [0.106, 0.06], [0.1, 0.066], [0.098, 0.12], [0.096, 0.146], [0.086, 0.162], [0.066, 0.168], [0, 0.17]], [0, 0, 0], { turn: [90, 0, 0], sides: 26, color: 0xc4d6cd, gloss: 0.5, uv: PLAIN });
}
