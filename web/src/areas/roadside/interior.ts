import type { Room } from '../../engine/rooms';
import { Mesh, type Material } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import { onSheet, PLAIN, STEEL } from '../../objects/truckSheet';
import { BENCH as BENCH_LOOK, drawBed, drawBench, drawDresser, drawStove, STOVE as STOVE_LOOK } from '../../objects/furniture';
import { objectPaint } from '../../objects/sheet';
import { LAYOUT } from './layout';
import { EAST, FLOOR, NORTH, SOUTH, WEST } from './shack';
import { board } from './wood';
import { drawHose, drawVise } from './workshop';

const { house } = LAYOUT;
export const HEIGHT = house.eave - FLOOR;
/** The wall between the two rooms, and the way through it, as metres from the middle of the house. */
export const WALL_X = 0.9;
export const WAY = [0.8, 1.8];

/** A place in the house, measured from the middle of its floor. */
export const inHouse = (dx: number, y: number, dz: number): V3 => [house.x + dx, FLOOR + y, house.z + dz];

const SHABBY = 0xcdb79d;

/**
 * Both rooms with everything in them that does not move, in three drawings: wood, tools and the rest. Lamps, the flashlight and
 * `area.dim` light them; how closed-in each corner is, is in the colours.
 */
export function addInterior(area: Area, woodPaint: Material, sheetPaint: Material, living: Room, shop: Room) {
  const [rest, tools] = [new Builder(onSheet(PLAIN)), new Builder()];
  const { width, depth, x, z } = house;
  const top = FLOOR + HEIGHT;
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
  // The shell (shell.ts) spans both rooms. Furniture is drawn only when its room is seen.
  for (const [builder, paint, room] of [[furniture, woodPaint, living], [rest, sheetPaint, living], [tools, objectPaint(), living], [workshop, objectPaint(), shop]] as const) {
    const mesh = new Mesh(builder.shade(shade).build(), paint);
    area.scene.add(mesh);
    area.rooms.track(mesh, room);
  }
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
