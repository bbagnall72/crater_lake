import { onPrint, SHAPE } from './prints';
import { Color, Vector3 } from 'three';
import { Builder } from '../../../engine/build';
import type { V3 } from '../../../engine/shapes';
import {
  beam, bounced, cover, disc, DOOR_CIRCLE, footing, gaps, GREEN, LOG_TINT, newSheet, onStrip, part, plants, plate, pole, railing, ridgeCap, roofBlock, slope, stick, stone, wallOf, type Hole, type Wall,
} from './buildings';
import { drawStove, STOVE as STOVE_LOOK } from '../../../objects/furniture';
import { drawCart, newStore, onStore } from '../../../objects/store';
import type { Block, Model, Models } from './model';

/** Half the cabin, which is square; the thickness of its walls; and the height of its floor and that of the porch. */
const HALF = 3.8;
const THICK = 0.2;
const INSIDE = HALF - THICK;
export const FLOOR = 0.35;
/** The outer edge of the porch. */
export const PORCH = HALF + 1.9;
const CEILING = 2.85;
const [RIDGE, PITCH] = [5.25, 0.5];
/** The logs start at this height. */
const [FIRST, LOG, LOGS] = [0.45, 0.18, 15];
const row = (n: number) => FIRST + n * LOG;
const WALL_TOP = row(LOGS);

/** Where the hinge line of the screen door meets the floor. The door swings out over the porch. */
export const OFFICE_DOOR: V3 = [-0.465, FLOOR + 0.012, HALF];
const COUNTER = { from: -2.2, to: 3.55, front: -0.6, back: -1.2, top: FLOOR + 1 };
/** The steps behind the house: how high, where, and how deep. */
const BACK_STEPS = [[0.33, -HALF - 0.23, 0.46], [0.165, -HALF - 0.61, 0.3]];
/** The lamp on its chain. */
export const LAMP: V3 = [0, 2.49, 0.7];
export const PORCH_BULB: V3 = [0, 2.5, 4.88];
export const OFFICE_ROOM = { inside: INSIDE, outside: HALF, floor: FLOOR, ceiling: CEILING };
/** The stove of the shack, looking into the room, and where its pipe goes up. */
export const OFFICE_STOVE: V3 = [2.98, FLOOR + 0.04, 0.62];
const STOVE = { at: [2.98, 0.62], pipe: [2.98 - STOVE_LOOK.pipe[1], 0.62] };
/** A free place on the counter, for the bell. */
export const COUNTER_TOP: V3 = [0, COUNTER.top, -0.82];

const DOOR: Hole = { from: HALF - 0.505, to: HALF + 0.505, low: FLOOR, high: row(11) };
/** The windows of each side, in metres from its left end: front, right, back, left. */
export const WINDOWS: Hole[][] = [
  [{ from: 1.15, to: 2.3, low: row(5), high: row(11) }],
  [{ from: 1.2, to: 2.2, low: row(5), high: row(10) }, { from: 3.5, to: 4, low: row(8), high: row(10) }, { from: 5.7, to: 6.35, low: row(5), high: row(10) }],
  [{ from: 1.28, to: 1.93, low: row(5), high: row(10) }, { from: 5.68, to: 6.33, low: row(5), high: row(10) }],
  [{ from: 1.25, to: 1.9, low: row(5), high: row(10) }, { from: 3.6, to: 4.1, low: row(8), high: row(10) }, { from: 5.4, to: 6.4, low: row(5), high: row(10) }],
];
export const BACK_DOOR: Hole = { from: 3.85, to: 4.69, low: FLOOR, high: row(11) };
/** The hinge line of the back door at the floor. The door swings into the room; it is measured from there toward its knob. */
export const OFFICE_BACK_DOOR: V3 = [HALF - BACK_DOOR.from - 0.035, FLOOR + 0.012, -HALF + THICK / 2];
const BACK_LEAF = { wide: 0.765, high: BACK_DOOR.high - FLOOR - 0.05, deep: 0.042 };
export const FRONT_GRIPS: [V3, V3] = [[0.885, 1, -0.032], [0.885, 1, 0.032]];
export const BACK_KNOBS: [V3, V3] = [-1, 1].map((side): V3 =>
  [BACK_LEAF.wide * DOOR_CIRCLE[0], BACK_LEAF.high * DOOR_CIRCLE[1], side * (BACK_LEAF.deep / 2 + 0.057)]) as [V3, V3];

const WALLS = [0, 1, 2, 3].map((i) => wallOf(i, [HALF, HALF]));
const [FRONT, RIGHT, BACK] = WALLS;
/** The same walls seen from inside: metres from the left end there, and metres into the room. */
const inner = (w: Wall): Wall => ({ ...w, long: 2 * INSIDE, at: (a, y, o) => w.at(2 * HALF - THICK - a, y, -THICK - o) });
const [IN_FRONT, IN_RIGHT, IN_BACK, IN_LEFT] = WALLS.map(inner);
/** What hangs there: metres along the wall and up to its middle, and its size. */
const WALL_MAP = { at: [2.56, 1.76] as const, wide: 1.2, high: 1.2 / SHAPE.map };
const POSTER = { at: [2.50, 1.79] as const, wide: 0.84, high: 0.84 / SHAPE.poster };
export const RUG = { x: 0.1, z: 1.75, wide: 2.3, deep: 2.3 / SHAPE.rug };
const turned = (h: Hole): Hole => ({ ...h, from: 2 * HALF - THICK - h.to, to: 2 * HALF - THICK - h.from });

/** Left of the door and right of it: what is missing, metres from the middle, height, and how askew it hangs. */
const POSTERS = [['dog', 0.84, 1.72, 0.02], ['person', 1.15, 1.66, -0.03]] as const;
/** Shelves inside: the wall, from where to where on it, how high the boards are above the floor, and how deep. */
export const SHELVES = [
  { wall: IN_BACK, from: 3.8, to: 5.25, boards: [0.2, 0.75, 1.3, 1.8], deep: 0.28 },
  { wall: IN_RIGHT, from: 4.95, to: 6.45, boards: [0.12, 0.5, 0.9], deep: 0.34 },
];
const BOARD = 0.03;
export const OFFICE_BINS = [
  { kind: 'garbage', at: [4.23, 0.02, 4.52], turn: 92 },
  { kind: 'bin', at: [4.24, 0.02, 5.29], turn: 84 },
] as const;
export const OFFICE_BIN_LEAF: { at: V3; box: V3 } = { box: [0.621, 0.068, 0.673], at: [0, 0.034, 0.339] };
/** The place of something that stands on a board: metres along the wall and out from it. `turn` is where its front looks. */
export function onShelf(shelf: number, board: number, along: number, out: number): { at: V3; turn: number } {
  const { wall, from, boards } = SHELVES[shelf];
  return { at: wall.at(from + along, FLOOR + boards[board] + BOARD / 2, out), turn: wall.turn + 180 };
}

const WOOD = 0xbd8d5e;
const DARK_WOOD = 0x8f6038;
const POST = 0xc79a6c;
const DECK = 0xaca08f;
const IRON = 0x2a2a2a;

/** The campground office, after docs/art_reference/03.front office.orthographic.jpeg. */
function office(): Model {
  const b = newSheet();
  const glass = newSheet();
  logWalls(b);
  WINDOWS.forEach((holes, i) => holes.forEach((h) => windowIn(b, glass, WALLS[i], h)));
  const outsideRoof = newSheet();
  roof(outsideRoof);
  porch(b);
  outside(b);
  const interior = newSheet();
  room(interior);
  const store = newStore();
  for (const { kind, at, turn } of OFFICE_BINS) store.join(drawCart(kind, false), [...at], [0, turn, 0]);
  POSTERS.forEach(([name, a, y, tilt]) => {
    const [w, h] = [0.135, 0.19];
    const [c, d] = [Math.cos(tilt), Math.sin(tilt)];
    const at = (u: number, v: number): V3 => [a + u * w * c - v * h * d, y + u * w * d + v * h * c, HALF + 0.043 + 0.004 * u * u];
    store.surface(2, 1, (u, v) => at(u * 2 - 1, v * 2 - 1), { uvAt: (u, v) => onStore(name, u, 1 - v), color: 0xf4efe4 });
    for (const u of [-0.9, 0.9]) store.ball(0.006, at(u, 0.94), { sides: 5, color: 0xb9bcbe, gloss: 0.4 });
  });
  const stove = newSheet().join(drawStove(true), OFFICE_STOVE, [0, -90, 0]);
  // The rooms own light: a lamp, and what the walls throw back. Under the porch it comes from the floor.
  const lamp = new Vector3(...LAMP);
  const way = new Vector3();
  for (const look of [b, outsideRoof, interior, store, stove]) bounced(look, (p, n, light) => {
    if (Math.abs(p.x) < HALF - 0.08 && Math.abs(p.z) < HALF - 0.08 && p.y > FLOOR - 0.05 && p.y < CEILING + 0.05) {
      way.copy(lamp).sub(p);
      const far = way.length();
      const facing = Math.max(0, way.dot(n) / far);
      const shine = 0.38 + (0.5 * facing) / (1 + far * far * 0.09) + (n.y < -0.5 ? 0.08 : 0);
      return light.multiplyScalar(0.55).add(new Color(shine * 1.06, shine * 0.95, shine * 0.78));
    }
    if (p.z > HALF - 0.05 && p.z < PORCH && p.y < 3) return light.add(new Color(0.17, 0.155, 0.13));
    return light.add(new Color(0.05, 0.045, 0.04));
  });
  return { looks: { buildings: b, glass, store, objects: stove }, interior, outsideRoof, blocks: blocks() };
}

/** Real logs: each is three narrow faces that bulge out of the wall. */
function logs(b: Builder, w: Wall, y: number, high: number, spans: [number, number][], n: number, cell: number, narrow = 0) {
  // They reach a little behind each other, so that nothing shines through between them.
  const profile = [[-0.008, -0.05], [0.036, 0.26], [0.036, 0.74], [-0.008, 1.05]];
  for (const [from, to] of spans) {
    for (let k = 0; k < 3; k++) {
      const [[o0, v0], [o1, v1]] = [profile[k], profile[k + 1]];
      const at = (u: number, v: number) => { const t = v0 + (v1 - v0) * v; const cut = narrow * t; return from + cut + (to - from - 2 * cut) * u; };
      b.surface(Math.max(1, Math.round((to - from) / cell)), 1, (u, v) => w.at(at(u, v), y + high * (v0 + (v1 - v0) * v), o0 + (o1 - o0) * v), {
        color: LOG_TINT, uvAt: (u, v) => onStrip('logs', at(u, v) + n * 2.9, ((n % 4) + v0 + (v1 - v0) * v) / 4),
      });
    }
  }
}

function logWalls(b: Builder) {
  WALLS.forEach((w, i) => {
    const holes = [...WINDOWS[i], ...(i === 0 ? [DOOR] : i === 2 ? [BACK_DOOR] : [])];
    const cell = i === 0 ? 1 : 2.4;
    for (let n = 0; n < LOGS; n++) logs(b, w, row(n), LOG, gaps(-0.036, w.long + 0.036, row(n), row(n + 1), holes), n + i * 5, cell);
    if (i % 2 === 0) {
      // The gable, up to where the roof is.
      for (let n = LOGS; row(n) < RIDGE - 0.25; n++) {
        const reach = (y: number) => (RIDGE - 0.05 - y) / PITCH;
        const [low, top] = [Math.min(HALF, reach(row(n))), Math.max(0.05, reach(row(n + 1)))];
        logs(b, w, row(n), LOG, [[HALF - low, HALF + low]], n, 1.3, Math.max(0, low - top));
      }
    } else beam(b, w.size(w.long, RIDGE - HALF * PITCH - 0.06 - WALL_TOP, 0.12), w.at(w.long / 2, (RIDGE - HALF * PITCH - 0.06 + WALL_TOP) / 2, -0.03), { color: DARK_WOOD });
    // The bottom board, on the foundation with its vents.
    const board = (from: number, to: number) => beam(b, w.size(to - from, FIRST - 0.26, 0.06), w.at((from + to) / 2, (FIRST + 0.26) / 2, 0), { color: 0xa98462 });
    if (i % 2) board(-0.03, w.long + 0.03);
    else for (const [from, to] of gaps(0, w.long, 0.36, 0.44, i ? [BACK_DOOR] : [DOOR])) board(from, to);
    if (i) {
      footing(b, w, 0.27, -0.01);
      for (const a of [1.2, w.long - 1.2]) stick(b, w, 'mesh', [a - 0.2, a + 0.2], [0.05, 0.22], 0.004);
    }
  });
  // The ends of the logs, crossing at the corners.
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    for (let n = 0; n < LOGS; n++) {
      const y = row(n) + LOG / 2;
      const [near, far] = [HALF - 0.05, HALF + (n % 4 < 2 ? 0.24 : 0.21)];
      const line = HALF - 0.056;
      const [from, to]: [V3, V3] = n % 2 ? [[x * near, y, z * line], [x * far, y, z * line]] : [[x * line, y, z * near], [x * line, y, z * far]];
      pole(b, from, to, LOG / 2, { color: 0xc18a56, sides: 6 });
      disc(b, 'log_end', LOG / 2, to, n % 2 ? x * 90 : z > 0 ? 0 : 180, { color: 0xe6d2bc, sides: 6 });
    }
  }
}

/** Trim outside, a white sash through the whole wall, and the pane. Wide ones have two halves side by side. */
function windowIn(b: Builder, glass: Builder, w: Wall, { from, to, low, high }: Hole) {
  const [a, y] = [(from + to) / 2, (low + high) / 2];
  for (const s of [-1, 1]) {
    beam(b, w.size(0.1, high - low + 0.2, 0.07), w.at(a + s * ((to - from) / 2 + 0.05), y, 0.03), { color: WOOD });
    beam(b, w.size(to - from, 0.1, 0.07), w.at(a, y + s * ((high - low) / 2 + 0.05), 0.03), { color: WOOD });
    beam(b, w.size(0.045, high - low, THICK + 0.03), w.at(a + s * ((to - from) / 2 - 0.022), y, -THICK / 2 - 0.01), { color: 0xe4e2da, painted: true });
    beam(b, w.size(to - from - 0.09, 0.045, THICK + 0.03), w.at(a, y + s * ((high - low) / 2 - 0.022), -THICK / 2 - 0.01), { color: 0xe4e2da, painted: true });
  }
  if (to - from > 0.9) beam(b, w.size(0.05, high - low - 0.09, 0.05), w.at(a, y, -0.06), { color: 0xe4e2da, painted: true });
  else if (high - low > 0.5) beam(b, w.size(to - from - 0.09, 0.05, 0.05), w.at(a, y, -0.06), { color: 0xe4e2da, painted: true });
  glass.quad([w.at(from, low, -0.075), w.at(to, low, -0.075), w.at(to, high, -0.075), w.at(from, high, -0.075)], { color: 0x39433f, gloss: 0.4 });
}

const EAVE = 4.42;
const [NORTH, SOUTH] = [-HALF - 0.4, HALF + 0.35];
/** The porch roof: height at the wall and at its edge. */
const [HIGH, LOW, EDGE] = [3.07, 2.7, PORCH + 0.32];

function roof(b: Builder) {
  const low = RIDGE - EAVE * PITCH;
  const [middle, long] = [(NORTH + SOUTH) / 2, SOUTH - NORTH];
  const slant = Math.hypot(EAVE, RIDGE - low);
  const tilt = (Math.atan(PITCH) * 180) / Math.PI;
  for (const s of [-1, 1]) {
    const [near, far] = s > 0 ? [SOUTH, NORTH] : [NORTH, SOUTH];
    slope(b, 'tin', [[s * EAVE, low, near], [s * EAVE, low, far], [0, RIDGE, near]], { color: GREEN, gloss: 0.14, cell: 1.1 });
    slope(b, 'plank', [[s * EAVE, low - 0.06, far], [s * EAVE, low - 0.06, near], [0, RIDGE - 0.06, far]], { color: DARK_WOOD, cell: 4 });
    ribs(b, [s * EAVE, low, near], [s * EAVE, low, far], [0, RIDGE, near]);
    // Green edge, with a board under it.
    b.box([0.05, 0.06, long + 0.04], [s * (EAVE + 0.012), low - 0.012, middle], { color: 0x38634f });
    beam(b, [0.035, 0.14, long], [s * (EAVE - 0.03), low - 0.1, middle], { color: WOOD });
    for (const z of [NORTH, SOUTH]) {
      const out = Math.sign(z);
      b.box([slant, 0.065, 0.04], [(s * EAVE) / 2, (RIDGE + low) / 2 - 0.008, z + out * 0.014], { color: 0x38634f, turn: [0, 0, -s * tilt] });
      beam(b, [slant, 0.15, 0.035], [(s * EAVE) / 2, (RIDGE + low) / 2 - 0.115, z], { color: WOOD, turn: [0, 0, -s * tilt] });
    }
  }
  ridgeCap(b, 'z', long / 2 + 0.03, [RIDGE + 0.015, middle], PITCH, 0x38634f);
  // The porch has a roof of its own, that starts under the edge of the big one.
  const wide = HALF + 0.12;
  slope(b, 'tin', [[-wide, LOW, EDGE], [wide, LOW, EDGE], [-wide, HIGH, HALF + 0.03]], { color: GREEN, gloss: 0.14, cell: 1 });
  ribs(b, [-wide, LOW, EDGE], [wide, LOW, EDGE], [-wide, HIGH, HALF + 0.03]);
  slope(b, 'plank', [[-wide, HIGH - 0.05, HALF], [wide, HIGH - 0.05, HALF], [-wide, LOW - 0.05, EDGE]], { color: WOOD, cell: 1 });
  b.box([wide * 2 + 0.04, 0.05, 0.05], [0, LOW - 0.012, EDGE + 0.012], { color: 0x38634f });
  beam(b, [wide * 2, 0.09, 0.03], [0, LOW - 0.08, EDGE - 0.02], { color: WOOD });
  for (const s of [-1, 1]) beam(b, [0.035, 0.13, Math.hypot(EDGE - HALF, HIGH - LOW)], [s * wide, (HIGH + LOW) / 2 - 0.05, (HALF + EDGE) / 2], { color: WOOD, turn: [(Math.atan((HIGH - LOW) / (EDGE - HALF)) * 180) / Math.PI, 0, 0] });

  // Porcelain socket and spun enamel shade, wired along the underside of the porch roof.
  const [x, y, z] = PORCH_BULB;
  const mount = HIGH - 0.154 - (HIGH - LOW) * (z - HALF) / (EDGE - HALF);
  const socket = { color: 0xe0d0ae, sides: 10, gloss: 0.3 };
  const enamel = { color: 0x405e50, sides: 12, gloss: 0.42 };
  b.rod(0.073, 0.027, [x, mount - 0.012, z], socket);
  b.rod(0.019, mount - y - 0.09, [x, (mount + y + 0.09) / 2, z], enamel);
  b.rod(0.034, 0.05, [x, y + 0.087, z], socket);
  b.lathe([[0.146, 0], [0.143, 0.015], [0.066, 0.058], [0.035, 0.061]], [x, y + 0.034, z], enamel);
  b.lathe([[0.036, 0.057], [0.066, 0.051], [0.145, 0]], [x, y + 0.034, z], socket);
  b.ball(0.041, PORCH_BULB, { color: new Color(2.8, 2.1, 1.3), sides: 9 });
  pole(b, [x, mount - 0.014, z], [x, HIGH - 0.168, HALF], 0.009, { color: 0x59554b, sides: 5, strip: null });

  // Stovepipe with its hat, and a small vent.
  const metal = (bright: number, sides = 10) => ({ color: bright, sides, strip: null, gloss: 0.4 });
  const [px, pz] = STOVE.pipe;
  const foot = RIDGE - px * PITCH;
  b.box([0.5, 0.03, 0.5], [px, foot + 0.025, pz], { color: 0xaeb2b2, gloss: 0.35, turn: [0, 0, -tilt] });
  pole(b, [px, foot - 0.2, pz], [px, 5.35, pz], 0.13, metal(0xb4b8b9));
  pole(b, [px, 5.35, pz], [px, 5.42, pz], 0.16, metal(0x9a9e9f));
  pole(b, [px, 5.42, pz], [px, 5.5, pz], 0.09, metal(0x5a5d5e, 6));
  b.lathe([[0.19, 0], [0.19, 0.03], [0, 0.1]], [px, 5.49, pz], { color: 0xb4b8b9, gloss: 0.4, sides: 10 });
  pole(b, [-2, RIDGE - 1.1, -1.6], [-2, RIDGE - 0.55, -1.6], 0.055, metal(0xd8dada, 7));
}

/** The folds of the tin roof, as low ridges, where the picture has them. */
function ribs(b: Builder, left: V3, right: V3, top: V3) {
  const [o, x, y] = [left, right, top].map((p) => new Vector3(...p));
  x.sub(o); y.sub(o);
  const long = x.length();
  const n = x.clone().cross(y).normalize().multiplyScalar(0.03);
  x.normalize();
  const uvAt = () => onStrip('tin', 0.2, 0.5);
  for (let a = 0.41; a < long - 0.05; a += 0.41) {
    const at = (side: number, up: number, out: number) => o.clone().addScaledVector(x, a + side).addScaledVector(y, up).addScaledVector(n, out).toArray();
    b.quad([at(-0.018, 0, 0), at(0, 0, 1), at(0, 1, 1), at(-0.018, 1, 0)], { color: GREEN, gloss: 0.2, uvAt });
    b.quad([at(0, 0, 1), at(0.018, 0, 0), at(0.018, 1, 0), at(0, 1, 1)], { color: GREEN, gloss: 0.2, uvAt });
  }
}

const POSTS = [-3.62, -1.18, 1.18, 3.62];
const RAIL = PORCH - 0.18;

function porch(b: Builder) {
  // The deck goes on into the door opening, up to the floor of the room.
  cover(b, 'plank', HALF * 2, 0, PORCH - HALF, (a, up) => [a - HALF, FLOOR, PORCH - up], { color: DECK, cell: 0.95 });
  b.quad([[-0.505, FLOOR, HALF], [0.505, FLOOR, HALF], [0.505, FLOOR, INSIDE], [-0.505, FLOOR, INSIDE]], { color: DARK_WOOD, uvAt: (u, v) => onStrip('timber', u, v) });
  for (const [y, h] of [[FLOOR - 0.065, 0.12], [FLOOR - 0.19, 0.12]]) beam(b, [HALF * 2 + 0.05, h, 0.04], [0, y, PORCH - 0.005], { color: DECK });
  for (const s of [-1, 1]) {
    beam(b, [0.04, 0.24, PORCH - HALF - 0.05], [s * (HALF + 0.004), FLOOR - 0.13, (PORCH + HALF) / 2], { color: DECK });
    b.box([0.3, 0.12, 0.3], [s * (HALF - 0.17), 0.055, PORCH - 0.2], { color: 0xb9b6ae, uv: (p) => part('concrete')(0.5 + p.x, 0.5 + p.y + p.z) });
    b.quad(s > 0 ? [[HALF - 0.1, 0, PORCH], [HALF - 0.1, 0, HALF], [HALF - 0.1, 0.2, HALF], [HALF - 0.1, 0.2, PORCH]] : [[0.1 - HALF, 0, HALF], [0.1 - HALF, 0, PORCH], [0.1 - HALF, 0.2, PORCH], [0.1 - HALF, 0.2, HALF]], { color: 0x14110e });
  }
  b.quad([[-HALF, 0, PORCH - 0.4], [HALF, 0, PORCH - 0.4], [HALF, 0.2, PORCH - 0.4], [-HALF, 0.2, PORCH - 0.4]], { color: 0x14110e });
  // Two wide steps.
  for (const [top, deep] of [[0.234, 0.32], [0.117, 0.64]]) {
    beam(b, [2.2, 0.04, 0.33], [0, top - 0.02, PORCH + deep - 0.145], { color: DECK });
    beam(b, [2.16, top - 0.04, 0.03], [0, (top - 0.04) / 2, PORCH + deep - 0.02], { color: 0x8f8474 });
  }
  for (const x of POSTS) pole(b, [x, FLOOR, RAIL], [x, 2.53, RAIL], 0.105, { color: POST, sides: 9 });
  beam(b, [HALF * 2 + 0.16, 0.19, 0.17], [0, 2.6, RAIL], { color: WOOD });
  for (const s of [-1, 1]) {
    const x = s * 3.62;
    railing(b, [s * 1.27, FLOOR, RAIL], [s * 3.53, FLOOR, RAIL], 11, { color: POST });
    railing(b, [x, FLOOR, HALF + 0.03], [x, FLOOR, RAIL - 0.09], 7, { color: POST });
    beam(b, [0.13, 0.16, RAIL - HALF], [x, 2.62, (RAIL + HALF) / 2], { color: WOOD });
  }
  for (const x of [-2.4, -1.18, 0, 1.18, 2.4]) beam(b, [0.07, 0.1, EDGE - HALF - 0.08], [x, (HIGH + LOW) / 2 - 0.105, (EDGE + HALF) / 2 - 0.02], { color: DARK_WOOD, turn: [(Math.atan((HIGH - LOW) / (EDGE - HALF)) * 180) / Math.PI, 0, 0] });

  // The frame of the door; the door itself is a model of its own.
  for (const s of [-1, 1]) {
    beam(b, [0.12, DOOR.high - FLOOR + 0.1, 0.07], [s * 0.565, (DOOR.high + FLOOR + 0.1) / 2, HALF + 0.035], { color: WOOD });
    beam(b, [0.03, DOOR.high - FLOOR - 0.03, THICK + 0.02], [s * 0.49, (DOOR.high + FLOOR - 0.03) / 2, HALF - THICK / 2], { color: WOOD });
  }
  beam(b, [1.01, 0.1, 0.07], [0, DOOR.high + 0.05, HALF + 0.035], { color: WOOD });
  beam(b, [1.01, 0.03, THICK + 0.02], [0, DOOR.high - 0.015, HALF - THICK / 2], { color: WOOD });

  // Signs, notice board, letter box, papers.
  const beamFace: Wall = { ...FRONT, at: (a, y, o) => [a, y, RAIL + 0.085 + o] };
  plate(b, beamFace, 'office_small', [-0.42, 0.42], [2.3, 2.58], 0.004, { deep: 0.035, back: 0x4a2f1e });
  plate(b, FRONT, 'office_big', [HALF - 1.05, HALF + 1.05], [3.5, 4.21], 0.04, { deep: 0.03, back: 0x6b4a30, rim: -0.06 });
  plate(b, FRONT, 'map', [HALF + 1.42, HALF + 2.89], [1.4, 2.3], 0.03, { deep: 0.04, back: DARK_WOOD, rim: 0.035 });
  plate(b, FRONT, 'hours', [HALF - 1.22, HALF - 0.74], [1.82, 2.14], 0.03, { deep: 0.03, back: 0x4a2f1e });
  b.box([0.36, 0.3, 0.14], [-0.98, 1.5, HALF + 0.11], { color: IRON, gloss: 0.15 }).box([0.38, 0.03, 0.17], [-0.98, 1.665, HALF + 0.115], { color: 0x3b3b3b, gloss: 0.2 });

  // A bench of poles under the notice board.
  const [bx, bz] = [2.15, HALF + 0.38];
  for (const s of [-1, 1]) {
    for (const z of [-0.2, 0.2]) pole(b, [bx + s * 0.68, FLOOR, bz + z], [bx + s * 0.68, FLOOR + (z < 0 ? 0.88 : 0.62), bz + z], 0.035, { color: POST, sides: 5 });
    beam(b, [0.07, 0.04, 0.5], [bx + s * 0.68, FLOOR + 0.63, bz], { color: POST });
  }
  for (const z of [-0.14, 0, 0.14]) beam(b, [1.44, 0.035, 0.125], [bx, FLOOR + 0.43, bz + z], { color: POST });
  for (const y of [0.52, 0.86]) beam(b, [1.4, 0.06, 0.04], [bx, FLOOR + y, bz - 0.2], { color: POST });
  for (let i = 0; i < 9; i++) pole(b, [bx - 0.56 + i * 0.14, FLOOR + 0.53, bz - 0.2], [bx - 0.56 + i * 0.14, FLOOR + 0.84, bz - 0.2], 0.018, { color: POST, sides: 4 });
  for (const x of [-2.95, 1.75]) {
    const z = RAIL + 0.02;
    b.lathe([[0.07, 0], [0.14, 0.07], [0.17, 0.17]], [x, 1.93, z], { color: 0xa5603c, sides: 9 });
    disc(b, null, 0.16, [x, 2.08, z], 'up', { color: 0x34291c, sides: 9 });
    plants(b, 'basket', [x, 1.93, z], 0.62, 0.5, x * 40, 3);
    for (const s of [-1, 1]) pole(b, [x + s * 0.15, 2.09, z], [x, 2.51, z], 0.006, { color: IRON, sides: 3, strip: null });
  }
  for (const s of [-1, 1]) barrel(b, [s * 1.5, 0, PORCH + 0.42]);
  // A pot beside the door.
  b.lathe([[0.1, 0], [0.16, 0.24], [0.17, 0.25]], [-0.82, FLOOR, HALF + 0.42], { color: 0x9c5a38, sides: 9 });
  plants(b, 'flowers', [-0.82, FLOOR + 0.2, HALF + 0.42], 0.42, 0.42, 50, 2);
}

/** Half a barrel with flowers. */
function barrel(b: Builder, [x, y, z]: V3) {
  const sides = 10;
  b.surface(sides, 2, (u, v) => {
    const t = u * Math.PI * 2;
    const r = 0.245 + 0.05 * v - 0.012 * (v > 0.9 ? 1 : 0);
    return [x + r * Math.sin(t), y + 0.4 * v, z + r * Math.cos(t)];
  }, { color: 0xa08060, uvAt: (u, v) => onStrip('plank', v * 0.4, (u * 3) % 1) });
  for (const [h, r] of [[0.08, 0.262], [0.3, 0.29]]) pole(b, [x, y + h, z], [x, y + h + 0.04, z], r, { color: 0x4a4743, sides, strip: null, gloss: 0.2 });
  disc(b, null, 0.28, [x, y + 0.37, z], 'up', { color: 0x3a2a1e, sides });
  plants(b, 'flowers', [x, y + 0.35, z], 0.74, 0.55, x * 25, 3);
}

/** What stands and hangs around the house. */
function outside(b: Builder) {
  // Two floodlights in the gable.
  b.box([0.14, 0.1, 0.06], [0, 4.52, HALF + 0.06], { color: IRON });
  for (const s of [-1, 1]) {
    pole(b, [s * 0.05, 4.5, HALF + 0.08], [s * 0.17, 4.47, HALF + 0.2], 0.055, { color: IRON, sides: 7, strip: null });
    b.add(new Builder().rod(0.05, 0.01, [0, 0, 0], { sides: 7 }).build(), { at: [s * 0.174, 4.468, HALF + 0.206], turn: [70, s * 30, 0], color: 0xe8e6da, gloss: 0.4 });
  }
  // Back door with its steps, the air conditioner and its pipe.
  const middle = (BACK_DOOR.from + BACK_DOOR.to) / 2;
  for (const [out, thick] of [[0.03, 0.07], [-THICK - 0.012, 0.03]]) {
    for (const s of [-1, 1]) beam(b, BACK.size(0.1, 2.16, thick), BACK.at(middle + s * 0.455, FLOOR + 1.06, out), { color: WOOD });
    beam(b, BACK.size(0.81, 0.1, thick), BACK.at(middle, DOOR.high + 0.03, out), { color: WOOD });
  }
  // The frame through the wall, and the sill.
  for (const s of [-1, 1]) beam(b, [0.03, DOOR.high - FLOOR, THICK + 0.02], [HALF - middle + s * 0.405, (DOOR.high + FLOOR) / 2, -HALF + THICK / 2], { color: WOOD });
  beam(b, [0.81, 0.03, THICK + 0.02], [HALF - middle, DOOR.high - 0.012, -HALF + THICK / 2], { color: WOOD });
  beam(b, [0.84, 0.03, THICK + 0.04], [HALF - middle, FLOOR - 0.012, -HALF + THICK / 2], { color: DARK_WOOD });
  for (const [top, z, long] of BACK_STEPS) b.box([1.1, top, long], [HALF - middle, top / 2, z], { color: 0xb8a98f, uv: (p, n) => onStrip('plank', p.x, n.y > 0.5 ? 0.02 + (p.z + 0.15) * 1.6 : 0.3 + p.y * 1.2) });
  const [ax, ay] = [2.75, 0.86];
  b.box([0.82, 0.58, 0.3], BACK.at(ax, ay, 0.24), { color: 0xd9d8d2 });
  stick(b, BACK, 'aircon', [ax - 0.41, ax + 0.41], [ay - 0.29, ay + 0.29], 0.396);
  for (const s of [-1, 1]) b.box([0.04, 0.04, 0.4], BACK.at(ax + s * 0.28, ay - 0.315, 0.2), { color: 0x8b8d8c });
  pole(b, BACK.at(ax + 0.42, 1.1, 0.07), BACK.at(ax + 0.42, 2.3, 0.07), 0.03, { color: 0x8b8d8c, sides: 6, strip: null });
  // The electric meter on the right.
  const mz = 3.35;
  b.box([0.14, 0.5, 0.3], RIGHT.at(mz, 1.1, 0.1), { color: 0x9da1a2, gloss: 0.2 }).box([0.1, 0.22, 0.15], RIGHT.at(mz + 0.38, 1.02, 0.08), { color: 0x9da1a2, gloss: 0.2 });
  disc(b, null, 0.085, RIGHT.at(mz, 1.14, 0.2), 90, { color: 0xdfe4e4, sides: 10, gloss: 0.45 });
  pole(b, RIGHT.at(mz, 1.14, 0.16), RIGHT.at(mz, 1.14, 0.199), 0.095, { color: 0x787c7d, sides: 10, strip: null, gloss: 0.3 });
  for (const a of [-0.07, 0.07]) pole(b, RIGHT.at(mz + a, 0, 0.1), RIGHT.at(mz + a, 0.86, 0.1), 0.025, { color: 0x9da1a2, sides: 6, strip: null, gloss: 0.25 });

  // Beds with flowers along both sides of the porch, and field stones around them.
  const tones = [0xb0a698, 0x9b948a, 0xc0b4a2, 0x8c8882, 0xb8a894];
  for (const s of [-1, 1]) {
    const line: [number, number][] = [[2.0, 6.05], [2.4, 6.17], [2.83, 6.2], [3.27, 6.22], [3.7, 6.2], [4.14, 6.12], [4.5, 5.85], [4.66, 5.44], [4.7, 5.0], [4.7, 4.55], [4.68, 4.1], [4.68, 3.66], [4.66, 3.22], [4.6, 2.8]];
    line.forEach(([x, z], i) => {
      if (s > 0 && x > 4.6 && z > 3.9) return;
      stone(b, [0.42 + (i % 3) * 0.05, 0.27 + (i % 4) * 0.03, 0.36 + (i % 2) * 0.05], [s * x, 0.08, z], i * 67 + s * 20, tones[(i * 3 + (s > 0 ? 1 : 0)) % 5]);
    });
    for (const [x, z, w, t] of [[2.6, 5.94, 0.8, 5], [3.35, 5.95, 0.85, 170], [4.22, 5.5, 0.85, 80], [4.25, 4.75, 0.95, 100], [4.27, 3.35, 0.75, 85]]) {
      if (s > 0 && x > 4 && z > 4) continue;
      plants(b, 'flowers', [s * x, -0.02, z], w, 0.5 + (w - 0.8), t, 2);
    }
    // Earth, from the front of the porch and along its side.
    for (const [x0, x1, z0, z1] of [[1.95, 4.3, 5.72, 6.12], [3.82, 4.62, 2.75, 5.72]]) {
      const [l, r] = s > 0 ? [x0, x1] : [-x1, -x0];
      b.quad([[l, 0.02, z1], [r, 0.02, z1], [r, 0.02, z0], [l, 0.02, z0]], { color: 0x4a3626, uvAt: (u, v) => part('concrete')(u, v), cells: [2, 2] });
    }
  }
}

/** The room: a counter across it, behind it shelves and keys, in front a stove, a chair and the map. */
function room(b: Builder) {
  const holes = WINDOWS.map((h, i) => [...h, ...(i === 0 ? [DOOR] : i === 2 ? [BACK_DOOR] : [])].map(turned));
  WALLS.map(inner).forEach((w, i) => cover(b, 'logs', w.long, FLOOR, CEILING, (a, y) => w.at(a, y, 0), { color: 0xeadfcf, holes: holes[i], shift: i * 3, cell: 1.2 }));
  cover(b, 'plank', 2 * INSIDE, 0, 2 * INSIDE, (a, up) => [a - INSIDE, FLOOR, INSIDE - up], { color: 0xa88a6c, cell: 1.2 });
  cover(b, 'clap', 2 * INSIDE, 0, 2 * INSIDE, (a, up) => [a - INSIDE, CEILING, up - INSIDE], { color: 0xf0e8d6, cell: 2.4 });
  for (const z of [-1.8, 0.1, 2]) beam(b, [2 * INSIDE, 0.12, 0.12], [0, CEILING - 0.055, z], { color: DARK_WOOD });
  for (const w of [IN_RIGHT, IN_BACK, IN_LEFT]) beam(b, w.size(w.long, 0.1, 0.02), w.at(w.long / 2, FLOOR + 0.05, 0.01), { color: DARK_WOOD });

  // The counter: boards, a dark foot, and a thick top that reaches over.
  const { from, to, front, back, top } = COUNTER;
  const deep = front - back;
  cover(b, 'plank', to - from, FLOOR + 0.1, top - 0.05, (a, y) => [from + a, y, front], { color: 0x7c9a84, cell: 0.9 });
  cover(b, 'plank', deep, FLOOR + 0.1, top - 0.05, (a, y) => [from, y, back + a], { color: 0x7c9a84 });
  cover(b, 'plank', to - from, FLOOR + 0.1, top - 0.05, (a, y) => [to - a, y, back], { color: DARK_WOOD, cell: 1.5 });
  b.box([to - from - 0.04, 0.1, deep - 0.08], [(from + to) / 2, FLOOR + 0.05, (front + back) / 2], { color: 0x2c2018 });
  for (const x of [from + 0.05, -0.28, 1.62, to - 0.05]) beam(b, [0.09, top - FLOOR - 0.15, 0.03], [x, (top + FLOOR + 0.05) / 2, front + 0.012], { color: WOOD });
  cover(b, 'plank', to - from + 0.1, 0, deep + 0.14, (a, up) => [from - 0.07 + a, top, front + 0.07 - up], { color: 0xd09a62, cell: 0.8 });
  beam(b, [to - from + 0.1, 0.05, 0.03], [(from + to) / 2 - 0.02, top - 0.026, front + 0.056], { color: 0xb07c48 });
  beam(b, [0.03, 0.05, deep + 0.1], [from - 0.056, top - 0.026, (front + back) / 2], { color: 0xb07c48 });
  b.quad([[to, top - 0.05, back - 0.07], [from - 0.07, top - 0.05, back - 0.07], [from - 0.07, top, back - 0.07], [to, top, back - 0.07]], { color: 0x9a6c40 });
  b.quad([[from - 0.07, top - 0.05, back], [to, top - 0.05, back], [to, top - 0.05, front + 0.05], [from - 0.07, top - 0.05, front + 0.05]], { color: 0x6b4a30 });

  for (const { wall, from, to, boards, deep } of SHELVES) shelves(b, wall, [from, to], boards, deep);
  beam(b, [0.51, 0.39, 0.032], [-1.4, 1.8, -3.58], { color: WOOD });
  beam(b, IN_LEFT.size(WALL_MAP.wide + 0.07, WALL_MAP.high + 0.07, 0.03), IN_LEFT.at(...WALL_MAP.at, 0.015), { color: DARK_WOOD });
  // The poster hangs beside the front door, where everybody can walk up to it.
  beam(b, IN_FRONT.size(POSTER.wide + 0.05, POSTER.high + 0.05, 0.022), IN_FRONT.at(...POSTER.at, 0.011), { color: 0x372920 });

  // The slab under the stove, and its pipe: a collar on the stove, a bend-free run, and a plate where it goes through the ceiling.
  const [sx, sz] = STOVE.at;
  b.box([1.0, 0.04, 1.0], [sx, FLOOR + 0.02, sz], { color: 0x8d8880, uv: (p) => part('concrete')(0.5 + p.x, 0.5 + p.z) });
  const [px, pz] = STOVE.pipe;
  const steel = { color: 0x3a3b3c, sides: 14, strip: null, gloss: 0.3 };
  const collar = FLOOR + 0.04 + STOVE_LOOK.high;
  pole(b, [px, collar - 0.05, pz], [px, CEILING + 0.02, pz], 0.068, { ...steel, cells: 3 });
  for (const y of [collar - 0.012, 1.75]) pole(b, [px, y, pz], [px, y + 0.03, pz], 0.0745, steel);
  b.lathe([[0.066, CEILING - 0.045], [0.08, CEILING - 0.04], [0.16, CEILING - 0.012], [0.165, CEILING]], [px, 0, pz], { color: 0x4a4b4c, sides: 14, gloss: 0.3 });

  for (const { box, at, turn } of rackBlocks()) beam(b, box, [at[0] + RACK.x, at[1] + top, at[2] + RACK.z], { color: 0xb98a58, turn });

  // The lamp on a chain.
  pole(b, [LAMP[0], 2.62, LAMP[2]], [LAMP[0], CEILING, LAMP[2]], 0.012, { color: IRON, sides: 4, strip: null });
  b.lathe([[0.17, 0], [0.13, 0.1], [0.04, 0.15]], LAMP, { color: 0x4a7f6a, sides: 14 });
  b.lathe([[0.038, 0.146], [0.126, 0.098], [0.167, 0]], LAMP, { color: new Color(1.5, 1.35, 1.0), sides: 14 });
  b.add(new Builder().ball(0.075, [0, 0, 0], { sides: 7 }).build(), { at: LAMP, color: new Color(2.4, 2.1, 1.5) });
}

/** The pictures of the room and of the board outside, which are on a sheet of their own (models/prints.ts). */
export const HANGS = { map: () => IN_LEFT.at(WALL_MAP.at[0], WALL_MAP.at[1], 0.08), poster: () => IN_FRONT.at(POSTER.at[0], POSTER.at[1], 0.08) };
export function officePrints(): Builder {
  const b = new Builder();
  const hang = (name: 'map' | 'poster', w: Wall, [a, y]: readonly [number, number], wide: number, high: number, out: number) =>
    b.quad([w.at(a - wide / 2, y - high / 2, out), w.at(a + wide / 2, y - high / 2, out), w.at(a + wide / 2, y + high / 2, out), w.at(a - wide / 2, y + high / 2, out)], { uvAt: onPrint(name), color: 0xe0dccf });
  hang('map', IN_LEFT, WALL_MAP.at, WALL_MAP.wide, WALL_MAP.high, 0.0315);
  hang('poster', IN_FRONT, POSTER.at, POSTER.wide, POSTER.high, 0.0235);
  // Over the map of the notice board, which is small on the sheet of the buildings.
  hang('map', FRONT, [HALF + 1.42 + 1.47 * 0.398, 1.4 + 0.9 * 0.5], 1.47 * 0.722, 0.9 * 0.88, 0.078);
  const [w, d] = [RUG.wide / 2, RUG.deep / 2];
  for (const y of [0.006, 0.012]) b.quad([[RUG.x - w, FLOOR + y, RUG.z + d], [RUG.x + w, FLOOR + y, RUG.z + d], [RUG.x + w, FLOOR + y, RUG.z - d], [RUG.x - w, FLOOR + y, RUG.z - d]], { uvAt: onPrint('rug'), color: y < 0.01 ? 0x4a4038 : 0xd8d0c4 });
  return b;
}

/** The rack for maps on the counter: where it stands, its pockets one behind the other, and how far each board leans back. */
export const RACK = { x: -0.78, z: -0.86, pockets: 3, step: 0.052, lift: 0.05, lean: 16, wide: 0.236, foot: 0.05 };
/** Its boards, measured from the middle of its foot: the same for the eyes and for the physics. */
export function rackBlocks(): { box: V3; at: V3; turn?: V3 }[] {
  const { pockets, step, lift, lean, wide, foot } = RACK;
  const a = (lean * Math.PI) / 180;
  const out: { box: V3; at: V3; turn?: V3 }[] = [];
  for (let i = 0; i < pockets; i++) {
    const [y, z] = [i * lift, foot - i * step];
    const high = 0.13;
    out.push({ box: [wide - 0.016, high, 0.006], at: [0, y + 0.012 + (high / 2) * Math.cos(a) - 0.003 * Math.sin(a), z - (high / 2) * Math.sin(a) - 0.003 * Math.cos(a)], turn: [-lean, 0, 0] });
    out.push({ box: [wide - 0.016, y + 0.012, 0.036], at: [0, (y + 0.012) / 2, z + 0.014] }, { box: [wide - 0.016, 0.05, 0.006], at: [0, y + 0.025, z + 0.034] });
  }
  for (const s of [-1, 1]) out.push({ box: [0.008, 0.11, 0.1], at: [s * (wide / 2 - 0.004), 0.055, foot - 0.01] }, { box: [0.008, 0.19, 0.075], at: [s * (wide / 2 - 0.004), 0.095, foot - 0.095] });
  return out;
}

/** What lies on the counter. Each stands on 0, and the player can take it. */
export type DeskThing = 'pen_jar' | 'postcards';
export function deskThing(name: DeskThing): Builder {
  const b = newSheet();
  const paper = (w: number, d: number, y: number, tint: number, back: number) => {
    b.box([w, y, d], [0, y / 2, 0], { color: back });
    const [x0, x1, z0, z1] = [-w / 2 + 0.003, w / 2 - 0.003, d / 2 - 0.003, -d / 2 + 0.003];
    b.quad([[x0, y + 0.001, z0], [x1, y + 0.001, z0], [x1, y + 0.001, z1], [x0, y + 0.001, z1]], { uvAt: (u, v) => part('map')(0.08 + u * 0.55, 0.1 + 0.8 * v), color: tint });
  };
  if (name === 'pen_jar') {
    b.lathe([[0, 0], [0.042, 0], [0.045, 0.11], [0.038, 0.11], [0.036, 0.02], [0, 0.02]], [0, 0, 0], { color: 0x4d6d8a, sides: 10 });
  } else if (name === 'postcards') paper(0.15, 0.1, 0.03, 0xffe0c0, 0xe8e2d2);
  return b;
}

/** Empty shelves along a wall: store.ts fills them. Heights are above the floor; the last one is the top board. */
function shelves(b: Builder, w: Wall, [from, to]: [number, number], heights: number[], deep: number) {
  const middle = (from + to) / 2;
  const top = heights[heights.length - 1];
  for (const a of [from, to]) beam(b, w.size(BOARD, top, deep), w.at(a, FLOOR + top / 2, deep / 2), { color: WOOD });
  for (const h of heights) beam(b, w.size(to - from - BOARD, BOARD, deep), w.at(middle, FLOOR + h, deep / 2), { color: WOOD });
}
/** The same for the physics. Under the lowest board it is closed, so that nothing rolls away under it. */
const shelfBlocks = () => SHELVES.flatMap(({ wall: w, from, to, boards, deep }): Block[] => {
  const top = boards[boards.length - 1];
  return [
    ...[from, to].map((a): Block => ({ box: w.size(BOARD, top, deep), at: w.at(a, FLOOR + top / 2, deep / 2), unseen: true })),
    ...boards.map((h, i): Block => { const low = i ? h - BOARD / 2 : 0; return { box: w.size(to - from, h + BOARD / 2 - low, deep), at: w.at((from + to) / 2, FLOOR + (h + BOARD / 2 + low) / 2, deep / 2), unseen: true }; }),
  ];
});

/** Walls with their holes, the roofs, and whatever one can walk into. */
function blocks(): Block[] {
  const out: Block[] = [
    { box: [HALF * 2, FLOOR, HALF + PORCH - 0.02], at: [0, FLOOR / 2, (PORCH - HALF) / 2 - 0.01] },
    { box: [2.2, 0.234, 0.31], at: [0, 0.117, PORCH + 0.145] }, { box: [2.2, 0.117, 0.32], at: [0, 0.058, PORCH + 0.46] },
    // Ceiling and gables in one: they close the house for the light.
    { box: [HALF * 2 - 0.1, 0.3, HALF * 2 - 0.02], at: [0, CEILING + 0.16, 0], shade: true },
  ];
  const piece = (w: Wall, from: number, to: number, low: number, high: number) => {
    if (to - from > 0.02 && high - low > 0.02) out.push({ box: w.size(to - from, high - low, THICK - 0.03), at: w.at((from + to) / 2, (low + high) / 2, -THICK / 2) });
  };
  WALLS.forEach((w, i) => {
    // The small windows let in no light worth a block.
    const holes = i === 2 ? [BACK_DOOR] : [...WINDOWS[i].filter((h) => h.to - h.from > 0.55), ...(i === 0 ? [DOOR] : [])];
    let done = i % 2 ? THICK : 0.02;
    for (const h of holes) {
      piece(w, done, h.from, FLOOR, WALL_TOP);
      if (h !== DOOR) piece(w, h.from, h.to, FLOOR, h.low);
      piece(w, h.from, h.to, h.high, WALL_TOP);
      done = h.to;
    }
    piece(w, done, w.long - (i % 2 ? THICK : 0.02), FLOOR, WALL_TOP);
  });
  const low = RIDGE - EAVE * PITCH;
  for (const s of [-1, 1]) out.push(roofBlock('z', SOUTH - NORTH - 0.02, (SOUTH + NORTH) / 2, [s * EAVE, low], [0, RIDGE]));
  out.push(roofBlock('x', HALF * 2 + 0.2, 0, [EDGE, LOW], [HALF + 0.05, HIGH]));
  for (const x of POSTS) out.push({ box: [0.13, 2.15, 0.13], at: [x, FLOOR + 1.08, RAIL] });
  for (const s of [-1, 1]) {
    out.push({ box: [2.3, 0.92, 0.08], at: [s * 2.4, FLOOR + 0.46, RAIL], unseen: true }, { box: [0.08, 0.92, 1.6], at: [s * 3.62, FLOOR + 0.46, HALF + 0.85], unseen: true });
    out.push({ box: [0.42, 0.36, 0.42], at: [s * 1.5, 0.18, PORCH + 0.42] });
  }
  const { from, to, front, back, top } = COUNTER;
  out.push(
    { box: [to - from - 0.02, top - FLOOR - 0.01, front - back - 0.02], at: [(from + to) / 2, (top + FLOOR) / 2 - 0.005, (front + back) / 2] },
    { box: [to - from + 0.06, 0.05, front - back + 0.12], at: [(from + to) / 2 - 0.03, top - 0.025, (front + back) / 2], unseen: true },
    { box: [1.4, 0.42, 0.42], at: [2.15, FLOOR + 0.21, HALF + 0.36], unseen: true },
    { box: [0.13, 1.8, 0.13], at: [STOVE.pipe[0], FLOOR + 1.6, STOVE.pipe[1]], unseen: true }, ...shelfBlocks(),
    { box: [0.8, 0.56, 0.28], at: [HALF - 2.75, 0.86, -HALF - 0.24] }, ...BACK_STEPS.map(([top, z, long]): Block => ({ box: [1.08, top - 0.01, long], at: [HALF - 4.27, top / 2, z] })),
  );
  return out;
}

/** The screen door, from its hinges at x = 0. */
function officeDoor(): Model {
  const b = newSheet();
  const [wide, high, deep] = [0.93, 2.02, 0.035];
  const bar = (w: number, h: number, x: number, y: number, turn = 0, d = deep) => beam(b, [w, h, d], [x, y, 0], { color: 0xcf9a62, turn: [0, 0, turn] });
  for (const x of [0.045, wide - 0.045]) bar(0.09, high, x, high / 2);
  const inside = wide - 0.18;
  for (const [y, h] of [[0.09, 0.18], [0.72, 0.07], [0.86, 0.07], [high - 0.05, 0.1]]) bar(inside, h, wide / 2, y, 0, deep - 0.004);
  bar(0.045, 0.505, wide / 2, 0.4325, 0, deep - 0.008);
  // Short braces across the corners of both halves.
  for (const [low, top, size] of [[0.18, 0.685, 0.17], [0.895, high - 0.1, 0.24]]) {
    for (const [x, s] of [[0.09, 1], [wide - 0.09, -1]]) for (const [y, t] of [[low, 1], [top, -1]]) bar(size * Math.SQRT2 - 0.03, 0.028, x + (s * size) / 2, y + (t * size) / 2, -s * t * 45, deep - 0.012);
  }
  for (const s of [-1, 1]) {
    const x = s > 0 ? [0.08, wide - 0.08] : [wide - 0.08, 0.08];
    b.quad([[x[0], 0.1, s * 0.006], [x[1], 0.1, s * 0.006], [x[1], high - 0.08, s * 0.006], [x[0], high - 0.08, s * 0.006]], { uvAt: part('mesh'), cells: [1, 2] });
    b.box([0.025, 0.16, 0.03], [wide - 0.045, 1.0, s * 0.032], { color: IRON, gloss: 0.3 });
  }
  for (const y of [0.25, 1.02, 1.8]) pole(b, [0.004, y - 0.045, deep / 2], [0.004, y + 0.045, deep / 2], 0.011, { color: IRON, sides: 5, strip: null });
  bounced(b, (_, __, light) => light.add(new Color(0.14, 0.125, 0.105)));
  return {
    looks: { buildings: b },
    blocks: [{ box: [wide - 0.02, high, 0.04], at: [wide / 2, high / 2, 0], unseen: true }],
  };
}

/** The back door: painted, with two panes, and a knob on both sides at its free end. */
function backDoor(): Model {
  const b = newSheet();
  const { wide, high, deep } = BACK_LEAF;
  b.box([wide, high, deep], [wide / 2, high / 2, 0], { color: 0xcfc8b8 });
  const [picture, z, look] = [part('door'), deep / 2 + 0.002, { color: 0xdcd6c8, gloss: 0.14 }];
  b.quad([[0, 0, z], [wide, 0, z], [wide, high, z], [0, high, z]], { ...look, uvAt: picture });
  b.quad([[wide, 0, -z], [0, 0, -z], [0, high, -z], [wide, high, -z]], { ...look, uvAt: (u, v) => picture(1 - u, v) });
  for (const [x, y, end] of BACK_KNOBS) {
    pole(b, [x, y, Math.sign(end) * z], [x, y, end], 0.011, { color: 0xb8954e, sides: 6, strip: null, gloss: 0.4 });
    b.ball(0.029, [x, y, end], { color: 0xc6a25a, sides: 10, gloss: 0.5 });
  }
  bounced(b, (_, n, light) => light.multiplyScalar(0.7).add(new Color(0.3, 0.27, 0.225).multiplyScalar(n.z < 0 ? 1 : 0.5)));
  return { looks: { buildings: b }, blocks: [] };
}

/** The sign at the entrance, between two posts, with the way to everything on a small board. */
function officeSign(): Model {
  const b = newSheet();
  const x = 1.08;
  for (const s of [-1, 1]) {
    pole(b, [s * x, 0, 0], [s * x, 2.42, 0], 0.12, { color: 0xa8713f, sides: 10, cells: 2 });
    disc(b, 'log_end', 0.135, [s * 1.42, 2.52, 0], s * 90, { sides: 9 });
  }
  pole(b, [-1.42, 2.52, 0], [1.42, 2.52, 0], 0.135, { color: 0xb8814c, sides: 9, cells: 2 });
  const back: Wall = { long: 0, turn: 0, size: (a, y, o) => [a, y, o], at: (a, y, o) => [a, y, o] };
  // The big board hangs from the log; its back is plain.
  beam(b, [1.86, 0.06, 0.05], [0, 2.32, 0], { color: 0x8a5f38 });
  plate(b, back, 'welcome', [-0.92, 0.92], [1.26, 2.29], -0.025, { deep: 0.05, back: 0xb98652 });
  plate(b, back, 'arrows', [-1.62, -0.5], [0.55, 1.005], 0.125, { deep: 0.035, back: 0xb98652 });
  plate(b, back, 'speed', [-1.62, -0.5], [0.34, 0.52], 0.125, { deep: 0.035, back: 0xb98652 });
  bounced(b, (_, __, light) => light.add(new Color(0.04, 0.04, 0.03)));
  return {
    looks: { buildings: b },
    blocks: [...[-1, 1].map((s): Block => ({ box: [0.15, 2.4, 0.15], at: [s * x, 1.2, 0] })), { box: [1.84, 1.02, 0.045], at: [0, 1.775, 0] }, { box: [1.1, 0.64, 0.03], at: [-1.06, 0.67, 0.14] }, { box: [2.8, 0.15, 0.15], at: [0, 2.52, 0], shade: true }],
  };
}

/** A white pole on a round foot, without its flag. */
function flagpole(): Model {
  const b = newSheet();
  const at: V3 = [0, 0, 0];
  b.lathe([[0.3, 0], [0.28, 0.1], [0, 0.13]], at, { color: 0xb9b6ae, sides: 12, uv: (p) => part('concrete')(0.5 + p.x, 0.5 + p.z) });
  const white = { color: 0xe6e7e4, gloss: 0.3 };
  b.rod(0.055, 6.4, [0, 3.2, 0], { ...white, top: 0.032, sides: 10 }).ball(0.075, [0, 6.44, 0], { color: 0xd2a945, gloss: 0.5, sides: 10 });
  b.box([0.03, 0.14, 0.03], [0, 1.2, 0.07], { color: 0x8b8d8c, gloss: 0.3 });
  for (const s of [-1, 1]) pole(b, [s * 0.012, 1.2, 0.09], [s * 0.012, 6.3, 0.06], 0.006, { color: 0xd9d4c4, sides: 3, strip: null });
  return { looks: { buildings: b }, blocks: [{ box: [0.08, 6.4, 0.08], at: [0, 3.2, 0], unseen: true }] };
}

const onDesk = (name: DeskThing) => (): Model => ({ looks: { buildings: deskThing(name) }, blocks: [] });
export const MODELS = {
  office, office_door: officeDoor, office_back_door: backDoor, office_sign: officeSign, flagpole, pen_jar: onDesk('pen_jar'),
  postcards: onDesk('postcards'),
} satisfies Models;
