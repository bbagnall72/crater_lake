import { AdditiveBlending, Mesh, MeshBasicMaterial, PlaneGeometry, type Material } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import { onSheet, PLAIN, STEEL } from '../../truckLook';
import { LAYOUT } from './layout';
import { DOOR, EAST, FLOOR, NORTH, SIDE_WINDOW, SOUTH, THICK, wall, WEST, type Opening } from './shack';
import { board, siding } from './wood';

const { house } = LAYOUT;
export const HEIGHT = house.eave - FLOOR;
/** The wall between the two rooms, and the way through it, as metres from the middle of the house. */
export const WALL_X = 0.9;
export const WAY = [0.8, 1.8];

/** A place in the house, measured from the middle of its floor. */
export const inHouse = (dx: number, y: number, dz: number): V3 => [house.x + dx, FLOOR + y, house.z + dz];

const PAPER = 0xb9ae9c;
const SHABBY = 0xcdb79d;

/**
 * Both rooms with everything in them that does not move, in two drawings: wood and the rest. Lamps, the flashlight and
 * `area.dim` light them; how closed-in each corner is, is in the colours.
 */
export function addInterior(area: Area, woodPaint: Material, sheetPaint: Material) {
  const [wood, rest] = [new Builder(), new Builder(onSheet(PLAIN))];
  const { width, depth, x, z } = house;
  const [w, e, n, s] = [WEST + THICK, EAST - THICK, NORTH + THICK, SOUTH - THICK];
  const top = FLOOR + HEIGHT;
  // Walls, seen from inside. Boarded, once painted.
  wall(wood, width, FLOOR, top, [DOOR], (a, y) => [WEST + a, y, s], { color: PAPER, flip: true });
  wall(wood, width, FLOOR, top, [], (a, y) => [WEST + a, y, n], { color: PAPER });
  wall(wood, depth, FLOOR, top, [SIDE_WINDOW], (a, y) => [w, y, NORTH + a], { color: PAPER, flip: true });
  wall(wood, depth, FLOOR, top, [], (a, y) => [e, y, NORTH + a], { color: PAPER });
  const way: Opening = { from: WAY[0] + depth / 2, to: WAY[1] + depth / 2, low: FLOOR, high: FLOOR + 2.05 };
  wall(wood, depth, FLOOR, top, [way], (a, y) => [x + WALL_X - 0.06, y, NORTH + a], { color: PAPER });
  wall(wood, depth, FLOOR, top, [way], (a, y) => [x + WALL_X + 0.06, y, NORTH + a], { color: PAPER, flip: true });
  for (const dz of WAY) board(wood, [0.17, 2.1, 0.06], inHouse(WALL_X, 1.05, dz + (dz === WAY[0] ? -0.01 : 0.01)), { color: SHABBY });
  board(wood, [0.17, 0.08, 1.14], inHouse(WALL_X, 2.08, (WAY[0] + WAY[1]) / 2), { color: SHABBY });
  // Floor boards from west to east, and the ceiling with its beams.
  wood.quad([[w, FLOOR + 0.004, s], [e, FLOOR + 0.004, s], [e, FLOOR + 0.004, n], [w, FLOOR + 0.004, n]], { cells: [18, 14], color: 0xe0c6a8, uvAt: (u, v) => siding(u * (e - w), v * (s - n) * 0.8) });
  wood.quad([[w, top, n], [e, top, n], [e, top, s], [w, top, s]], { cells: [14, 10], color: 0x94826f, uvAt: (u, v) => siding(u * (e - w) + 1.3, v * (s - n)) });
  for (let i = 0; i < 6; i++) board(wood, [0.09, 0.12, s - n], [w + 0.5 + i * 1.25, top - 0.06, z], { color: 0xa08c78 });
  // Boards nailed over the front window from within, and skirting.
  for (let i = 0; i < 6; i++) board(wood, [1.15, 0.19, 0.025], [WEST + 5.72 + (i % 2) * 0.05, 1.18 + i * 0.205, s - 0.02], { turn: [0, 0, (i % 3) - 1], color: 0xd6c2aa });
  for (const dz of [n + 0.012, s - 0.012]) board(wood, [e - w, 0.1, 0.02], [x, FLOOR + 0.05, dz], { color: 0x9b8874 });
  livingRoom(wood, rest);
  generatorRoom(wood, rest);

  const baker = new Baker([0, 1, 0], {} as never);
  baker.block([width, 0.1, depth], [x, FLOOR - 0.05, z]).block([width, 0.1, depth], [x, top + 0.05, z]);
  baker.block([width, HEIGHT, 0.1], [x, FLOOR + HEIGHT / 2, NORTH + 0.06]).block([width, HEIGHT, 0.1], [x, FLOOR + HEIGHT / 2, SOUTH - 0.06]);
  baker.block([0.1, HEIGHT, depth], [WEST + 0.06, FLOOR + HEIGHT / 2, z]).block([0.1, HEIGHT, depth], [EAST - 0.06, FLOOR + HEIGHT / 2, z]);
  baker.block([0.11, HEIGHT, depth / 2 + WAY[0]], inHouse(WALL_X, HEIGHT / 2, (WAY[0] - depth / 2) / 2)).block([0.11, HEIGHT, 1], inHouse(WALL_X, HEIGHT / 2, 2.3));
  for (const [size, at] of FURNITURE) baker.block(size, inHouse(...at));
  const shade = (at: Parameters<typeof baker.open>[0], normal: Parameters<typeof baker.open>[1]) => 0.12 + 0.62 * baker.open(at, normal, 1.1);
  for (const [builder, paint] of [[wood, woodPaint], [rest, sheetPaint]] as const) area.scene.add(new Mesh(builder.shade(shade).build(), paint));

  // Daylight that falls in through the broken window.
  const patch = new Mesh(new PlaneGeometry(1, 0.62), new MeshBasicMaterial({ color: 0x4a3b26, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  patch.rotation.set(-Math.PI / 2, 0, 0.12);
  patch.position.set(w + 1.25, FLOOR + 0.012, z + 0.75);
  area.scene.add(patch);
}

/** Large things that make corners dark. */
const FURNITURE: [V3, V3][] = [
  [[1.1, 0.05, 0.7], [-1.9, 0.73, -1.5]], [[0.5, 0.88, 1], [0.55, 0.44, -2.2]], [[0.8, 0.5, 0.6], [2.25, 0.35, -0.6]], [[0.95, 0.5, 1.95], [-3.0, 0.25, 1.75]],
];

/** Where the table stands: the loose things on it are placed by house.ts. */
export const TABLE: V3 = [-1.9, 0.73, -1.5];

function livingRoom(wood: Builder, rest: Builder) {
  const [tx, , tz] = TABLE;
  for (let i = 0; i < 5; i++) board(wood, [1.1, 0.035, 0.136], inHouse(tx, 0.7375, tz - 0.28 + i * 0.14), { color: SHABBY });
  for (const dx of [-0.48, 0.48]) for (const dz of [-0.28, 0.28]) board(wood, [0.06, 0.72, 0.06], inHouse(tx + dx, 0.36, tz + dz), { color: 0xa9927a });
  for (const dz of [-0.3, 0.3]) board(wood, [0.96, 0.08, 0.025], inHouse(tx, 0.67, tz + dz), { color: 0xb39c83 });
  // The chair, pushed back.
  const chair = (dx: number, dz: number) => inHouse(tx + dx, 0, tz + 0.72 + dz);
  const [cx, cy, cz] = chair(0, 0);
  board(wood, [0.42, 0.035, 0.4], [cx, cy + 0.44, cz], { color: SHABBY });
  for (const dx of [-0.18, 0.18]) {
    board(wood, [0.04, 0.43, 0.04], [cx + dx, cy + 0.215, cz - 0.17], { color: 0xa48c74 });
    board(wood, [0.04, 0.95, 0.04], [cx + dx, cy + 0.475, cz + 0.18], { color: 0xa48c74 });
  }
  for (const y of [0.6, 0.74, 0.88]) board(wood, [0.36, 0.07, 0.018], [cx, cy + y, cz + 0.18], { color: SHABBY });
  // An iron bed with a thin mattress and a blanket, in the south-west corner.
  const [bx, by, bz] = inHouse(-3.0, 0, 1.75);
  for (const [end, high] of [[-0.95, 0.72], [0.95, 0.95]]) {
    for (const dx of [-0.44, 0.44]) rest.rod(0.02, high, [bx + dx, by + high / 2, bz + end], { sides: 7, color: 0x5c5650, uv: onSheet(STEEL) });
    for (const y of [high - 0.03, 0.4]) rest.rod(0.015, 0.88, [bx, by + y, bz + end], { sides: 6, turn: [0, 0, 90], color: 0x5c5650, uv: onSheet(STEEL) });
    for (const dx of [-0.22, 0, 0.22]) rest.rod(0.01, high - 0.42, [bx + dx, by + 0.2 + high / 2, bz + end], { sides: 5, color: 0x5c5650 });
  }
  const soft = (wide: number, high: number, long: number, at: V3, color: number, dent = 0.02) => rest.surface(10, 14, (u, v) => {
    const [a, c] = [(u - 0.5) * 2, (0.5 - v) * 2];
    const drop = Math.max(Math.abs(a) ** 9, Math.abs(c) ** 14);
    return [at[0] + (a * wide) / 2, at[1] + high * (1 - drop) - dent * Math.sin(u * 9 + v * 5) * Math.sin(v * 13), at[2] + (c * long) / 2];
  }, { color });
  rest.box([0.88, 0.1, 1.84], [bx, by + 0.38, bz], { color: 0x8d8573 });
  soft(0.9, 0.12, 1.86, [bx, by + 0.34, bz], 0xaaa18b);
  soft(0.94, 0.16, 1.2, [bx, by + 0.33, bz - 0.36], 0x5a3330, 0.012);
  soft(0.6, 0.13, 0.36, [bx, by + 0.44, bz + 0.68], 0xb7b09e, 0.01);
  // A worn rug, a stove with its pipe, and a shelf with tins.
  rest.quad([inHouse(-2.5, 0.01, 0.55), inHouse(-0.6, 0.01, 0.42), inHouse(-0.68, 0.01, -0.62), inHouse(-2.56, 0.01, -0.5)], { color: 0x5e3a30, cells: [6, 4], tintAt: (u, v) => (Math.min(u, 1 - u, v, 1 - v) < 0.1 ? 1.9 : 0.9 + 0.25 * Math.sin(u * 19)) });
  const [sx, sy, sz] = inHouse(-3.05, 0, -2.25);
  rest.lathe([[0.24, 0.12], [0.27, 0.2], [0.27, 0.62], [0.3, 0.66], [0.3, 0.69], [0, 0.7]], [sx, sy, sz], { sides: 18, color: 0x39342f, uv: onSheet(STEEL) });
  for (const a of [0.6, 2.7, 4.8]) rest.box([0.05, 0.14, 0.05], [sx + Math.cos(a) * 0.2, sy + 0.07, sz + Math.sin(a) * 0.2], { color: 0x2a2623 });
  rest.box([0.2, 0.16, 0.02], [sx, sy + 0.42, sz + 0.268], { color: 0x4a443e }).rod(0.012, 0.07, [sx + 0.06, sy + 0.42, sz + 0.29], { turn: [90, 0, 0], sides: 6, color: 0x9a938a });
  rest.rod(0.065, HEIGHT - 0.68, [sx, sy + 0.68 + (HEIGHT - 0.68) / 2, sz], { sides: 12, color: 0x453f39, uv: onSheet(STEEL) });
  board(wood, [1.2, 0.03, 0.2], inHouse(-1.5, 1.55, -2.57), { color: SHABBY });
  for (const dx of [-2.0, -1.0]) board(wood, [0.03, 0.16, 0.16], inHouse(dx, 1.46, -2.6), { color: 0xa48c74 });
  for (const [dx, r, h, color] of [[-1.98, 0.045, 0.11, 0x9c4a38], [-1.86, 0.04, 0.12, 0x7f8a6d], [-1.66, 0.05, 0.09, 0xb5a27a], [-1.3, 0.045, 0.13, 0x54697a], [-1.18, 0.04, 0.1, 0xa58a55]]) {
    const at = inHouse(dx, 1.565 + h / 2, -2.56);
    rest.rod(r, h, at, { sides: 12, color, uv: onSheet(STEEL) }).rod(r * 1.03, 0.008, [at[0], at[1] + h / 2, at[2]], { sides: 12, color: 0xa9a59b });
  }
  // Chest of drawers, without its two drawers.
  const [dx, dy, dz] = DRAWERS;
  board(wood, [0.54, 0.035, 1.06], inHouse(dx, dy + 0.882, dz), { color: SHABBY });
  board(wood, [0.025, 0.84, 1], inHouse(dx + 0.235, 0.42, dz), { color: 0xa9927a });
  for (const side of [-0.49, 0.49]) for (const i of [0, 1, 2]) board(wood, [0.166, 0.84, 0.025], inHouse(dx - 0.167 + i * 0.167, 0.43, dz + side), { color: 0xa9927a });
  for (const y of [0.05, 0.19, 0.5, 0.83]) board(wood, [0.03, y === 0.19 ? 0.02 : 0.03, 0.96], inHouse(dx - 0.225, y, dz), { color: 0xb8a188 });
  board(wood, [0.02, 0.14, 0.96], inHouse(dx - 0.235, 0.11, dz), { color: 0xb8a188 });
}

/** The middle of the chest of drawers, on the floor. */
export const DRAWERS: V3 = [0.55, 0, -2.2];

function generatorRoom(wood: Builder, rest: Builder) {
  // A workbench along the north wall, with a vice, oil cans and a coil of hose; jerrycans on the floor.
  for (let i = 0; i < 3; i++) board(wood, [1.6, 0.045, 0.165], inHouse(2.45, 0.86, -2.58 + i * 0.17), { color: 0xb39c82 });
  for (const dx of [1.7, 3.2]) for (const dz of [-2.6, -2.22]) board(wood, [0.08, 0.84, 0.08], inHouse(dx, 0.42, dz), { color: 0x99836d });
  board(wood, [1.5, 0.03, 0.4], inHouse(2.45, 0.25, -2.4), { color: 0x8f7a66 });
  const bench = (dx: number, y: number, dz: number) => inHouse(dx, 0.883 + y, dz);
  rest.box([0.1, 0.12, 0.2], bench(1.85, 0.06, -2.4), { color: 0x4a5a63, uv: onSheet(STEEL) }).rod(0.01, 0.2, bench(1.85, 0.07, -2.27), { sides: 6, turn: [0, 0, 90], color: 0x9a9a96 });
  for (const [dx, r, h, color] of [[2.3, 0.06, 0.17, 0x7a3a2a], [2.46, 0.05, 0.13, 0x51604a], [2.95, 0.07, 0.2, 0x8a7a52]]) {
    rest.rod(r, h, bench(dx, h / 2, -2.5), { sides: 14, color, uv: onSheet(STEEL) });
    // A cone on top with a long bent spout, so that it reads as an oil can and not as a candle.
    rest.rod(r, r * 0.8, bench(dx, h + r * 0.4, -2.5), { top: 0.014, sides: 14, color, uv: onSheet(STEEL) });
    const neck = h + r * 0.75;
    rest.pipe([bench(dx, neck, -2.5), bench(dx + 0.01, neck + 0.05, -2.5), bench(dx + 0.05, neck + 0.1, -2.495), bench(dx + 0.12, neck + 0.13, -2.49)], 0.007, { color: 0x8d877c, sides: 6 });
    rest.pipe([bench(dx - r, h * 0.85, -2.5), bench(dx - r - 0.045, h * 0.75, -2.5), bench(dx - r - 0.045, h * 0.35, -2.5), bench(dx - r, h * 0.25, -2.5)], 0.006, { color: 0x4b4640, sides: 5 });
  }
  for (const [dx, dz, color, turn] of [[3.15, -1.2, 0x5d6b45, 8], [3.12, -0.92, 0x7d3528, -6]]) {
    rest.box([0.17, 0.44, 0.24], inHouse(dx, 0.22, dz), { turn: [0, turn, 0], color, uv: onSheet(STEEL) }).box([0.03, 0.03, 0.16], inHouse(dx, 0.47, dz), { turn: [0, turn, 0], color });
  }
  rest.pipe([...Array(70)].map((_, i) => inHouse(3.45 - (i % 23) * 0.001, 1.19 + Math.sin(i * 0.3) * (0.15 + i * 0.0008), 0.7 + Math.cos(i * 0.3) * (0.14 + i * 0.0006))), 0.011, { color: 0x4f7044 });
  board(wood, [0.1, 0.03, 0.04], inHouse(3.43, 1.32, 0.7), { color: 0xc8b49c });
}
