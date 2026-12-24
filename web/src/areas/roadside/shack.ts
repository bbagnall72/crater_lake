import { Color, Vector3 } from 'three';
import type { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import type { V3 } from '../../engine/shapes';
import { GO_AWAY, onSheet, PLY, spread, STEEL } from '../../truckLook';
import { drawMeter, drawMeterGlass } from '../../objects/furniture';
import { dice, LAYOUT } from './layout';
import { board, siding } from './wood';

const { house } = LAYOUT;
export const FLOOR = house.floor;
export const THICK = 0.12;
export const [WEST, EAST] = [house.x - house.width / 2, house.x + house.width / 2];
export const [NORTH, SOUTH] = [house.z - house.depth / 2, house.z + house.depth / 2];
export const PORCH = SOUTH + house.porch;
const { eave: EAVE, ridge: RIDGE } = house;
const SLOPE = (RIDGE - EAVE) / (house.depth / 2);
/** The porch roof: height at the wall and at its outer edge. */
const [HIGH, LOW] = [2.7, 2.38];
const EDGE = PORCH + 0.28;

/** A hole in a wall: metres from the west or north end of that wall, and heights above the ground. */
export interface Opening { from: number; to: number; low: number; high: number }
export const DOOR: Opening = { from: 3.12, to: 4.02, low: FLOOR, high: FLOOR + 2.06 };
export const FRONT_WINDOW: Opening = { from: 5.3, to: 6.15, low: 1.15, high: 2.25 };
export const SIDE_WINDOW: Opening = { from: 2.15, to: 3.75, low: 1.1, high: 2.3 };

/** Covers a wall with squares of about this size, leaving out the holes. `place` turns metres along and up into a place. */
export function wall(b: Builder, long: number, low: number, high: number, holes: Opening[], place: (along: number, up: number) => V3, look: { color: number; cell?: number; flip?: boolean }) {
  const cuts = (ends: number[]) => [...new Set(ends)].sort((p, q) => p - q);
  const xs = cuts([0, long, ...holes.flatMap((h) => [h.from, h.to])]);
  const ys = cuts([low, high, ...holes.flatMap((h) => [h.low, h.high])]).filter((y) => y >= low && y <= high);
  const { color, cell = 0.4, flip = false } = look;
  for (let i = 1; i < xs.length; i++) {
    for (let j = 1; j < ys.length; j++) {
      const [x0, x1, y0, y1] = [xs[i - 1], xs[i], ys[j - 1], ys[j]];
      if (holes.some((h) => x0 >= h.from - 1e-4 && x1 <= h.to + 1e-4 && y0 >= h.low - 1e-4 && y1 <= h.high + 1e-4)) continue;
      const at = (u: number) => (flip ? x1 + (x0 - x1) * u : x0 + (x1 - x0) * u);
      b.surface(Math.ceil((x1 - x0) / cell), Math.ceil((y1 - y0) / cell), (u, v) => place(at(u), y0 + (y1 - y0) * v), {
        color, uvAt: (u, v) => siding(at(u), y0 + (y1 - y0) * v),
      });
    }
  }
}

/** Everything that keeps light away from the outside of the house. */
export function shackBlocks(baker: Baker) {
  const { x, z, width, depth } = house;
  baker.block([width - 0.02, EAVE - 0.02, depth - 0.02], [x, EAVE / 2, z]);
  const tilt = (Math.atan(SLOPE) * 180) / Math.PI;
  const long = Math.hypot(depth / 2 + 0.3, (depth / 2 + 0.3) * SLOPE);
  for (const s of [-1, 1]) baker.block([width + 0.7, 0.03, long], [x, RIDGE + 0.05 - ((depth / 2 + 0.3) * SLOPE) / 2, z + (s * (depth / 2 + 0.3)) / 2], [s * tilt, 0, 0]);
  baker.block([width - 0.02, 1.2, depth * 0.5], [x, EAVE + 0.5, z]);
  const run = EDGE - SOUTH;
  baker.block([width + 0.4, 0.03, Math.hypot(run, HIGH - LOW)], [x, (HIGH + LOW) / 2, (SOUTH + EDGE) / 2], [(Math.atan((HIGH - LOW) / run) * 180) / Math.PI, 0, 0]);
  baker.block([width, 0.06, house.porch], [x, FLOOR - 0.06, SOUTH + house.porch / 2]);
  for (const px of posts()) baker.block([0.12, 2.1, 0.12], [px, 1.3, PORCH - 0.1]);
  baker.block([60, 0.1, 60], [x, -0.06, z]);
}

export const posts = () => [0, 1, 2, 3].map((i) => WEST + 0.1 + (i * (house.width - 0.2)) / 3);

/**
 * The outside of the shack, after docs/art_reference/01.old shack: grey-brown boards, a rusty tin roof, a porch on the
 * south side, and the gable with the painted board toward the road.
 */
export function drawShack(wood: Builder, tin: Builder, sheet: Builder, baker: Baker) {
  const [w0, t0, s0] = [wood.corners, tin.corners, sheet.corners];
  walls(wood);
  windows(wood, sheet);
  roof(tin, wood, sheet);
  porch(wood, sheet);
  fittings(wood, sheet);
  junk(wood);
  // Under the porch, light comes back from the floor and the walls.
  const thrown = new Color(0.13, 0.115, 0.095);
  wood.shade((at, normal) => baker.light(at, normal).add(thrown), w0);
  tin.shade(baker.light, t0);
  sheet.shade((at, normal) => baker.light(at, normal).add(thrown), s0);
}

const WALL = 0xe6d9cc;

function walls(b: Builder) {
  const { width, depth, z } = house;
  wall(b, width, 0.12, EAVE, [DOOR, FRONT_WINDOW], (a, y) => [WEST + a, y, SOUTH], { color: 0xffffff });
  wall(b, width, 0.12, EAVE, [], (a, y) => [WEST + a, y, NORTH], { color: WALL, flip: true, cell: 0.8 });
  wall(b, depth, 0.12, EAVE, [SIDE_WINDOW], (a, y) => [WEST, y, NORTH + a], { color: WALL, cell: 0.3 });
  wall(b, depth, 0.12, EAVE, [], (a, y) => [EAST, y, NORTH + a], { color: WALL, flip: true, cell: 0.6 });
  for (const [x, s] of [[WEST, 1], [EAST, -1]]) {
    const at = (u: number, v: number): V3 => [x, EAVE + (RIDGE - EAVE) * v, z + s * (u - 0.5) * depth * (1 - v)];
    b.surface(12, 9, at, { color: WALL, uvAt: (u, v) => { const p = at(u, v); return siding(p[2] - NORTH, p[1]); } });
  }
  // Corner boards, the sill, and boards that have come loose.
  for (const x of [WEST, EAST]) for (const zz of [NORTH, SOUTH]) {
    const [sx, sz] = [x === WEST ? -1 : 1, zz === NORTH ? -1 : 1];
    board(b, [0.025, EAVE - 0.1, 0.11], [x + sx * 0.012, EAVE / 2 + 0.05, zz - sz * 0.04], { color: 0xd8c4b0 });
    board(b, [0.11, EAVE - 0.1, 0.025], [x - sx * 0.04, EAVE / 2 + 0.05, zz + sz * 0.012], { color: 0xcdb9a5 });
  }
  for (const zz of [NORTH - 0.01, SOUTH + 0.01]) board(b, [width + 0.04, 0.16, 0.05], [house.x, 0.1, zz], { color: 0x9a8674 });
  for (const x of [WEST - 0.01, EAST + 0.01]) board(b, [0.05, 0.16, depth], [x, 0.1, z], { color: 0x9a8674 });
  for (const [a, y, long, lean] of [[0.75, 2.06, 1.1, 1.5], [4.5, 0.62, 1.7, -1], [1.2, 0.5, 1.5, 2.2], [4.35, 2.9, 1.0, -2.5], [2.4, 3.42, 1.1, 1.6]]) {
    board(b, [0.022, 0.115, long], [WEST - 0.018, y, NORTH + a], { turn: [lean, 0, -5], color: 0xe6cfb6 });
  }
  for (const [a, y, long] of [[1.55, 0.5, 0.9], [4.4, 1.5, 0.7]]) board(b, [0.012, 0.1, long], [WEST - 0.003, y, NORTH + a], { color: 0x241c17 }); // gaps where one is missing
}

/** Frames, broken panes, and boards nailed over them. */
function windows(b: Builder, sheet: Builder) {
  const trim = 0xcfc0ae;
  const frame = (hole: Opening, place: (a: number, y: number, out: number) => V3, size: (a: number, y: number, deep: number) => V3) => {
    const [a, y] = [(hole.from + hole.to) / 2, (hole.low + hole.high) / 2];
    const [wide, high] = [hole.to - hole.from, hole.high - hole.low];
    for (const end of [hole.from - 0.04, hole.to + 0.04]) board(b, size(0.1, high + 0.22, 0.035), place(end, y, 0.017), { color: trim });
    board(b, size(wide + 0.3, 0.12, 0.04), place(a, hole.high + 0.06, 0.02), { color: trim });
    if (hole !== DOOR) board(b, size(wide + 0.34, 0.06, 0.12), place(a, hole.low - 0.03, 0.03), { color: trim });
    // The sides of the hole.
    for (const end of [hole.from + 0.01, hole.to - 0.01]) board(b, size(0.03, high, THICK), place(end, y, -THICK / 2), { color: 0x8d7c6c });
    board(b, size(wide, 0.03, THICK), place(a, hole.high - 0.01, -THICK / 2), { color: 0x7d6d5e });
  };
  const south = (a: number, y: number, out: number): V3 => [WEST + a, y, SOUTH + out];
  const wide = (a: number, y: number, deep: number): V3 => [a, y, deep];
  frame(DOOR, south, wide);
  frame(FRONT_WINDOW, south, wide);
  const west = (a: number, y: number, out: number): V3 => [WEST - out, y, NORTH + a];
  const deep = (a: number, y: number, d: number): V3 => [d, y, a];
  frame(SIDE_WINDOW, west, deep);
  // The middle post, the bars, and what is left of the glass.
  const { from, to, low, high } = SIDE_WINDOW;
  board(b, deep(0.09, high - low, 0.07), west((from + to) / 2, (low + high) / 2, -0.02), { color: trim });
  board(b, deep(0.75, 0.045, 0.04), west(to - 0.38, (low + high) / 2 + 0.05, -0.04), { color: trim });
  board(b, wide(0.85, 0.045, 0.04), south((FRONT_WINDOW.from + FRONT_WINDOW.to) / 2, 1.72, -0.04), { color: trim });
  const shard = (points: V3[]) => {
    const [p, q, r] = points;
    sheet.quad([p, q, r, r], { color: 0x8f9a9c }).quad([q, p, r, r], { color: 0x59605f });
  };
  shard([west(to - 0.03, high - 0.03, -0.05), west(to - 0.3, high - 0.03, -0.05), west(to - 0.03, high - 0.36, -0.05)]);
  shard([west(to - 0.7, low + 0.02, -0.05), west(to - 0.45, low + 0.02, -0.05), west(to - 0.7, low + 0.2, -0.05)]);
  shard([south(5.33, 2.22, -0.05), south(5.33, 1.95, -0.05), south(5.6, 2.22, -0.05)]);
  // Boards over the northern half of the side window.
  for (const [y, long, lean, shift] of [[1.2, 0.98, 2, 0.02], [1.4, 1.05, -3, -0.04], [1.72, 1.0, 1.5, 0], [1.95, 1.12, -5, 0.05], [2.2, 1.02, 3, -0.02]]) {
    board(b, [0.024, 0.15, long], west(from + 0.36 + shift, y, 0.055), { turn: [lean, 0, 0], color: 0xe4d6c6 });
  }
  // Inside the front window it is black: it has been boarded up from within.
  sheet.quad([south(FRONT_WINDOW.from, FRONT_WINDOW.low, -THICK), south(FRONT_WINDOW.to, FRONT_WINDOW.low, -THICK), south(FRONT_WINDOW.to, FRONT_WINDOW.high, -THICK), south(FRONT_WINDOW.from, FRONT_WINDOW.high, -THICK)], { color: 0x15110e });
}

/** A sheet of tin with waves. `at` gives a place for metres along (0 at the west end) and 0 to 1 from the top down. */
function sheetOfTin(tin: Builder, long: number, start: V3, end: V3, part: [number, number], shift: number) {
  const from = new Vector3(...start);
  const to = new Vector3(...end);
  const down = to.clone().sub(from);
  const flip = down.z < 0;
  const normal = new Vector3(1, 0, 0).cross(down).normalize();
  if (normal.y < 0) normal.negate();
  const waves = Math.round(long * 12);
  const first = tin.corners;
  tin.surface(waves * 4, 3, (u, v) => {
    const a = (flip ? 1 - u : u) * long;
    const p = from.clone().addScaledVector(down, 1 - v).addScaledVector(normal, 0.011 * Math.sin(a * 24 * Math.PI));
    return [p.x + a, p.y, p.z];
  }, { uvAt: (u, v) => [((flip ? 1 - u : u) * long) / 8 + shift, part[0] + (part[1] - part[0]) * (1 - v)] });
  // The waves are in the picture already, so the light falls as on a flat sheet.
  for (let i = first * 3; i < tin.normals.length; i += 3) tin.normals.splice(i, 3, normal.x, normal.y, normal.z);
}

function roof(tin: Builder, b: Builder, sheet: Builder) {
  const { x, z, width, depth } = house;
  const long = width + 0.7;
  const [top, reach] = [RIDGE + 0.09, depth / 2 + 0.3];
  sheetOfTin(tin, long, [WEST - 0.35, top, z], [WEST - 0.35, top - reach * SLOPE, z + reach], [0.02, 0.98], 0);
  sheetOfTin(tin, long, [WEST - 0.35, top, z], [WEST - 0.35, top - reach * SLOPE, z - reach], [0.98, 0.02], 0.3);
  sheetOfTin(tin, width + 0.45, [WEST - 0.22, HIGH, SOUTH - 0.02], [WEST - 0.22, LOW, EDGE], [0.45, 0.98], 0.25);
  sheet.box([long, 0.025, 0.16], [x, top + 0.022, z], { color: 0x9da1a3, uv: onSheet(STEEL) });
  // Underneath: boards on rafters, and trim along the slanted ends.
  const tilt = (Math.atan(SLOPE) * 180) / Math.PI;
  const slant = Math.hypot(reach, reach * SLOPE);
  const middle = top - (reach * SLOPE) / 2;
  for (const s of [-1, 1]) {
    for (const ex of [WEST - 0.33, EAST + 0.33]) board(b, [0.035, 0.13, slant], [ex, middle - 0.09, z + (s * reach) / 2], { turn: [s * tilt, 0, 0], color: 0xb7a392 });
    board(b, [long - 0.05, 0.02, slant], [x, middle - 0.035, z + (s * reach) / 2], { turn: [s * tilt, 0, 0], color: 0x6b5a4c });
    for (let i = 0; i < 9; i++) board(b, [0.05, 0.1, 0.42], [WEST + 0.05 + (i * (width - 0.1)) / 8, EAVE - 0.075, z + s * (depth / 2 + 0.12)], { turn: [s * tilt, 0, 0], color: 0x8f7c6b });
  }
  const run = EDGE - SOUTH;
  const lean = (Math.atan((HIGH - LOW) / run) * 180) / Math.PI;
  const deep = Math.hypot(run, HIGH - LOW);
  board(b, [width + 0.4, 0.015, deep - 0.03], [x, (HIGH + LOW) / 2 - 0.025, (SOUTH + EDGE) / 2], { turn: [lean, 0, 0], color: 0x55473c });
  for (let i = 0; i < 10; i++) board(b, [0.05, 0.1, deep - 0.08], [WEST - 0.1 + (i * (width + 0.2)) / 9, (HIGH + LOW) / 2 - 0.08, (SOUTH + EDGE) / 2], { turn: [lean, 0, 0], color: 0x9a8674 });
  board(b, [width + 0.3, 0.14, 0.07], [x, 2.27, PORCH - 0.1], { color: 0xb09d8a });
  // Stovepipe with its hat.
  const pipe: V3 = [x + 0.1, RIDGE + 0.1, z - 0.75];
  sheet.rod(0.09, 0.95, pipe, { sides: 14, color: 0x6a5a4e, uv: onSheet(STEEL) }).rod(0.12, 0.04, [pipe[0], pipe[1] + 0.47, pipe[2]], { sides: 14, color: 0x4a3e36 });
  sheet.rod(0.17, 0.03, [pipe[0], RIDGE - 0.36, pipe[2]], { turn: [-tilt, 0, 0], sides: 14, color: 0x7c7f80 });
}

function porch(b: Builder, sheet: Builder) {
  const roll = dice(31);
  const { x, width, porch: deep } = house;
  const count = 46;
  for (let i = 0; i < count; i++) {
    const wide = width / count;
    if (i === 38) continue; // one is missing
    const long = deep - 0.02 + roll() * 0.1;
    board(b, [wide - 0.012, 0.03, long], [WEST + (i + 0.5) * wide, FLOOR - 0.016 - roll() * 0.004, SOUTH + long / 2], { color: [0xf0dfcc, 0xdac6b2, 0xe8d8c6, 0xc7b29d][Math.floor(roll() * 4)] });
  }
  board(b, [width, 0.13, 0.045], [x, FLOOR - 0.1, PORCH - 0.05], { color: 0xa89480 });
  sheet.quad([[WEST, 0, PORCH - 0.2], [EAST, 0, PORCH - 0.2], [EAST, FLOOR - 0.04, PORCH - 0.2], [WEST, FLOOR - 0.04, PORCH - 0.2]], { color: 0x0d0b0a, cells: [10, 1] });
  for (const px of posts()) {
    sheet.box([0.24, 0.2, 0.2], [px, 0.08, PORCH - 0.1], { color: 0x8b8378, uv: onSheet(STEEL) });
    board(b, [0.1, 1.94, 0.1], [px, FLOOR + 0.96, PORCH - 0.1], { color: 0xd3bfab });
  }
  const [, second, third] = posts();
  // A brace that has come down, one that has not, and the step.
  board(b, [0.09, 1.45, 0.035], [third + 0.55, FLOOR + 0.44, PORCH - 0.13], { turn: [0, 0, 56], color: 0xdcc8b2 });
  board(b, [0.07, 0.75, 0.035], [second - 0.24, 1.98, PORCH - 0.1], { turn: [0, 0, 45], color: 0xb8a591 });
  const door = WEST + (DOOR.from + DOOR.to) / 2;
  board(b, [1.5, 0.04, 0.28], [door, 0.15, PORCH + 0.16], { color: 0xd8c4ae });
  for (const s of [-0.65, 0.65]) board(b, [0.05, 0.14, 0.26], [door + s, 0.06, PORCH + 0.15], { color: 0x9a8672 });
  // The window west of the door is behind a sheet of plywood.
  plate(sheet, [WEST + 1.15, 0.72, SOUTH + 0.05], [1.12, 1.45], spread(PLY), 1.2);
  for (const s of [0, 1]) board(b, [0.09, 1.65, 0.03], [WEST + 1.08 + s * 1.26, 1.45, SOUTH + 0.015], { color: 0xc6b3a0 });
}

/** A flat board facing south, from its lower left corner, a little crooked. */
function plate(sheet: Builder, [x, y, z]: V3, [w, h]: [number, number], uvAt: (u: number, v: number) => [number, number], lean: number) {
  const t = (lean * Math.PI) / 180;
  const at = (u: number, v: number): V3 => [x + u * w * Math.cos(t) - v * h * Math.sin(t), y + u * w * Math.sin(t) + v * h * Math.cos(t), z];
  sheet.quad([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], { uvAt, cells: [4, 5] });
  sheet.box([w - 0.01, h - 0.01, 0.02], [x + w / 2 - h * Math.sin(t) * 0.5, y + h / 2, z - 0.012], { turn: [0, 0, lean], color: 0x5a3f2d });
}

/** The painted board, the vent, the meter with its pipe. All on the side toward the road. */
function fittings(b: Builder, sheet: Builder) {
  const x = WEST;
  const [z0, y0, wide, high] = [SOUTH - 1.62, 1.32, 1.5, 1.32];
  const at = (u: number, v: number): V3 => [x - 0.06, y0 + v * high + u * 0.03, z0 + u * wide - v * 0.02];
  sheet.quad([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], { uvAt: spread(GO_AWAY), cells: [5, 5] });
  sheet.box([0.03, high - 0.02, wide - 0.02], [x - 0.04, y0 + high / 2 + 0.015, z0 + wide / 2 - 0.01], { turn: [-1.2, 0, 0], color: 0x4a3426 });
  // Vent with slats, high in the gable.
  const vent: V3 = [x - 0.02, 3.72, house.z];
  sheet.box([0.03, 0.42, 0.36], vent, { color: 0x1c1612 });
  for (let i = 0; i < 6; i++) board(b, [0.05, 0.05, 0.36], [x - 0.045, 3.56 + i * 0.066, house.z], { turn: [0, 0, -35], color: 0xb09b88 });
  for (const s of [-1, 1]) board(b, [0.05, 0.5, 0.06], [x - 0.04, 3.72, house.z + s * 0.21], { color: 0xc9b5a1 });
  for (const s of [-1, 1]) board(b, [0.05, 0.06, 0.48], [x - 0.04, 3.72 + s * 0.24, house.z], { color: 0xc9b5a1 });
  // The pipe up to where the wire arrives, past the meter (see `meter`).
  const mz = METER[2];
  board(b, [0.03, 0.42, 0.34], [x - 0.012, METER[1] - 0.03, mz], { color: 0xa5937f });
  sheet.rod(0.022, 1.55, [x - 0.05, 2.32, mz], { sides: 6, color: 0x9a9d9b }).rod(0.022, 1.2, [x - 0.05, 0.62, mz], { sides: 6, color: 0x8a8d8b });
  sheet.pipe([[x - 0.05, 3.08, mz], [x - 0.12, 3.3, mz + 0.25], [x - 0.3, 3.75, house.z - 0.4], [x - 0.25, 4.08, house.z - 0.2]], 0.012, { color: 0x2b2a29 });
}

/** The electric meter on the west wall: its middle, on a board. */
const METER: V3 = [WEST - 0.027, 1.42, NORTH + 0.62];
/** The meter and the glass over it. */
export function meter(baker: Baker): [Builder, Builder] {
  const thrown = new Color(0.1, 0.09, 0.075);
  return [drawMeter(), drawMeterGlass()].map((part) => new Builder().join(part, METER, [0, -90, 0]).shade((at, normal) => baker.light(at, normal).add(thrown))) as [Builder, Builder];
}

/** Boards that fell off, on the ground beside the house and by the porch. */
function junk(b: Builder) {
  for (const [x, z, long, turn, lift] of [
    [WEST - 0.75, NORTH + 2.2, 1.3, 12, 0], [WEST - 0.95, NORTH + 2.9, 1.0, -34, 0.02], [WEST - 0.6, NORTH + 3.7, 1.5, 4, 0], [WEST - 1.2, SOUTH - 0.9, 0.8, 60, 0],
    [EAST - 0.6, PORCH + 0.8, 1.7, 75, 0], [EAST - 0.2, PORCH + 0.95, 1.2, 98, 0.025], [WEST + 1.1, PORCH + 0.75, 1.1, 66, 0], [WEST - 0.9, NORTH + 1.2, 0.7, -70, 0],
  ]) board(b, [0.13, 0.025, long], [x, 0.018 + lift, z], { turn: [lift * 60, turn, 2], color: 0xe2d0bc });
  for (const [x, lean] of [[EAST - 0.45, 14], [EAST - 0.25, 17], [EAST - 0.75, 11]]) board(b, [0.12, 1.9, 0.025], [x, FLOOR + 0.92, SOUTH + 0.3], { turn: [-lean, 0, 3], color: 0xcdb9a4 });
}

/** Keeps the player and loose things out of the walls. The house is measured from the middle of its floor. */
export function shackSolids(block: (box: V3, at: V3, turn?: V3) => void) {
  const { x, z, width, depth, porch: deep } = house;
  const middle = EAVE / 2 + 0.2;
  const run = (from: number, to: number, low: number, high: number, alongX: boolean, line: number) => {
    const [size, at] = [to - from, (from + to) / 2];
    block(alongX ? [size, high - low, THICK] : [THICK, high - low, size], alongX ? [WEST + at, (low + high) / 2, line] : [line, (low + high) / 2, NORTH + at]);
  };
  const holed = (holes: Opening[], long: number, alongX: boolean, line: number) => {
    let done = 0;
    for (const { from, to, low, high } of holes) {
      run(done, from, 0, EAVE, alongX, line);
      if (low > FLOOR) run(from, to, 0, low, alongX, line);
      run(from, to, high, EAVE, alongX, line);
      done = to;
    }
    run(done, long, 0, EAVE, alongX, line);
  };
  holed([DOOR, FRONT_WINDOW], width, true, SOUTH - THICK / 2);
  holed([SIDE_WINDOW], depth, false, WEST + THICK / 2);
  block([width, EAVE, THICK], [x, EAVE / 2, NORTH + THICK / 2]);
  block([THICK, EAVE, depth], [EAST - THICK / 2, EAVE / 2, z]);
  block([width, FLOOR, depth], [x, FLOOR / 2, z]);
  block([width, FLOOR, deep], [x, FLOOR / 2, SOUTH + deep / 2]);
  block([1.5, 0.17, 0.3], [WEST + (DOOR.from + DOOR.to) / 2, 0.085, PORCH + 0.16]);
  block([width + 0.4, 0.1, depth + 0.4], [x, EAVE + 0.05, z]);
  block([width + 0.4, 0.05, EDGE - SOUTH], [x, (HIGH + LOW) / 2, (SOUTH + EDGE) / 2], [9, 0, 0]);
  for (const px of posts()) block([0.12, 2, 0.12], [px, middle, PORCH - 0.1]);
}
