import type { Room } from '../../engine/rooms';
import { AdditiveBlending, Mesh, MeshBasicMaterial, PlaneGeometry, type Material } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import { onSheet, PLAIN, STEEL } from '../../objects/truckSheet';
import { BENCH as BENCH_LOOK, drawBed, drawBench, drawDresser, drawStove, STOVE as STOVE_LOOK } from '../../objects/furniture';
import { objectPaint } from '../../objects/sheet';
import { LAYOUT } from './layout';
import { DOOR, EAST, FLOOR, NORTH, SIDE_WINDOW, SOUTH, THICK, wall, WEST, type Opening } from './shack';
import { board, siding } from './wood';
import { drawHose, drawVise } from './workshop';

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
 * Both rooms with everything in them that does not move, in three drawings: wood, tools and the rest. Lamps, the flashlight and
 * `area.dim` light them; how closed-in each corner is, is in the colours.
 */
export function addInterior(area: Area, woodPaint: Material, sheetPaint: Material, living: Room, shop: Room) {
  const [wood, rest, tools] = [new Builder(), new Builder(onSheet(PLAIN)), new Builder()];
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
  const furniture = new Builder();
  const workshop = new Builder();
  livingRoom(furniture, rest, tools);
  generatorRoom(workshop);

  const baker = new Baker([0, 1, 0], {} as never);
  baker.block([width, 0.1, depth], [x, FLOOR - 0.05, z]).block([width, 0.1, depth], [x, top + 0.05, z]);
  baker.block([width, HEIGHT, 0.1], [x, FLOOR + HEIGHT / 2, NORTH + 0.06]).block([width, HEIGHT, 0.1], [x, FLOOR + HEIGHT / 2, SOUTH - 0.06]);
  baker.block([0.1, HEIGHT, depth], [WEST + 0.06, FLOOR + HEIGHT / 2, z]).block([0.1, HEIGHT, depth], [EAST - 0.06, FLOOR + HEIGHT / 2, z]);
  baker.block([0.11, HEIGHT, depth / 2 + WAY[0]], inHouse(WALL_X, HEIGHT / 2, (WAY[0] - depth / 2) / 2)).block([0.11, HEIGHT, 1], inHouse(WALL_X, HEIGHT / 2, 2.3));
  for (const [size, at] of FURNITURE) baker.block(size, inHouse(...at));
  const shade = (at: Parameters<typeof baker.open>[0], normal: Parameters<typeof baker.open>[1]) => 0.12 + 0.62 * baker.open(at, normal, 1.1);
  const shell = new Mesh(wood.shade(shade).build(), woodPaint);
  shell.name = 'shack_inside';
  area.scene.add(shell);

  // The shell spans both rooms. Furniture can be drawn independently.
  for (const [builder, paint, room, name] of [[furniture, woodPaint, living, 'shack_furniture'], [rest, sheetPaint, living, 'shack_furnishings'], [tools, objectPaint(), living, 'shack_tools'], [workshop, objectPaint(), shop, 'shack_workshop']] as const) {
    const mesh = new Mesh(builder.shade(shade).build(), paint);
    mesh.name = name;
    area.scene.add(mesh);
    area.rooms.track(mesh, room);
  }

  // Daylight that falls in through the broken window.
  const patch = new Mesh(new PlaneGeometry(1, 0.62), new MeshBasicMaterial({ color: 0x4a3b26, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  patch.name = 'roadside_browser_air';
  patch.rotation.set(-Math.PI / 2, 0, 0.12);
  patch.position.set(w + 1.25, FLOOR + 0.012, z + 0.75);
  area.scene.add(patch);
  area.rooms.track(patch, living);
}

/** Large things that make corners dark. */
const FURNITURE: [V3, V3][] = [
  [[1.1, 0.05, 0.7], [-1.9, 0.73, -1.5]], [[0.42, 0.76, 1.05], [0.6, 0.4, -2.12]], [[0.8, 0.5, 0.6], [2.25, 0.35, -0.6]], [[0.88, 0.4, 1.85], [-2.96, 0.3, 1.72]], [[1.5, 0.05, 0.45], [2.45, 0.8, -2.42]], [[0.55, 0.36, 0.3], [-3.05, 0.4, -2.27]],
];

/** Where the table stands: the loose things on it are placed by house.ts. */
export const TABLE: V3 = [-1.9, 0.73, -1.5];

function livingRoom(wood: Builder, rest: Builder, tools: Builder) {
  const [tx, , tz] = TABLE;
  for (let i = 0; i < 5; i++) board(wood, [1.1, 0.035, 0.136], inHouse(tx, 0.7375, tz - 0.28 + i * 0.14), { color: SHABBY });
  for (const dx of [-0.48, 0.48]) for (const dz of [-0.28, 0.28]) board(wood, [0.06, 0.72, 0.06], inHouse(tx + dx, 0.36, tz + dz), { color: 0xa9927a });
  for (const dz of [-0.3, 0.3]) board(wood, [0.96, 0.08, 0.025], inHouse(tx, 0.67, tz + dz), { color: 0xb39c83 });
  // An iron bed with a crumpled sheet, in the south-west corner, and a chest of drawers against the wall of the generator room.
  tools.join(drawBed(), inHouse(...BED));
  tools.join(drawDresser(), inHouse(...DRESSER), [0, -90, 0]);
  // A worn rug, a stove with its pipe, and a shelf for tins.
  rest.quad([inHouse(-2.5, 0.01, 0.55), inHouse(-0.6, 0.01, 0.42), inHouse(-0.68, 0.01, -0.62), inHouse(-2.56, 0.01, -0.5)], { color: 0x5e3a30, cells: [6, 4], tintAt: (u, v) => (Math.min(u, 1 - u, v, 1 - v) < 0.1 ? 1.9 : 0.9 + 0.25 * Math.sin(u * 19)) });
  const [sx, sy, sz] = inHouse(...STOVE);
  tools.join(drawStove(), [sx, sy, sz]);
  const [pipe, long] = [sz + STOVE_LOOK.pipe[1], HEIGHT - STOVE_LOOK.high];
  rest.rod(0.068, long, [sx, sy + STOVE_LOOK.high + long / 2, pipe], { sides: 14, color: 0x453f39, uv: onSheet(STEEL) });
  board(wood, SHELF.size, inHouse(...SHELF.at), { color: SHABBY });
  for (const dx of [-2.0, -1.0]) board(wood, [0.03, 0.16, 0.16], inHouse(dx, 1.46, -2.6), { color: 0xa48c74 });
}

/** Where the furniture stands: its middle, on the floor. */
export const STOVE: V3 = [-3.05, 0, -2.25];
export const BED: V3 = [-2.96, 0, 1.72];
export const DRESSER: V3 = [0.59, 0, -2.12];
export const BENCH: V3 = [2.45, 0, -2.42];
export const SHELF = { size: [1.2, 0.03, 0.2] as V3, at: [-1.5, 1.55, -2.57] as V3 };

/** The middle of the light bulb. */
export const LIGHT: V3 = [2.25, HEIGHT - 0.68, 0.5];

function generatorRoom(tools: Builder) {
  // The workbench along the north wall with its vice, and a hose on the wall.
  tools.join(drawBench(), inHouse(...BENCH));
  tools.join(drawVise(), inHouse(1.86, BENCH_LOOK.high, -2.3));
  tools.join(drawHose(), inHouse(3.48, 1.32, 0.7));
}
