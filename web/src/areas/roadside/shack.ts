import { Color } from 'three';
import type { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import type { V3 } from '../../engine/shapes';
import { GO_AWAY, onSheet, PLY, spread, STEEL } from '../../objects/truckSheet';
import { drawMeter, drawMeterGlass } from '../../objects/furniture';
import { LAYOUT } from './layout';
import { board } from './wood';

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
export function drawShack(wood: Builder, sheet: Builder, baker: Baker) {
  const [w0, s0] = [wood.corners, sheet.corners];
  windows(wood, sheet);
  roof(sheet);
  porch(wood, sheet);
  fittings(wood, sheet);
  junk(wood);
  // Under the porch, light comes back from the floor and the walls.
  const thrown = new Color(0.13, 0.115, 0.095);
  wood.shade((at, normal) => baker.light(at, normal).add(thrown), w0);
  sheet.shade((at, normal) => baker.light(at, normal).add(thrown), s0);
}

function windows(b: Builder, sheet: Builder) {
  const { from, to, low, high } = SIDE_WINDOW;
  const south = (a: number, y: number, out: number): V3 => [WEST + a, y, SOUTH + out];
  const west = (a: number, y: number, out: number): V3 => [WEST - out, y, NORTH + a];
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
}

function roof(sheet: Builder) {
  const { x, z } = house;
  const tilt = Math.atan(SLOPE) * 180 / Math.PI;
  // Stovepipe with its hat.
  const pipe: V3 = [x + 0.1, RIDGE + 0.1, z - 0.75];
  sheet.rod(0.09, 0.95, pipe, { sides: 14, color: 0x6a5a4e, uv: onSheet(STEEL) }).rod(0.12, 0.04, [pipe[0], pipe[1] + 0.47, pipe[2]], { sides: 14, color: 0x4a3e36 });
  sheet.rod(0.17, 0.03, [pipe[0], RIDGE - 0.36, pipe[2]], { turn: [-tilt, 0, 0], sides: 14, color: 0x7c7f80 });
}

function porch(b: Builder, sheet: Builder) {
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
export const METER: V3 = [WEST - 0.027, 1.42, NORTH + 0.62];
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
