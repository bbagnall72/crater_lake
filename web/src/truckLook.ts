import { DASH_UP, dashboard, gloveDoor, steering } from './objects/dashboard';
import { onLogo, WORDS } from './objects/showLogo';
import { doorHandle, doorPanel, handlePlace, type DoorSize } from './objects/doorPanel';
import { mirrorHousing } from './objects/rearMirror';
import { gearLever, truckConsole } from './objects/truckConsole';
import { plain } from './objects/truckInside';
import { frontSeat, rearBench } from './objects/truckSeats';
import { CylinderGeometry, TorusGeometry, Vector3 } from 'three';
import { Builder, type Uv } from './engine/build';
import type { V3 } from './engine/shapes';

/** Places on art/sheet.webp: left, top, width and height, from 0 to 1. */
type Cut = [number, number, number, number];
const cut = (x: number, y: number, w: number, h: number): Cut => [x / 1024, y / 1024, w / 1024, h / 1024];
export const PLATE = cut(897, 257, 126, 62);
/** Plain white: only the colour shows. */
export const PLAIN = cut(920, 472, 16, 16);
/** Scratched and a little rusty, for metal and stone. */
export const STEEL = cut(530, 530, 470, 470);
export const PLY = cut(6, 454, 372, 436);
export const GO_AWAY = cut(0, 0, 512, 448);

/** Covers a shape with a part of the sheet, at half a metre for the whole part. */
export const onSheet = ([x, y, w, h]: Cut, size = 0.5): Uv => (p, f) => {
  if (w < 0.03) return [x + w / 2, y + h / 2];
  const n = [Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)];
  const way = n.indexOf(Math.max(...n));
  const fold = (a: number) => { const t = Math.abs(((a / size) % 2 + 2) % 2 - 1); return 0.02 + 0.96 * t; };
  return [x + w * fold(way === 0 ? p.z : p.x), y + h * fold(way === 1 ? p.z : p.y)];
};
export const spread = ([x, y, w, h]: Cut) => (u: number, v: number): [number, number] => [x + u * w, y + (1 - v) * h];

const PAINT = 0x780913;
const BLACK = 0x17181a;
const TRIM = 0x26282b;
const CHROME = 0x9ea1a4;
const TYRE = 0x2a2a2b;
const FABRIC = 0x4b4a49;
const GLOSS = 0.42;

/** The truck looks north. These are measured from its middle, on the ground. */
export const FRONT_WHEEL = -1.8;
export const REAR_WHEEL = 1.6;
export const HOOD: V3 = [0, 1.22, -1.4];
/** The floor of the bed, in the middle. */
export const BED: V3 = [0, 0.77, 1.75];
const WHEEL = 0.385;
const ARCH = 0.475;
const BELT = 1.2;
/** Where the doors begin and end, from front to back, and the height of the sill under them. */
const DOORS = [-1.2, -0.05, 0.9];
const SILL = 0.56;
/** Half of the dark line round a door. */
const GAP = 0.005;
const ROOF = 1.71;

const line = (points: [number, number][]) => (at: number) => {
  let i = points.findIndex((p) => p[0] >= at);
  if (i < 0) return points[points.length - 1][1];
  if (i === 0) return points[0][1];
  const [a, b] = [points[i - 1], points[i]];
  const t = (at - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * t;
};
const ease = (low: number, high: number, x: number) => { const t = Math.max(0, Math.min(1, (x - low) / (high - low))); return t * t * (3 - 2 * t); };

/** Half the width of the body, and the height of its shoulder, from front to back. */
const halfAt = (z: number) => 0.925 - 0.06 * Math.max(0, (-1.9 - z) / 0.55) ** 2 - 0.085 * (1 - Math.sqrt(1 - Math.min(1, Math.max(0, (-2.24 - z) / 0.205)) ** 2)) - 0.02 * Math.max(0, (z - 2.2) / 0.4) ** 2;
const topAt = line([[-2.56, 1.07], [-2.4, 1.115], [-2.1, 1.16], [-1.7, 1.185], [-1.3, BELT], [0.9, BELT], [0.96, 1.265], [2.62, 1.265]]);
const footAt = line([[-2.6, 0.62], [-2.28, 0.6], [-2.2, 0.44], [2.05, 0.44], [2.62, 0.5]]);
/** The front of the truck is round, seen from above. */
const noseAt = (x: number) => -2.6 + 0.15 * (Math.abs(x) / 0.78) ** 2.4;

/** How far out the side is at this height. */
function sideAt(y: number, z: number) {
  const low = y < 0.8 ? 0.045 * ((0.8 - y) / 0.38) ** 2 : 0;
  const high = y > 0.86 ? 0.05 * ((y - 0.86) / 0.4) ** 1.6 : 0;
  let flare = 0;
  for (const wheel of [FRONT_WHEEL, REAR_WHEEL]) {
    const far = Math.hypot(z - wheel, y - WHEEL);
    flare = Math.max(flare, 0.034 * (1 - ease(ARCH + 0.02, ARCH + 0.3, far)));
  }
  // The line along the doors dies away before it reaches the wheels.
  const crease = 0.012 * Math.exp(-(((y - 0.93) / 0.06) ** 2)) * ease(-1.25, -0.9, z) * ease(0.95, 0.7, z);
  return halfAt(z) - low - high + crease + flare;
}

function arch(z: number) {
  for (const wheel of [FRONT_WHEEL, REAR_WHEEL]) {
    const d = z - wheel;
    if (Math.abs(d) < ARCH) return WHEEL + Math.sqrt(ARCH * ARCH - d * d);
  }
  return 0;
}

/** Runs a line of places at even steps. */
const along = (places: number[]) => (u: number) => {
  const t = u * (places.length - 1);
  const i = Math.min(places.length - 2, Math.floor(t));
  return places[i] + (places[i + 1] - places[i]) * (t - i);
};
const round = (wheel: number) => Array.from({ length: 25 }, (_, i) => wheel - ARCH * Math.cos((i / 24) * Math.PI));
const steps = (from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count);

/** Draws the right-hand half with `draw`, and its mirror image. */
function both(into: Builder, draw: (half: Builder) => void) {
  const half = new Builder(onSheet(PLAIN));
  draw(half);
  into.join(half).join(half, undefined, undefined, true);
}

/** What lights up while the truck blinks: the lamps at its corners, and one on each mirror, which moves with its door. */
export interface Signals { corners: Builder; front_right: Builder; front_left: Builder }
/** `housings` are the insides of the lamps, front and rear, and `covers` the clear and coloured glass over them. */
export interface TruckLook { body: Builder; glass: Builder; housings: Builder; covers: Builder; signals: Signals; hood: Builder; tailgate: Builder; tailgateHandle: Builder; steering: Builder; doors: Record<DoorName, Builder>; cabin: Builder; gear: Builder; panels: Record<DoorName, Builder>; handles: Record<DoorName, Builder> }

/**
 * Wally's red pickup, after docs/art_reference/00.red truck orthogonal.jpeg but without its maker's name. The hood is on
 * its own because it opens; it is measured from its hinge line. The doors open too; they are where they are when shut.
 */
export function drawTruck(): TruckLook {
  const body = new Builder(onSheet(PLAIN));
  const glass = new Builder(onSheet(PLAIN));
  both(body, side);
  both(body, cabSide);
  both(body, wheels);
  both(body, rearCorner);
  both(body, frontCorner);
  both(body, front);
  both(body, bumper);
  const [housings, covers] = [new Builder(onSheet(PLAIN)), new Builder(onSheet(PLAIN))];
  both(housings, rearHousing);
  both(housings, frontHousing);
  both(covers, rearCover);
  both(covers, frontCover);
  cab(body, glass);
  bed(body);
  back(body);
  inside(body);
  // Underneath: frame, axles, tank, exhaust.
  body.box([1.5, 0.22, 4.7], [0, 0.47, 0.05], { color: 0x141414 });
  for (const z of [FRONT_WHEEL, REAR_WHEEL]) body.rod(0.05, 1.5, [0, WHEEL, z], { turn: [0, 0, 90], color: 0x1c1c1c, sides: 6 });
  body.rod(0.035, 1.6, [0.5, 0.33, 1.8], { turn: [90, 0, 0], color: 0x4a4744, sides: 6 });
  const [gate, flap] = [new Builder(onSheet(PLAIN)), new Builder(onSheet(PLAIN))];
  tailgate(gate);
  tailgateHandle(flap);
  const cabin = new Builder(plain);
  for (const x of [-0.42, 0.42]) frontSeat(cabin, x, -0.3, 0.52);
  rearBench(cabin, 0.58, 1.5);
  truckConsole(cabin);
  mirrorHousing(cabin);
  const gear = new Builder(plain);
  gearLever(gear);
  const [doors, panels, handles] = [{}, {}, {}] as [TruckLook['doors'], TruckLook['panels'], TruckLook['handles']];
  for (const place of ['front', 'rear'] as const) {
    const right = new Builder(onSheet(PLAIN));
    door(right, place === 'front');
    doors[`${place}_right`] = right;
    doors[`${place}_left`] = new Builder(onSheet(PLAIN)).join(right, undefined, undefined, true);
    const [panel, handle] = [new Builder(plain), new Builder(plain)];
    const size = panelSize(`${place}_right`);
    doorPanel(panel, size);
    doorHandle(handle, handlePlace(size).long);
    [panels[`${place}_right`], handles[`${place}_right`]] = [panel, handle];
    [panels[`${place}_left`], handles[`${place}_left`]] = [panel, handle].map((b) => new Builder(plain).join(b, undefined, undefined, true));
  }
  return { body, glass, housings, covers, signals: drawSignals(), hood: hood(), tailgate: gate, tailgateHandle: flap, steering: steering(onSheet(PLAIN), STEERING), doors, cabin, gear, panels, handles };
}

/** Fenders, doors and the side of the bed in one sheet, with holes for the wheels. */
function side(b: Builder) {
  const foot = (at: number) => Math.max(footAt(at), arch(at));
  const sheet = (places: number[], up: number, top: (at: number) => number) => {
    const z = along(places.slice().reverse());
    b.surface(places.length - 1, up, (u, v) => {
      const at = z(u);
      const y = foot(at) + (top(at) - foot(at)) * v;
      return [sideAt(y, at), y, at];
    }, { color: PAINT, gloss: GLOSS });
  };
  const [front, , back] = DOORS;
  sheet([FENDER, ...round(FRONT_WHEEL).filter((z) => z > FENDER + 0.004), -1.26, front], 22, topAt);
  sheet([back, 0.93, 0.965, 1.05, ...round(REAR_WHEEL), 2.14, 2.3, CORNER], 22, topAt);
  sheet([front, ...steps(front, back, 8), back], 3, () => SILL);
  // The rolled edge of the wheel arch, and the dark well behind it.
  for (const wheel of [FRONT_WHEEL, REAR_WHEEL]) {
    const start = wheel === FRONT_WHEEL ? 0.5 : 0.12; // the front end goes behind the bumper
    const rim = (u: number, out: number, end = start) => { const a = 0.12 + u * (Math.PI - end - 0.12); return [wheel + (ARCH - out) * Math.cos(a), WHEEL + (ARCH - out) * Math.sin(a)]; };
    b.surface(20, 1, (u, v) => { const [zz, y] = rim(u, (1 - v) * 0.034 - 0.004); return [sideAt(Math.max(y, 0.44), zz) - 0.001 - (1 - v) * 0.03, y, zz]; }, { color: 0x6d1014 });
    // The well is seen from below, and from above with the hood open.
    for (const above of [false, true]) b.surface(16, 1, (u, v) => { const [zz, y] = rim(above ? 1 - u : u, -0.03, 0.12); return [0.5 + v * 0.36, y, zz]; }, { color: 0x0c0c0c });
    b.surface(16, 1, (u, v) => { const [zz, y] = rim(u, -0.03, 0.12); return [0.56, WHEEL - 0.1 + (y - WHEEL + 0.1) * v, zz]; }, { color: 0x0a0a0a });
  }
  // Seams between the panels: thin dark strips that follow the sheet.
  const seam = (points: [number, number][], wide = 0.009) => {
    for (let i = 1; i < points.length; i++) {
      const [[z0, y0], [z1, y1]] = [points[i - 1], points[i]];
      const long = Math.hypot(z1 - z0, y1 - y0);
      const [nz, ny] = [(-(y1 - y0) / long) * wide * 0.5, ((z1 - z0) / long) * wide * 0.5];
      for (const turned of [false, true]) b.surface(Math.ceil(long / 0.09), 1, (s, v) => {
        const u = turned ? 1 - s : s;
        const [zz, y] = [z0 + (z1 - z0) * u + nz * (v * 2 - 1), y0 + (y1 - y0) * u + ny * (v * 2 - 1)];
        return [sideAt(y, zz) + 0.0025, y, zz];
      }, { color: 0x250507 });
    }
  };
  seam([[0.945, 1.26], [0.945, 0.46]], 0.016);
  // The frame round the doors: sill, both ends, and the post between them.
  b.box([0.36, 0.06, back - front], [0.72, SILL - 0.028, (front + back) / 2], { color: 0x2a0c0f });
  for (const [z, way] of [[front, 1], [back, -1]]) {
    b.box([0.085, BELT - SILL + 0.1, 0.01], [0.8625, (BELT + SILL) / 2, z - way * 0.004], { color: 0x1d1e21 });
    b.box([0.255, 0.54, 0.01], [0.6925, 0.83, z - way * 0.004], { color: 0x1d1e21 }); // lower than the dashboard
  }
  b.box([0.05, BELT - SILL, 0.09], [0.77, (BELT + SILL) / 2, DOORS[1]], { color: 0x1d1e21 });
  // A rocker strip, a side badge and the fuel lid.
  b.box([0.012, 0.028, 0.2], [sideAt(1.06, -1.5) + 0.004, 1.06, -1.5], { color: 0xc4c7c9, gloss: 0.8 });
  b.surface(24, 1, (u, v) => {
    const a = -u * Math.PI * 2;
    const [y, zz] = [1.03 + Math.sin(a) * (0.078 - v * 0.008), 1.17 + Math.cos(a) * (0.078 - v * 0.008)];
    return [sideAt(y, zz) + 0.002, y, zz];
  }, { color: 0x250507 });
  b.surface(1, 1, (u, v) => [sideAt(0.5, 0) - 0.05 * (1 - v), 0.4 + v * 0.045, 0.98 - u * 2.2], { color: 0x1a1a1a });
  // The top of the fender, from its shoulder to the hood. In front of this the corner takes over.
  b.surface(10, 4, (u, v) => fenderTop(-1.4 + (FENDER + 1.4) * u, v), { color: PAINT, gloss: GLOSS });
  for (const turned of [false, true]) {
    b.surface(16, 1, (s, v) => {
      const zz = -1.4 + (nose(LAMP.hood)[2] + 1.4) * (turned ? 1 - s : s);
      return [SPLIT, lerp(Math.max(hoodEdge(zz) - 0.13, LAMP.high + 0.012), hoodEdge(zz), v), zz]; // it ends above the headlamp
    }, { color: 0x6d1014 });
  }
}

/** Across the top of the right-hand fender at one place, from the shoulder (0) to the hood (1). */
function fenderTop(z: number, v: number, x = sideAt(topAt(z), z), y = topAt(z)): V3 {
  return [x + (SPLIT - x) * v, y + (hoodEdge(z) - y) * Math.sin((v * Math.PI) / 2), z];
}

/** Tyre with a rounded shoulder and tread, and a five-spoke wheel. */
function wheels(b: Builder) {
  const w = new Builder(onSheet(PLAIN));
  const outline: [number, number][] = [[0.24, -0.1], [0.3, -0.125], [0.35, -0.115], [0.378, -0.085], [0.385, -0.05], [0.385, 0.05], [0.378, 0.085], [0.35, 0.115], [0.3, 0.125], [0.242, 0.1]];
  w.lathe(outline, [0, 0, 0], { sides: 30, color: TYRE });
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    for (const s of [-1, 1]) w.box([0.045, 0.075, 0.016], [Math.sin(a + s * 0.03) * 0.378, s * 0.066, Math.cos(a + s * 0.03) * 0.378], { turn: [0, (a * 180) / Math.PI, 0], color: 0x363636 });
  }
  w.lathe([[0.262, 0.1], [0.256, 0.114], [0.246, 0.108], [0.232, 0.05], [0.2, 0.03], [0.03, 0.03]], [0, 0, 0], { sides: 30, color: 0x74777a, gloss: 0.4 });
  w.lathe([[0.215, 0.041], [0, 0.041]], [0, 0, 0], { sides: 20, color: 0x26282a });
  // Five pairs of spokes that run into the rim.
  for (let i = 0; i < 10; i++) {
    const a = ((i >> 1) / 5) * Math.PI * 2;
    const s = i % 2 ? 1 : -1;
    w.surface(3, 5, (u, v) => {
      const r = 0.05 + v * 0.198;
      const wide = 0.017 + 0.02 * v ** 3 + 0.004 * (1 - v);
      const side = s * (0.026 + v * 0.018) + (0.5 - u) * 2 * wide;
      const y = 0.1 - 0.014 * Math.sin(v * 3.1) - Math.abs(u - 0.5) ** 2 * 0.09;
      return [Math.sin(a) * r + Math.cos(a) * side, y, Math.cos(a) * r - Math.sin(a) * side];
    }, { color: 0xa6a9ac, gloss: 0.55 });
  }
  w.lathe([[0.075, 0.07], [0.068, 0.108], [0.03, 0.116], [0, 0.116]], [0, 0, 0], { sides: 14, color: 0x9a9da0, gloss: 0.55 });
  for (const z of [FRONT_WHEEL, REAR_WHEEL]) b.join(w, [0.79, WHEEL, z], [0, 0, -90]);
}

/** How far back the round front corner goes along the side, and the line between the hood and the fender. */
const [FENDER, SPLIT] = [-2.15, 0.735];
/** Where the straight front ends and the corner begins: just inside the edge of the grille. */
const FACE = 0.6;
const NOSE: [number, number][] = [[FACE, noseAt(FACE)], [0.81, -2.453], [0.889, -2.39], [halfAt(FENDER), FENDER]];

/**
 * The right-hand front corner of the truck in one curve, like `cornerAt` for the rear: `s` runs from the grille (0) round to the
 * side (1), and from -1 to 0 along the front from its middle. Paint, bumper, glass and the inside of the lamp all follow it,
 * `inset` metres further in, so that no gap can open between them. Without `y` it is the plain curve, as the bumper has it.
 */
function nose(s: number, y?: number, inset = 0): V3 {
  let [x, z, dx, dz] = [0, 0, 0, 0];
  if (s <= 0) {
    x = FACE * (1 + s);
    z = noseAt(x);
    [dx, dz] = [1, ((0.15 * 2.4) / 0.78) * (x / 0.78) ** 1.4];
  } else {
    const r = 1 - s;
    const [a, b, c] = [r * r, 2 * r * s, s * s];
    x = NOSE[0][0] * a * r + NOSE[1][0] * 3 * a * s + NOSE[2][0] * 3 * r * c + NOSE[3][0] * c * s;
    z = NOSE[0][1] * a * r + NOSE[1][1] * 3 * a * s + NOSE[2][1] * 3 * r * c + NOSE[3][1] * c * s;
    dx = (NOSE[1][0] - NOSE[0][0]) * a + (NOSE[2][0] - NOSE[1][0]) * b + (NOSE[3][0] - NOSE[2][0]) * c;
    dz = (NOSE[1][1] - NOSE[0][1]) * a + (NOSE[2][1] - NOSE[1][1]) * b + (NOSE[3][1] - NOSE[2][1]) * c;
  }
  const long = Math.hypot(dx, dz);
  // The body leans in toward the top and the bottom, as much as its side does.
  const deep = inset + (y === undefined ? 0 : halfAt(z) - sideAt(y, z));
  // Where it meets the side it is measured straight inward, as the side is.
  return [x - (dz / long) * deep, y ?? 0, z + (dx / long) * deep * (1 - ease(0.75, 1, s))];
}
/** Which way the front looks there, in degrees about the upright. */
const facing = (s: number) => { const [p, q] = [nose(s), nose(s, undefined, 1)]; return (-Math.asin(p[0] - q[0]) * 180) / Math.PI; };
/** The place on the curve that is this far to the right, or this far back. */
const find = (axis: 0 | 2, to: number) => { let [low, high] = [0, 1]; for (let i = 0; i < 24; i++) { const s = (low + high) / 2; if (nose(s)[axis] < to) low = s; else high = s; } return low; };

/** The headlamp: a tall part that goes round the corner to a slanted end, and a tab under it beside the grille. */
const LAMP = {
  foot: 0.728, low: 0.805, high: 1.015, deep: 0.072, inner: 0.02, hood: find(0, SPLIT),
  ends: [find(2, -2.325), find(2, -2.205)], ambers: [find(2, -2.385), find(2, -2.335)], tab: [find(0, 0.675), find(0, 0.7)],
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
/** Its slanted end, where the amber glass begins, and the slanted side of the tab. */
const lampEnd = (y: number) => lerp(LAMP.ends[0], LAMP.ends[1], (y - LAMP.low) / 0.15);
const lampAmber = (y: number) => lerp(LAMP.ambers[0], LAMP.ambers[1], (y - LAMP.low) / 0.21);
const lampTab = (y: number) => lerp(LAMP.tab[0], LAMP.tab[1], (y - LAMP.foot) / (LAMP.low - LAMP.foot));
const HEIGHTS = [LAMP.low, LAMP.low + 0.007, 0.855, 0.905, 0.955, 0.985, LAMP.high - 0.007, LAMP.high];

/** The frame of the grille: its lower and upper edge, half its width, and how round its corners are. */
const GRILLE = { low: 0.7, top: 1.085, wide: 0.597, round: 0.078 };

/** The height of the hood `v` of the way back from its front edge, not counting how it bulges in the middle. */
const hoodLine = (z: number, v: number) => topAt(Math.max(z, -2.45)) - 0.055 * (1 - ease(0, 0.1, v)) ** 2 - (z < -2.45 ? (-2.45 - z) * 0.28 : 0);
/** Its front edge follows the same curve as the paint under it. */
const hoodFront = (x: number) => nose(Math.abs(x) < FACE ? Math.abs(x) / FACE - 1 : find(0, Math.abs(x)), 1.045)[2] - 0.004;
/** The height of the side of the hood, which the fender meets. */
const hoodEdge = (z: number) => { const front = hoodFront(0.73); return hoodLine(z, Math.max(0, (z - front) / (HOOD[2] - front))) + 0.022; };

/** The paint of the front corner: all round the lamp, and over the top to the hood. */
function frontCorner(b: Builder) {
  const look = { color: PAINT, gloss: GLOSS };
  const { foot, low, high, hood } = LAMP;
  const shoulder = (s: number) => lerp(hoodEdge(nose(hood)[2]), topAt(FENDER), (s - hood) / (1 - hood));
  const band = (across: number, up: number, from: (y: number) => number, bottom: (s: number) => number, top: (s: number) => number) => b.surface(across, up, (u, v) => {
    // The ends may slant, so the height is worked out first.
    const y0 = bottom(1 - u) + (top(1 - u) - bottom(1 - u)) * v;
    const s = 1 - (1 - from(y0)) * u;
    return nose(s, bottom(s) + (top(s) - bottom(s)) * v);
  }, look);
  const edge = (s: number) => { const z = nose(s)[2]; return Math.max(footAt(z), arch(z)); };
  band(26, 4, () => 0, edge, () => foot);
  band(12, 3, lampTab, () => foot, () => low);
  const rows = along(HEIGHTS);
  b.surface(4, HEIGHTS.length - 1, (u, v) => { const y = rows(v); return nose(1 - (1 - lampEnd(y)) * u, y); }, look);
  b.surface(16, 4, (u, v) => { const s = 1 - (1 - hood) * u; return nose(s, high + (shoulder(s) - high) * v); }, look);
  b.surface(5, 2, (u, v) => nose(hood * (1 - u), high + 0.012 * v), look);
  b.surface(1, 4, (u, v) => nose(LAMP.inner - (LAMP.inner + 0.03) * u, foot - 0.03 + (high + 0.03 - foot) * v), look); // between the glass and the grille
  // What is seen of all this with the hood open: a black cover from the grille back to the radiator and over the lamps,
  // and the backs of the frame of the grille, of the lamps, and of the paint under them.
  const black = { color: 0x1a1b1c };
  const back = LAMP.deep + 0.008;
  b.surface(22, 1, (u, v) => { const s = 1 - u; return nose(s, high + 0.0115, back * v); }, black);
  const { round, wide, top } = GRILLE;
  const cover = (s: number) => nose(s, undefined, lerp(-0.01, 0.014, (s + 0.08) / 0.06));
  for (const turned of [false, true]) {
    b.surface(8, 1, (u, v) => { const [x, , z] = cover(turned ? u - 1 : -u); return [x, high - 0.002, z + (-2.43 - z) * v]; }, black);
    b.surface(14, 1, (u, v) => {
      const [x, , z] = cover(turned ? -(u ** 2) : -((1 - u) ** 2));
      const edge = top - round + Math.sqrt(Math.max(0, round ** 2 - Math.max(0, x - wide + round) ** 2)) - 0.006;
      return [x, high - 0.002 + (Math.max(edge, high) - high) * v, z];
    }, black);
  }
  b.surface(1, 1, (u, v) => [0.48 + u * 0.12, 0.6 + v * (high - 0.602), -2.434], black);
  const well = (z: number) => { const d = z - FRONT_WHEEL; return WHEEL + Math.sqrt(Math.max(0, (ARCH + 0.03) ** 2 - d * d)); };
  b.surface(22, 3, (u, v) => { const low = Math.max(0.6, well(nose(u, undefined, back)[2])); return nose(u, low + (high + 0.0115 - low) * v, back); }, black);
  b.surface(4, 1, (u, v) => { const [x, y, z] = nose(0.25 * (1 - u), high - 0.002, back); return [x, y, z + (-2.36 - z) * v]; }, black);
  b.surface(16, 5, (u, v) => {
    const s = 1 - (1 - hood) * u;
    const [x, y, z] = nose(s, shoulder(s));
    return fenderTop(z, v, x, y);
  }, look);
  // Behind the seam where the corner meets the side.
  b.surface(1, 6, (u, v) => { const y = 0.745 + v * 0.395; const z = FENDER + 0.03 - u * 0.06; return [sideAt(y, z) - 0.006, y, z]; }, look);
  // The pieces have their corners in different places. A second layer just under the seams between them lets nothing through.
  for (const [y, s] of [[foot, lampTab(foot)], [low, lampEnd(low)], [high, lampEnd(high)]]) b.surface(16, 1, (u, v) => nose(1 - (1 - s - 0.01) * u, y - 0.012 + 0.024 * v, 0.003), look);
  // A bright rim round the glass covers the edge of the paint.
  const rim: V3[] = [];
  const run = (count: number, place: (t: number) => [number, number]) => { for (let i = 0; i < count; i++) { const [s, y] = place(i / count); rim.push(nose(s, y, -0.003)); } };
  run(6, (t) => [LAMP.inner, foot + (high - foot) * t]);
  run(16, (t) => [lerp(LAMP.inner, lampEnd(high), t), high]);
  run(5, (t) => { const y = high - (high - low) * t; return [lampEnd(y), y]; });
  run(10, (t) => [lerp(lampEnd(low), lampTab(low), t), low]);
  run(2, (t) => { const y = low - (low - foot) * t; return [lampTab(y), y]; });
  run(3, (t) => [lerp(lampTab(foot), LAMP.inner, t), foot]);
  rim.push(rim[0]);
  b.pipe(rim, 0.0058, { sides: 5, color: 0xb4b7ba, gloss: 0.7 });
}

/** Height, and place round the corner, of the two amber bulbs: in the tab, and at the side. */
const AMBERS: [number, number][] = [[0.768, 0.085], [0.93, (lampAmber(0.93) + lampEnd(0.93)) / 2]];
/** The big round reflector of the headlamp. */
const BOWL = { s: find(0, 0.712), y: 0.91, wide: 0.09 };

/** The inside of the headlamp: ridged silver, a round reflector with its bulb, and an amber bulb on either side. */
function frontHousing(b: Builder) {
  const { foot, low, high, deep, inner } = LAMP;
  const silver = { color: 0xb4b7ba, gloss: 0.6 };
  const ridge = (u: number, count: number) => Math.round(u * count) % 2;
  const floor = (count: number, y0: number, y1: number, end: (y: number) => number) => b.surface(count, 4, (u, v) => {
    const y = y0 + (y1 - y0) * v;
    return nose(end(y) + (inner - end(y)) * u, y, deep - 0.005 * ridge(u, count));
  }, { ...silver, tintAt: (u, v) => 0.5 + 0.22 * ridge(u, count) + 0.1 * v });
  floor(44, low, high, lampEnd);
  floor(12, foot, low, lampTab);
  // The walls: over it, under it, at the slanted ends, and beside the grille.
  const across = (y: number, from: number, to: number, count: number, up: boolean, color: number) => b.surface(count, 1, (u, v) => nose(to + (from - to) * u, y, deep * (up ? v : 1 - v)), { ...silver, color });
  across(low, lampTab(low), lampEnd(low), 14, true, 0x8e9194);
  across(foot, inner, lampTab(foot), 4, true, 0x8e9194);
  across(high, inner, lampEnd(high), 18, false, 0x6e7174);
  const upright = (y0: number, y1: number, at: (y: number) => number, toGrille: boolean, color = 0x808386, from = 0) => b.surface(1, 4, (u, v) => {
    const y = y0 + (y1 - y0) * v;
    return nose(at(y), y, from + (deep - from) * (toGrille ? 1 - u : u));
  }, { ...silver, color });
  upright(low, high, lampEnd, false);
  upright(foot, low, lampTab, false);
  upright(foot, high, () => inner, true);
  // Between the clear and the amber part.
  for (const s of [0.004, -0.004]) upright(low, high, (y) => lampAmber(y) + s, s > 0, 0xb9bcbf, 0.006);
  b.surface(1, 4, (u, v) => { const y = low + (high - low) * v; return nose(lampAmber(y) + 0.004 - 0.008 * u, y, 0.006); }, { ...silver, color: 0xd0d3d5 });
  b.surface(6, 1, (u, v) => nose(lerp(lampTab(low), inner, u), low - 0.003 + 0.006 * v), { ...silver, color: 0xd0d3d5 });
  for (const up of [true, false]) across(low + (up ? 0.003 : -0.003), inner, lampTab(low), 6, up, 0x9a9da0);
  // The reflector is a round dish of many flat pieces, with a bulb behind a small cap.
  const dish = new Builder(onSheet(PLAIN));
  const { wide } = BOWL;
  dish.surface(24, 4, (u, v) => {
    const [a, r] = [u * Math.PI * 2, 0.012 + (wide - 0.012) * (1 - v)];
    return [Math.cos(a) * r, -Math.sin(a) * r, 0.034 - 0.05 * (r / wide) ** 2];
  }, { color: 0xd3d6d8, gloss: 0.75, tintAt: (u, v) => 0.62 + 0.3 * ((Math.round(u * 24) + Math.round(v * 4)) % 2) + 0.08 * v });
  dish.surface(18, 2, (u, v) => { // its back, seen from the side
    const [a, r] = [-u * Math.PI * 2, 0.03 + (wide - 0.03) * (1 - v)];
    return [Math.cos(a) * r, -Math.sin(a) * r, 0.043 - 0.05 * (r / wide) ** 2];
  }, { color: 0x8e9194, gloss: 0.4 });
  dish.add(new TorusGeometry(wide, 0.0045, 5, 26), { at: [0, 0, -0.016], color: 0xd8dbdd, gloss: 0.8 });
  dish.ball(0.017, [0, 0, 0.012], { sides: 12, color: 0xf2f4f2, gloss: 0.7 }).ball(0.0135, [0, 0, -0.004], { sides: 10, scale: [1, 1, 0.7], color: 0x777b7e, gloss: 0.8 });
  b.join(dish, nose(BOWL.s, BOWL.y, 0.034), [0, facing(BOWL.s), 0]);
  for (const [y, s] of AMBERS) b.ball(0.017, nose(s, y, 0.04), { sides: 10, color: 0xe8a860, gloss: 0.6 }).ball(0.011, nose(s, y, 0.058), { sides: 8, color: 0x5c5f62, gloss: 0.5 });
}

/** A piece of the glass of the headlamp, a little proud of the paint and rounded over toward the rim. */
function lampGlass(b: Builder, part: 'clear' | 'side' | 'tab', look: { color: number; tintAt?: (y: number, s: number) => number }, out = 0.006) {
  const heights = part === 'tab' ? [LAMP.foot, LAMP.foot + 0.006, 0.768, LAMP.low] : HEIGHTS;
  const rows = along(heights);
  const [from, to] = { clear: [() => LAMP.inner, lampAmber], side: [lampAmber, lampEnd], tab: [() => LAMP.inner, lampTab] }[part];
  const cols = along(part === 'clear' ? [0, 0.02, ...steps(0.02, 1, 10), 1] : [0, 0.15, 0.4, 0.65, 0.88, 1]);
  const place = (u: number, v: number): [number, number] => { const y = rows(v); return [y, to(y) + (from(y) - to(y)) * cols(u)]; };
  b.surface(part === 'clear' ? 12 : 5, heights.length - 1, (u, v) => {
    const [y, s] = place(u, v);
    const end = part === 'tab' ? lampTab(y) : lampEnd(y);
    const top = part === 'tab' ? 1 : (LAMP.high - y) / 0.007;
    const bottom = part === 'tab' ? (y - LAMP.foot) / 0.006 : s < lampTab(LAMP.low) ? 1 : (y - LAMP.low) / 0.007;
    return nose(s, y, -out * Math.min(1, Math.max(0, Math.min(top, bottom, (s - LAMP.inner) / 0.012, (end - s) / 0.02))));
  }, { color: look.color, tintAt: look.tintAt && ((u, v) => look.tintAt!(...place(u, v))) });
}

function frontCover(b: Builder) {
  // Clear glass takes a little of the light, except where the sky shines in it.
  lampGlass(b, 'clear', { color: 0xf3f7f9, tintAt: (y, s) => 0.84 + 0.16 * Math.exp(-(((s + (y - 0.9) * 0.9 - 0.42) / 0.05) ** 2)) });
  lampGlass(b, 'side', { color: 0xff9a34 });
  lampGlass(b, 'tab', { color: 0xff9a34 });
}

/** A strip along the front, from `from` to `to` on the curve: `shape` gives how far out it is, and how high, from its lower edge up. */
function strip(b: Builder, [from, to, across]: [number, number, number], up: number, shape: (v: number, s: number) => [number, number], look: { color: number; gloss?: number }) {
  b.surface(across, up, (u, v) => {
    const s = to + (from - to) * u;
    const [out, y] = shape(v, s);
    const [x, , z] = nose(s, undefined, -out);
    return [x, y, z];
  }, look);
}

/** The grille: a thick bright frame, three bars with a plain badge between two uprights, and black mesh. */
function front(b: Builder) {
  const at = (x: number, y: number, out: number): V3 => { const [px, , pz] = nose(x / FACE - 1, undefined, -out); return [px, y, pz]; };
  const chrome = { color: 0xb2b5b8, gloss: 0.92 };
  const { low, top: high, wide, round } = GRILLE;
  // The paint under it, and the dark behind it.
  b.surface(10, 3, (u, v) => nose(-u, 0.62 + v * (low + 0.02 - 0.62)), { color: PAINT, gloss: GLOSS });
  b.surface(8, 1, (u, v) => at(0.56 * (1 - u), low + 0.01 + v * 0.3, -0.055), { color: 0x0b0c0d });
  // The frame, drawn once round its right-hand half from the middle of the bottom to the middle of the top.
  const ring: [number, number, number, number][] = []; // the middle of the bend, and which way is out
  const [cx, bottom, top] = [wide - round, low + round, high - round];
  for (let i = 0; i <= 7; i++) ring.push([(cx * i) / 7, bottom, 0, -1]);
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); ring.push([cx, bottom, Math.sin(a), -Math.cos(a)]); }
  for (let i = 1; i <= 3; i++) ring.push([cx, bottom + ((top - bottom) * i) / 3, 1, 0]);
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); ring.push([cx, top, Math.cos(a), Math.sin(a)]); }
  for (let i = 1; i <= 7; i++) ring.push([cx * (1 - i / 7), top, 0, 1]);
  const way = [0, 1, 2, 3].map((k) => along(ring.map((r) => r[k])));
  b.surface(ring.length - 1, 10, (u, v) => {
    const [mx, my, dx, dy] = way.map((f) => f(u));
    const broad = 0.05 + (dy > 0 ? 0.015 : 0.014) * dy;
    const r = round - broad * (1 - v);
    const bulge = Math.sin(v * Math.PI) ** 0.5;
    // Its outer edge goes into the paint, but stays in front of the hood, which has to pass.
    const edge = v < 0.5 ? -0.056 : lerp(-0.014, 0.012, (dy - 0.3) / 0.6);
    return at(Math.max(0, mx + dx * r), my + dy * r, edge * (1 - bulge) + bulge * (0.05 + 0.012 * v * Math.max(0, dy)));
  }, chrome);
  const bar = (y: number, tall: number, out: number) => b.surface(7, 6, (u, v) => {
    const a = (v - 0.5) * Math.PI;
    return at(0.408 * (1 - u), y + (Math.sin(a) * tall) / 2, -0.03 + out * Math.cos(a) ** 0.6);
  }, chrome);
  for (const y of [0.795, 0.888, 0.98]) bar(y, 0.05, 0.058);
  b.surface(6, 4, (u, v) => { const a = (u - 0.5) * Math.PI; return at(0.42 - Math.sin(a) * 0.019, 0.726 + v * 0.284, -0.04 + 0.078 * Math.cos(a) ** 0.6); }, chrome);
  b.box([0.036, 0.003, 0.07], at(0.42, 1.0095, -0.002), { ...chrome, turn: [0, facing(-0.3), 0] }); // closes its upper end
  // Black mesh beside the uprights, and ribs behind the bars.
  for (let i = 0; i < 10; i++) b.box([0.115, 0.006, 0.012], at(0.493, 0.752 + i * 0.027, -0.02), { color: 0x26282a, gloss: 0.2, turn: [0, facing(-0.18), 0] });
  for (let i = 0; i < 4; i++) b.box([0.006, 0.26, 0.012], at(0.454 + i * 0.026, 0.875, -0.022), { color: 0x222426, gloss: 0.2, turn: [0, facing(-0.18), 0] });
  for (const x of [0.07, 0.17, 0.27, 0.36]) b.box([0.008, 0.26, 0.02], at(x, 0.875, -0.032), { color: 0x1d1f21 });
  for (const y of [0.748, 0.842, 0.934, 1.003]) b.surface(6, 1, (u, v) => at(0.42 * (1 - u), y - 0.004 + v * 0.008, -0.03), { color: 0x2a2c2e });
  // Half of the badge; the other half is its mirror image.
  const oval = (size: number, out: number, thick: number, color: number, gloss: number) => b.surface(14, 4, (u, v) => {
    const [a, r] = [-Math.PI / 2 + u * Math.PI, Math.cos((v * Math.PI) / 2) ** 0.35];
    return [Math.cos(a) * 0.125 * size * r, 0.888 - Math.sin(a) * 0.058 * size * r, noseAt(0) - out - thick * Math.sin((v * Math.PI) / 2)];
  }, { color, gloss });
  oval(1, 0.024, 0.026, 0xb9bcbf, 0.85);
  oval(0.84, 0.044, 0.01, 0x223049, 0.55);
}

/** Bumper with pads and fog lamps, and the black parts under it. */
function bumper(b: Builder) {
  const end = find(2, -2.29);
  const pads = 0.585 / FACE - 1;
  const chrome = { color: 0x94979a, gloss: 0.93 };
  const [middle, tall] = [0.53, 0.105];
  // Its section: flat in front, and rounded over into the body above and below. Thinner toward the wheel.
  const section = (a: number, s: number): [number, number] => {
    const out = 0.108 * Math.cos(a) ** 0.4 * (1 - 0.3 * ease(0.62, end, s));
    return [-0.034 + out, middle + tall * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.62];
  };
  strip(b, [pads, end, 22], 14, (v, s) => section((v - 0.5) * Math.PI, s), chrome);
  // Closed at both ends, so that nobody looks into it.
  for (const [s, outward] of [[end, true], [pads, false]] as const) b.surface(1, 10, (u, v) => {
    const [out, y] = section((v - 0.5) * Math.PI, s);
    const [x, , z] = nose(s, undefined, -(-0.05 + (out + 0.05) * (outward ? u : 1 - u)));
    return [x, y, z];
  }, { color: 0x5c5f62, gloss: 0.5 });
  // Between the lamps only its upper edge is bright.
  const lip = 0.52;
  strip(b, [-1, pads, 8], 8, (v, s) => (v < 0.12 ? [-0.03 + (section(lip, s)[0] + 0.03) * (v / 0.12), section(lip, s)[1]] : section(lip + (Math.PI / 2 - lip) * ((v - 0.12) / 0.88), s)), chrome);
  strip(b, [pads - 0.03, pads + 0.03, 2], 8, (v, s) => { const [out, y] = section(lip + (Math.PI / 2 - lip) * v, s); return [out - 0.003, y]; }, chrome); // under the seam
  // Dark behind the opening, with three slats, and a pad on either side of it.
  strip(b, [-1, end, 20], 1, (v) => [-0.03, 0.29 + v * 0.34], { color: 0x0a0b0c });
  strip(b, [end, -1, 20], 1, (v) => [-0.045, 0.29 + v * 0.42], { color: 0x0a0b0c }); // and from behind, past the wheel
  for (const y of [0.475, 0.51, 0.545]) strip(b, [-1, -0.56, 4], 4, (v) => { const a = (v - 0.5) * Math.PI; return [-0.03 + 0.05 * Math.cos(a) ** 0.5, y + 0.008 * Math.sin(a)]; }, { color: 0x1e2022, gloss: 0.15 });
  b.surface(10, 8, (u, v) => {
    const soft = (t: number) => Math.max(0, 1 - Math.abs(2 * t - 1) ** 8) ** 0.4;
    const [x, , z] = nose(-0.59 + (pads - 0.005 + 0.59) * (1 - u), undefined, 0.03 - 0.122 * soft(u) * soft(v));
    return [x, 0.438 + v * 0.155, z];
  }, { color: 0x232527, gloss: 0.22 });
  // The black part under it: a rolled upper edge, leaning back to the bottom, closed at the end.
  const under = (v: number, s: number): [number, number] => {
    const [t, thin] = [v / 0.85, 1 - 0.3 * ease(0.62, end, s)];
    if (v > 0.85) return [0.062 * thin - 0.09 * ((v - 0.85) / 0.15), 0.448];
    return [(0.062 - 0.05 * (1 - t) ** 1.5) * thin, 0.315 + 0.133 * t];
  };
  strip(b, [-1, end, 26], 8, under, { color: 0x1b1c1e, gloss: 0.12 });
  strip(b, [-1, end, 26], 1, (v) => [-0.08 + v * 0.092, 0.315], { color: 0x101112 });
  b.surface(1, 6, (u, v) => { const [out, y] = under(v * 0.85, end); const [x, , z] = nose(end, undefined, 0.05 - (out + 0.05) * u); return [x, y, z]; }, { color: 0x151617 });
  // The air dam, seen from both sides.
  for (const back of [false, true]) strip(b, back ? [-0.02, -1, 8] : [-1, -0.02, 8], 2, (v) => [-0.07 - 0.02 * (1 - v) - (back ? 0.012 : 0), 0.225 + v * 0.1], { color: 0x161718 });
  // A tow hook in a dark hollow.
  const hook = -0.27;
  const [hx, , hz] = nose(hook, undefined, -0.047);
  const tow = new Builder(onSheet(PLAIN));
  tow.surface(18, 2, (u, v) => { const a = u * Math.PI * 2; const r = 1 - v; return [Math.cos(a) * 0.07 * r, -Math.sin(a) * 0.027 * r, -0.004 - 0.004 * (1 - Math.abs(2 * v - 1))]; }, { color: 0x060607 });
  tow.pipe([[0.034, -0.004, 0.02], [0.034, -0.006, -0.02], [0.022, -0.007, -0.038], [-0.022, -0.007, -0.038], [-0.034, -0.006, -0.02], [-0.034, -0.004, 0.02]], 0.0085, { sides: 7, color: 0x8d9093, gloss: 0.55 });
  b.join(tow, [hx, 0.392, hz], [-14, facing(hook), 0]);
  // A fog lamp: a black cup on the bumper with a silver dish, a bulb and a clear glass.
  const fog = new Builder(onSheet(PLAIN));
  const spot = find(0, 0.7);
  fog.lathe([[0.071, -0.02], [0.071, 0.004], [0.067, 0.011], [0.061, 0.012], [0.056, 0.006], [0.053, -0.006], [0.052, -0.014]], [0, 0, 0], { sides: 26, turn: [-90, 0, 0], color: 0x1c1d1f, gloss: 0.35 });
  fog.surface(18, 3, (u, v) => {
    const [a, r] = [u * Math.PI * 2, 0.053 * (1 - v)];
    return [Math.cos(a) * r, -Math.sin(a) * r, -0.0015 - 0.006 * (r / 0.053) ** 2];
  }, { color: 0xc9ccce, gloss: 0.7, tintAt: (u, v) => 0.55 + 0.35 * ((Math.round(u * 18) + Math.round(v * 3)) % 2) });
  fog.ball(0.013, [0, 0, -0.005], { sides: 10, color: 0xeef1ef, gloss: 0.7 });
  const [fx, , fz] = nose(spot, undefined, -0.0745);
  b.join(fog, [fx, middle, fz], [0, facing(spot), 0]);
}

/** A place on the hood, from its left side to its right (0 to 1) and from its front edge to its hinge line. Measured from that line. */
function hoodPoint(u: number, v: number, lower = 0): V3 {
  const x = (u - 0.5) * 1.46;
  const front = hoodFront(x);
  const z = front + (HOOD[2] + 0.03 * (1 - (x / 0.73) ** 2) * -1 - front) * v;
  const middle = 0.022 * (1 - ease(0.36, 0.45, Math.abs(x) + (1 - v) * 0.02)) * ease(0, 0.12, v);
  const y = hoodLine(z, v) + 0.05 - 0.028 * (x / 0.73) ** 2 + middle;
  return [x, y - lower - HOOD[1], z - HOOD[2]];
}

/** The logo of the show on the paint, a hair in front of it: on both front doors, the hood and the tailgate. The hood is measured from its hinge line. */
export function drawLogos(): Record<'front_left' | 'front_right' | 'hood' | 'tailgate', Builder> {
  const [across, FAR] = [0.45, 0.003];
  const onDoor = (side: 1 | -1) => new Builder().surface(8, 10, (u, v) => {
    const [y, z] = [0.845 + (v - 0.5) * across, -0.66 - side * (u - 0.5) * across];
    return [side * (sideAt(y, z) + FAR), y, z];
  }, { uvAt: onLogo('emblem'), gloss: 0.25 });
  // Whoever stands before the truck reads the one on the hood.
  const long = 0.66;
  const deep = HOOD[2] - hoodFront(0);
  const onHood = new Builder().surface(12, 10, (u, v) => { const [x, y, z] = hoodPoint(0.5 - ((u - 0.5) * long) / 1.46, 0.5 + ((v - 0.5) * long) / deep); return [x, y + FAR, z]; }, { uvAt: onLogo('emblem'), gloss: 0.25 });
  const wide = 1.06;
  const high = wide * WORDS;
  const onGate = new Builder().surface(2, 2, (u, v) => [(u - 0.5) * wide, 0.93 + (v - 0.5) * high, 2.595 + FAR], { uvAt: onLogo('words'), gloss: 0.25 });
  return { front_left: onDoor(-1), front_right: onDoor(1), hood: onHood, tailgate: onGate };
}

/** The hood with its raised middle, its front edge, and a dark underside with ribs. Measured from the hinge line. */
function hood() {
  const b = new Builder(onSheet(PLAIN));
  const point = hoodPoint;
  const rows = along([0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1]);
  const cols = along([0, 0.1, 0.18, 0.2, 0.22, 0.25, 0.4, 0.5, 0.6, 0.75, 0.78, 0.8, 0.82, 0.9, 1]);
  b.surface(14, 10, (u, v) => point(1 - cols(u), rows(v)), { color: PAINT, gloss: GLOSS });
  b.surface(8, 6, (u, v) => point(u, v, 0.03), { color: 0x5c1a1d });
  b.surface(14, 1, (u, v) => point(1 - cols(u), 0, 0.03 * (1 - v)), { color: PAINT, gloss: GLOSS });
  for (const s of [0, 1]) b.surface(10, 1, (u, v) => point(s, rows(s ? 1 - u : u), 0.03 * (1 - v)), { color: 0x6d1014 });
  // Stiffening ribs, seen when it is open.
  for (const [u0, v0, u1, v1] of [[0.08, 0.14, 0.92, 0.14], [0.08, 0.9, 0.92, 0.9], [0.1, 0.14, 0.1, 0.9], [0.9, 0.14, 0.9, 0.9], [0.2, 0.18, 0.46, 0.88], [0.8, 0.18, 0.54, 0.88]]) {
    const [du, dv] = [(v1 - v0) * 0.035, (u1 - u0) * 0.04];
    for (const s of [-1, 1]) b.surface(10, 1, (u, v) => point(u0 + (u1 - u0) * u + s * du * (v - 0.5) * 2, v0 + (v1 - v0) * u - s * dv * (v - 0.5) * 2, 0.05), { color: 0x7a2a2c });
  }
  // A steel grip just behind the front edge, to pull it shut with.
  const grip = HOOD_GRIP;
  for (const s of [-1, 1]) b.box([0.034, 0.006, 0.05], [grip[0] + s * 0.075, grip[1] + 0.022, grip[2]], { color: CHROME, gloss: 0.6 });
  b.pipe([[-0.075, 0.026, 0], [-0.075, 0.016, 0], [-0.06, 0, 0], [0.06, 0, 0], [0.075, 0.016, 0], [0.075, 0.026, 0]].map(([x, y, z]): V3 => [grip[0] + x, grip[1] + y, grip[2] + z]), 0.0085, { sides: 8, color: 0xb9bcbf, gloss: 0.65 });
  return b;
}
/** The grip under the front edge of the hood, from its hinge line. */
export const HOOD_GRIP: V3 = [0, -0.173, -1.135];

/** Where the slanted side of the cab is, on the right. */
const cabX = (y: number) => 0.868 - 0.185 * Math.max(0, (y - BELT) / (ROOF - BELT)) ** 1.15;

/** A flat piece in the slanted side of the cab, given as places [z, y]: rear low, front low, front high, rear high. */
const cabPane = (b: Builder) => ([a, c, d, e]: [number, number][], color: number, gloss = 0, out = 0) => {
  b.surface(3, 4, (u, v) => {
    const z = (a[0] + (c[0] - a[0]) * u) * (1 - v) + (e[0] + (d[0] - e[0]) * u) * v;
    const y = (a[1] + (c[1] - a[1]) * u) * (1 - v) + (e[1] + (d[1] - e[1]) * u) * v;
    return [cabX(y) + out, y, z];
  }, { color, gloss });
};
/** The lower edge of the side windows. */
const LOW = BELT + 0.035;

function cabSide(b: Builder) {
  const pane = cabPane(b);
  const low = LOW;
  pane([[-1.1, BELT], [-1.29, BELT], [-0.69, 1.695], [-0.58, 1.63]], PAINT, GLOSS); // front pillar
  pane([[DOORS[0], BELT], [-1.3, BELT], [-1.26, low], [DOORS[0], low]], TRIM); // in front of the window
  pane([[0.7, 1.63], [-0.64, 1.63], [-0.72, 1.695], [0.76, 1.695]], PAINT, GLOSS); // over them
  pane([[0.02, low], [-0.1, low], [-0.1, 1.64], [0.02, 1.64]], 0x111213, 0.2, 0.002); // between the doors
  pane([[0.925, low], [0.66, low], [0.62, 1.63], [0.785, 1.695]], PAINT, GLOSS); // rear pillar
  // Body-side jambs sit inboard of the moving frames. Bevel the visible face into the rubber lips.
  const jamb = (edges: (v: number) => [number, number]) => {
    const profile = along([0, 0.12, 0.22, 0.78, 0.88, 1]);
    const depth = along([0.022, 0.029, 0.038, 0.038, 0.029, 0.022]);
    b.surface(5, 6, (u, v) => {
      const y = BELT + 0.465 * v;
      const [rear, front] = edges(v);
      return [cabX(y) - depth(u), y, front + (rear - front) * profile(u)];
    }, { color: 0x3c3b39, tintAt: (u) => u <= 0.2 || u >= 0.8 ? 0.45 : 1 });
    b.surface(1, 6, (u, v) => {
      const y = BELT + 0.465 * v;
      const [rear, front] = edges(v);
      return [cabX(y) - 0.022, y, rear + (front - rear) * u];
    }, { color: BLACK });
  };
  jamb((v) => [-1.192 + 0.602 * v, -1.35 + 0.627 * v]);
  jamb(() => [0.052, -0.142]);
  jamb((v) => [0.925 - 0.14 * v, 0.629 - 0.054 * v]);
  // Continue the rear jamb behind the shut line where the back wall meets the belt.
  b.box([0.12, 0.19, 0.055], [0.735, 1.11, 0.914], { color: BLACK });
}

export type DoorName = 'front_left' | 'front_right' | 'rear_left' | 'rear_right';
/** The upright line that a door turns about, and where its handle is, measured from there. */
export function doorPlace(name: DoorName): { hinge: V3; handle: V3; long: number; side: 1 | -1 } {
  const i = name.startsWith('front') ? 0 : 1;
  const side = name.endsWith('right') ? 1 : -1;
  const at = [-0.27, 0.7][i];
  return { hinge: [side * 0.915, 0, DOORS[i]], handle: [side * (sideAt(1.045, at) + 0.022 - 0.915), 1.045, at - DOORS[i]], long: DOORS[i + 1] - DOORS[i], side };
}

/** Where the panel of a front door begins, behind the end of the dashboard. */
const PANEL_FROM = -0.86;
/** The space for the panel on the inside of a door. */
export const panelSize = (name: DoorName): DoorSize => {
  const front = name.startsWith('front');
  return { front: front ? PANEL_FROM : DOORS[1] + GAP, rear: DOORS[front ? 1 : 2] - GAP, inner: DOOR_INNER, bottom: SILL + GAP, top: BELT };
};
const DOOR_INNER = 0.8;

/** A door on the right-hand side, where it is when it is shut. The front window is rolled down; the rear one is dark. */
function door(b: Builder, front: boolean) {
  const [z0, z1] = front ? [DOORS[0] + GAP, DOORS[1] - GAP] : [DOORS[1] + GAP, DOORS[2] - GAP];
  const [bottom, inner, middle] = [SILL + GAP, DOOR_INNER, (z0 + z1) / 2];
  const outer = (y: number, z: number): V3 => [sideAt(y, z), y, z];
  b.surface(8, 14, (u, v) => outer(bottom + (BELT - bottom) * v, z1 + (z0 - z1) * u), { color: PAINT, gloss: GLOSS });
  // Its edges, the inner panel with an armrest and a pocket, and the rail under the window.
  const edge = (z: number, way: number) => b.surface(1, 8, (u, v) => {
    const y = bottom + (BELT - bottom) * v;
    const t = way < 0 ? 1 - u : u;
    return [inner + (sideAt(y, z) - inner) * t, y, z];
  }, { color: 0x5a0b11 });
  edge(z0, -1);
  edge(z1, 1);
  b.box([0.1, 0.012, z1 - z0], [0.845, bottom + 0.004, middle], { color: 0x3a080c });
  // In front of the panel, behind the end of the dashboard.
  if (front) b.surface(1, 1, (u, v) => [inner, bottom + (BELT - bottom) * v, z0 + (PANEL_FROM - z0) * u], { color: 0x2b2c2f });
  b.box([0.104, 0.024, z1 - z0], [0.84, BELT + 0.002, middle], { color: TRIM });
  const pane = cabPane(b);
  pane([[z1, BELT], [z0, BELT], [z0 - (front ? 0.02 : 0), LOW], [z1, LOW]], TRIM);
  // The frame of the window.
  const [low, high] = front ? [[-1.22, -0.12], [-0.67, -0.12]] : [[0.03, 0.65], [0.03, 0.61]];
  const post = (y: number, z: number): V3 => [cabX(y) - 0.004, y, z];
  b.pipe([post(LOW - 0.02, low[0]), post(1.42, (low[0] + high[0]) / 2), post(1.625, high[0]), post(1.632, high[0] + 0.03), post(1.632, high[1] - 0.03), post(1.625, high[1]), post(1.42, (low[1] + high[1]) / 2), post(LOW - 0.02, low[1])], 0.013, { sides: 6, color: 0x101112, gloss: 0.15 });
  if (!front) for (const way of [1, -1]) {
    b.surface(1, 3, (u, v) => { const y = LOW - 0.005 + v * (1.632 - LOW); const t = way > 0 ? 1 - u : u; return [cabX(y) - 0.01 - (way < 0 ? 0.004 : 0), y, low[0] + (low[1] + (high[1] - low[1]) * v - low[0]) * t]; }, { color: 0x0b0f12, gloss: 0.4 });
  }
  const at = front ? -0.27 : 0.7;
  const x = sideAt(1.04, at);
  b.box([0.012, 0.075, 0.19], [x + 0.002, 1.04, at], { color: 0x1b1b1c }).box([0.028, 0.03, 0.17], [x + 0.022, 1.045, at], { color: 0x2c2d2f, gloss: 0.25 });
  if (!front) return;
  // The housing of the mirror: a foot on the door, a short arm, and a rounded shell that is open toward the driver.
  b.pipe([[0.845, 1.262, -1.075], [0.9, 1.268, -1.07], [0.965, 1.285, -1.075]], 0.021, { sides: 8, color: BLACK, gloss: 0.15 });
  b.ball(0.034, [0.858, 1.258, -1.075], { sides: 10, scale: [0.7, 0.75, 1.5], color: BLACK, gloss: 0.15 });
  const shell = mirrorShell;
  const rim = MIRROR_RIM;
  b.surface(28, 7, (u, v) => mirrorSkin(u, 1 - v), { color: 0x1d1e20, gloss: 0.3 });
  b.surface(28, 1, (u, v) => shell(u, 1.09 - 0.085 * v, rim + 0.002 * v), { color: 0x101112, gloss: 0.15 });
  b.surface(28, 1, (u, v) => shell(u, 1.005, rim + 0.002 - 0.022 * v), { color: 0x08090a });
  // The lamp that blinks, along the outer front edge.
  b.surface(6, 3, (u, v) => mirrorSkin(0.13 - u * 0.24, 0.32 + v * 0.2, 0.02), { color: 0xd0701c, gloss: 0.45 });
}

/** The middle of the glass of the right-hand mirror, on the truck, and half of its width and height. */
export const MIRROR: V3 = [1.045, 1.335, -1.02];
const MIRROR_SIZE = [0.088, 0.074];
/** The outline of a mirror: `u` once round, anticlockwise from the right as seen from the driver's seat. */
function mirrorEdge(u: number, part: number): [number, number] {
  const a = u * Math.PI * 2;
  const soft = (n: number) => Math.sign(n) * Math.abs(n) ** 0.55;
  const [x, y] = [soft(Math.cos(a)), soft(Math.sin(a))];
  // Lower and narrower on the side of the door.
  return [x * MIRROR_SIZE[0] * part, y * MIRROR_SIZE[1] * part * (1 + 0.1 * x) + 0.006 * x];
}

/** The housing of the right-hand mirror. */
function mirrorShell(u: number, part: number, back: number): V3 {
  const [x, y] = mirrorEdge(u, part);
  return [MIRROR[0] + x, MIRROR[1] + y, MIRROR[2] + back];
}
const [MIRROR_RIM, MIRROR_REAR] = [0.006, -0.098];
/** Over its outside, from the rim (0) to the back (1). */
function mirrorSkin(u: number, over: number, out = 0): V3 {
  const a = (over * Math.PI) / 2;
  return mirrorShell(u, 1.09 * Math.cos(a) ** 0.42 + out, MIRROR_RIM + (MIRROR_REAR - MIRROR_RIM) * Math.sin(a));
}

/** The glass of a mirror, a little rounded, and turned toward the driver. Its middle is at 0. */
export function drawMirror(side: 1 | -1): Builder {
  const b = new Builder();
  b.surface(28, 4, (u, v) => {
    const [x, y] = mirrorEdge(side > 0 ? u : 0.5 - u, 1 - v);
    return [side * x, y, x * 0.05 - 0.006 * (1 - v) ** 2];
  });
  // Rounder for the light than it really is, so that more is seen in it.
  for (let i = 0; i < b.normals.length; i += 3) {
    const way = new Vector3(b.positions[i] * 2, b.positions[i + 1] * 2, 1).normalize();
    [b.normals[i], b.normals[i + 1], b.normals[i + 2]] = way.toArray();
  }
  return b;
}

function cab(b: Builder, glass: Builder) {
  const low = (x: number) => -1.42 + 0.13 * (x / 0.84) ** 2;
  const high = (x: number) => -0.74 + 0.05 * (x / 0.68) ** 2;
  // Windshield, with a black edge, and the back window.
  const shield = (u: number, v: number, out = 0): V3 => {
    const x = (0.5 - u) * 2 * (0.868 - 0.176 * v);
    return [x, 1.225 + v * 0.475 + out * 0.7, low(x) + (high(x) - low(x)) * v - 0.035 * Math.sin(v * Math.PI) - out * 0.7];
  };
  glass.surface(12, 6, (u, v) => shield(0.03 + u * 0.94, 0.05 + v * 0.91), { color: 0x10161a, gloss: 0.46 });
  const strip = (u0: number, v0: number, u1: number, v1: number) => {
    b.surface(12, 6, (u, v) => shield(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v, 0.001), { color: 0x121314, gloss: 0.2 });
    b.surface(12, 6, (u, v) => shield(u1 + (u0 - u1) * u, v0 + (v1 - v0) * v, -0.004), { color: 0x1a1b1c });
  };
  strip(0, 0, 1, 0.06);
  strip(0, 0.95, 1, 1);
  strip(0, 0, 0.035, 1);
  strip(0.965, 0, 1, 1);
  // Cowl and wipers.
  b.surface(12, 1, (u, v) => { const x = (0.5 - u) * 1.72; return [x, 1.2 + v * 0.02, -1.45 + v * 0.3]; }, { color: 0x131415 });
  for (const x of [-0.45, 0.25]) {
    const [p, q] = [shield(0.5 - (x + 0.28) / 1.69, 0.03, 0.02), shield(0.5 - (x - 0.28) / 1.6, 0.13, 0.02)];
    b.pipe([p, q], 0.008, { sides: 4, color: 0x0c0c0d });
  }
  // Roof with its ribs, rounded over at the edges. Its lining underneath.
  const roof = (u: number, v: number, thin = 0): V3 => {
    const x = (u - 0.5) * 2 * 0.705;
    const t = Math.abs(u - 0.5) * 2;
    const front = high(x);
    const rear = 0.785 + 0.03 * (1 - t * t);
    const z = rear + (front - rear) * v;
    const rib = Math.abs(x) < 0.5 && v > 0.1 && v < 0.82 ? -0.007 * Math.max(0, Math.cos(x * 34)) ** 6 : 0;
    // Down to the glass in front and behind.
    const end = Math.max((1 - ease(0, 0.14, v)) ** 2, (1 - ease(0, 0.14, 1 - v)) ** 2);
    const top = ROOF + 0.052 - 0.066 * t ** 3.2 + rib;
    return [x, top + (1.7 - 0.008 * t ** 3 - top) * end - thin, z];
  };
  const acrossRoof = along([0, 0.03, 0.08, 0.14, ...Array.from({ length: 23 }, (_, i) => 0.17 + (i / 22) * 0.66), 0.86, 0.92, 0.97, 1]);
  const downRoof = along([0, 0.04, 0.1, 0.105, 0.4, 0.815, 0.82, 0.92, 0.97, 1]);
  b.surface(30, 9, (u, v) => roof(acrossRoof(u), downRoof(v)), { color: PAINT, gloss: GLOSS });
  b.surface(4, 4, (u, v) => roof(1 - u, v, 0.05), { color: 0x5d5a55 });
  // Roll the headliner down behind the door frames. Turn the outer lip back up
  // behind the painted roof rail so the seal also reads from outside the cab.
  both(b, (side) => {
    const edge = along([0.785, 0.745, 0.64, 0.59, 0.05, -0.14, -0.64, -0.69, high(0.705)]);
    const yAt = along([1.665, 1.652, 1.621, 1.608, 1.608, 1.608, 1.612, 1.632, 1.667]);
    side.surface(8, 5, (u, v) => {
      const z = edge(u);
      const y = yAt(u);
      const x = cabX(y) - 0.024;
      const xs = along([0.635, 0.665, x - 0.009, x, x + 0.003, 0.686]);
      const ys = along([1.667, 1.655, y + 0.007, y, y + 0.006, 1.695]);
      return [xs(v), ys(v), z];
    }, { color: 0x5d5a55, tintAt: (_u, v) => v < 0.4 ? 1 : 0.3 });
  });
  // Back wall: window with a frame, the third brake lamp, and the wall behind the bed.
  const wall = (u: number, v: number, out = 0): V3 => [(u - 0.5) * 2 * (cabX(BELT + v * 0.5) + 0.002), BELT + v * 0.5, 0.92 - 0.14 * v + out + 0.03 * (1 - (2 * u - 1) ** 2)];
  // Fold the painted corner into the glazing surround at each end of the cab.
  both(b, (side) => {
    for (const rear of [false, true]) {
      const corner = (u: number, v: number): V3 => {
        const [x, y, z] = rear ? wall(1, v) : shield(0, v);
        const height = BELT + 0.495 * v;
        const end = rear ? 0.921 - 0.14 * v : -1.285 + 0.6 * v;
        return [x - 0.007 + (cabX(height) - 0.004 - (x - 0.007)) * u,
          y + (height - y) * u, z + (end - z) * u];
      };
      for (const reverse of [false, true]) side.surface(1, 12, (u, v) => corner(reverse ? 1 - u : u, v), { color: BLACK });
    }
  });
  const frame = (u0: number, v0: number, u1: number, v1: number, color = PAINT) => b.surface(10, 3, (u, v) => wall(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v), { color, gloss: GLOSS });
  frame(0, 0, 0.09, 1);
  frame(0.91, 0, 1, 1);
  frame(0.09, 0, 0.91, 0.14);
  frame(0.09, 0.86, 0.91, 1);
  glass.surface(10, 3, (u, v) => wall(0.09 + u * 0.82, 0.14 + v * 0.72, -0.008), { color: 0x0b0f12, gloss: 0.36 });
  b.box([0.24, 0.02, 0.02], [0, 1.678, 0.818], { color: 0x6a1216 });
  b.surface(8, 2, (u, v) => [(u - 0.5) * 1.74, 0.75 + v * (BELT - 0.75), 0.92], { color: PAINT, gloss: 0.2 });
}

/** Full extents of the molded wheel housings, also used for the cargo collision blocks. */
export const BED_WELL = { inner: 0.46, outer: 0.86, height: 0.165, length: 0.76 };

function bed(b: Builder) {
  const [, floor] = BED;
  const [north, south, wide] = [0.955, 2.53, 0.775];
  const foot = 0.035;
  const liner = { color: 0x45484c, gloss: 0.2 };
  const rib = (u: number, count: number) => (0.5 - 0.5 * Math.cos(u * count * 2 * Math.PI)) ** 2;
  const floorX = along([-wide, ...Array.from({ length: 97 }, (_, i) => (i / 96 - 0.5) * 1.38), wide]);
  const floorZ = along([south + 0.02, south - 0.03, south - 0.10, 1.85, 1.35, north + 0.12, north + 0.05, north - 0.015]);
  const floorRib = (x: number, z: number) =>
    rib((x + 0.69) / 1.38, 16) * ease(north + 0.04, north + 0.12, z)
    * ease(south - 0.03, south - 0.10, z) * Number(Math.abs(x) < 0.69);
  const scuff = (x: number, z: number) => Math.max(
    0.23 * ease(0.055, 0, Math.abs(x + 0.26)) * ease(0.36, 0, Math.abs(z - 1.89)),
    0.18 * ease(0.048, 0, Math.abs(x - 0.10)) * ease(0.55, 0, Math.abs(z - 1.36)),
    0.16 * ease(0.032, 0, Math.abs(x + 0.10)) * ease(0.49, 0, Math.abs(z - 2.24)),
  );
  b.surface(98, 7, (u, v) => {
    const [x, z] = [floorX(u), floorZ(v)];
    return [x, floor - 0.011 + 0.011 * floorRib(x, z), z];
  }, { ...liner, tintAt: (u, v) => 0.62 + 0.38 * floorRib(floorX(u), floorZ(v)) + scuff(floorX(u), floorZ(v)) });
  b.box([1.55, 0.043, 0.02], [0, floor - 0.0325, south + 0.01], liner);

  // The same molded section turns up three sides. Its foot overlaps the floor,
  // and its upper flange slips underneath the existing rail caps.
  const profile = along([0, 0.03, 0.08, 0.12, 0.35, 0.72, 0.92, 1]);
  const section = (v: number, raised: number): [number, number] => {
    if (v < 0.12) {
      const a = v / 0.12 * Math.PI / 2;
      return [foot * (1 - Math.sin(a)), floor - 0.014 + foot * (1 - Math.cos(a))];
    }
    const t = (v - 0.12) / 0.88;
    return [0.008 * raised * ease(0, 0.18, t) * ease(0.96, 0.79, t) - 0.038 * ease(0.90, 1, v),
      floor - 0.014 + foot + t * (1.266 - floor + 0.014 - foot)];
  };
  const wallTint = (v: number, raised: number) => 0.53 + ease(0, 0.42, v) * (0.20 + 0.22 * raised);

  for (const s of [-1, 1]) {
    b.surface(40, 7, (u, v) => {
      const z = north - 0.015 + (s > 0 ? u : 1 - u) * (south - north + 0.065);
      const [inset, y] = section(profile(v), rib(u, 8));
      const x = wide - inset;
      const outer = sideAt(1.26, Math.min(z, CORNER)) + 0.004;
      const t = (outer - x) / (outer - (wide - 0.01));
      const cap = 1.262 + 0.022 * Math.sqrt(Math.sin(Math.PI * Math.max(0, Math.min(1, t))));
      return [s * x, y + (cap + 0.001 - 1.266) * ease(0.92, 1, profile(v)), z];
    }, { ...liner, tintAt: (u, v) => wallTint(profile(v), rib(u, 8)) });
    // Rear jamb closes the end of the return beneath the wraparound rail.
    b.box([0.065, 0.526, 0.055], [s * 0.8075, 1.013, 2.545], { ...liner, color: 0x34363a });
    b.surface(6, 4, (u, v) => {
      const z = 0.945 + (s > 0 ? 1 - u : u) * (CORNER - 0.945);
      const outer = sideAt(1.26, z) + 0.004;
      const t = v;
      return [s * (outer + (wide - 0.01 - outer) * t), 1.262 + 0.022 * Math.sin(t * Math.PI) ** 0.5, z];
    }, { color: 0x1b1c1e, gloss: 0.12 });
  }
  b.surface(45, 7, (u, v) => {
    const [inset, y] = section(profile(v), rib(u, 9));
    return [(u - 0.5) * 1.63, y, north + inset];
  }, { ...liner, tintAt: (u, v) => wallTint(profile(v), rib(u, 9)) });
  b.box([1.72, 0.03, 0.05], [0, 1.262, 0.94], { color: 0x1b1c1e });

  for (const s of [-1, 1]) {
    const { inner, outer, height, length } = BED_WELL;
    const center: V3 = [s * (inner + outer) / 2, floor + (height - 0.045) / 2, REAR_WHEEL];
    const half: V3 = [(outer - inner) / 2, (height + 0.045) / 2, length / 2];
    const radius = 0.034;
    // Project six subdivided faces onto a rounded box. Faces share the same
    // edge samples, leaving flat tops and sides between the rounded edges.
    const place = (t: number, h: number) =>
      along([-h, -h + radius * 0.45, -h + radius, h - radius, h - radius * 0.45, h])(t);
    for (let axis = 0; axis < 3; axis++) {
      const right = (axis + 1) % 3;
      const up = (axis + 2) % 3;
      for (const face of [-1, 1]) b.surface(5, 5, (u, v) => {
        const p: V3 = [0, 0, 0];
        p[axis] = face * half[axis];
        p[right] = place(face > 0 ? u : 1 - u, half[right]);
        p[up] = place(v, half[up]);
        const core = p.map((x, k) => Math.max(radius - half[k], Math.min(half[k] - radius, x)));
        const offset = new Vector3(...p).sub(new Vector3(...core)).setLength(radius);
        return offset.add(new Vector3(...core)).add(new Vector3(...center)).toArray();
      }, { ...liner, tintAt: (u, v) => axis === 1 ? 0.94 : 0.72 + 0.24 * (axis === 0 ? v : u) });
    }
  }
}

/** The line that the tailgate turns about, and what its handle hangs from. */
export const GATE: V3 = [0, 0.725, 2.575];
export const GATE_HANDLE: V3 = [0, 1.158, 2.612];

/** Tailgate with a pressed panel, a black edge on top, a plain badge, and the liner of the bed on its inside. Drawn as it is when shut. */
function tailgate(b: Builder) {
  const [low, high, inner, outer, half] = [0.7, 1.26, 2.53, 2.615, 0.75];
  b.surface(18, 10, (u, v) => {
    const x = (u - 0.5) * half * 2;
    const y = low + v * (high - low);
    const pressed = ease(0.72, 0.66, Math.abs(x)) * ease(0.02, 0.1, v) * ease(0.86, 0.78, v);
    return [x, y, outer - pressed * 0.02 + 0.012 * Math.exp(-(((v - 0.9) / 0.06) ** 2))];
  }, { color: PAINT, gloss: GLOSS });
  for (const s of [-1, 1]) {
    b.surface(1, 4, (u, v) => [s * half, low + v * (high - low), s > 0 ? outer + (inner - outer) * u : inner + (outer - inner) * u], { color: 0x5c0f14 });
    b.box([0.008, 0.56, 0.004], [s * 0.745, 0.98, 2.614], { color: 0x250507 });
  }
  b.surface(1, 1, (u, v) => [(u - 0.5) * half * 2, low, inner + (outer - inner) * v], { color: 0x3d0a0e });
  // The liner: flat, with three ribs across.
  b.surface(2, 24, (u, v) => [(0.5 - u) * half * 2, low + v * (high - low), inner + (Math.sin(v * Math.PI * 7) > 0.2 ? 0.006 : 0)], { color: 0x1d1e20 });
  b.box([1.52, 0.035, 0.09], [0, 1.27, 2.575], { color: 0x1b1c1e });
  b.box([0.2, 0.085, 0.012], [0, 1.13, 2.608], { color: 0x141516 });
}
/** The flap in the middle of the tailgate that opens it. */
function tailgateHandle(b: Builder) {
  const [x, y, z] = GATE_HANDLE;
  b.box([0.155, 0.05, 0.012], [x, y - 0.025, z + 0.008], { color: 0x2a2b2d, gloss: 0.25 }).box([0.155, 0.01, 0.022], [x, y - 0.049, z + 0.006], { color: 0x3a3c3e, gloss: 0.3 });
}

function back(b: Builder) {
  // What the tailgate shuts against: the end of the floor, and the posts beside it.
  b.box([1.5, 0.1, 0.02], [0, 0.697, 2.545], { color: 0x3d0a0e });
  for (const s of [-1, 1]) b.box([0.03, 0.5, 0.012], [s * 0.764, 1.01, 2.524], { color: 0x1b1c1e });
  // Bumper with a step and the licence plate.
  b.surface(24, 7, (u, v) => {
    const x = (u - 0.5) * 1.78;
    const a = (v - 0.5) * Math.PI;
    const dip = 0.03 * ease(0.42, 0.34, Math.abs(x)) * ease(-0.2, 0.6, Math.sin(a));
    return [x, 0.56 + 0.09 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 - dip, 2.6 + 0.12 * Math.cos(a) ** 0.4 - Math.max(0, (Math.abs(x) - 0.76) / 0.13) ** 2 * 0.1];
  }, { color: 0x808386, gloss: 0.92 });
  b.box([0.9, 0.012, 0.13], [0, 0.625, 2.65], { color: 0x1d1e20 }).box([0.72, 0.13, 0.02], [0, 0.55, 2.712], { color: 0x232426 });
  b.quad([[-0.155, 0.475, 2.728], [0.155, 0.475, 2.728], [0.155, 0.625, 2.728], [-0.155, 0.625, 2.728]], { uvAt: spread(PLATE) });
  b.box([0.1, 0.07, 0.16], [0, 0.42, 2.62], { color: 0x1a1a1a });
}

/** Where the side of the bed ends and the corner with the lamp begins, how far back the corner goes, and how round it is. */
const [CORNER, REAR, ROUND] = [2.47, 2.622, 0.045];
/** The edge of the corner next to the tailgate. */
const INNER = 0.753;
/** How high the black rail of the bed begins. */
const RAIL = 1.262;
/** From where to where the lamp goes up, and how deep it is. */
const [LAMP_LOW, LAMP_HIGH, DEEP] = [0.79, 1.21, 0.05];
/** The white lamp for driving backward sits between the red ones, on the back only. */
const WHITE = { low: 0.93, high: 1.03, side: 0.64 };

/**
 * The right-hand rear corner of the truck in one curve: `t` runs from the side (0) round to the tailgate (1). Paint, glass and
 * the inside of the lamp all follow it, `inset` metres further in, so that no gap can open between them.
 */
function cornerAt(y: number, t: number, inset = 0): V3 {
  const side = sideAt(y, CORNER);
  const [x, z, r] = [side - inset, REAR - inset, ROUND - Math.min(inset, ROUND - 0.004)];
  if (t < 0.36) return [x, y, CORNER + (z - r - CORNER) * (t / 0.36)];
  if (t < 0.62) { const a = ((t - 0.36) / 0.26) * (Math.PI / 2); return [x - r + r * Math.cos(a), y, z - r + r * Math.sin(a)]; }
  return [x - r + (INNER - x + r) * ((t - 0.62) / 0.38), y, z];
}
/** Seen from behind, the right-hand corner runs from the tailgate to the side. */
const bend = along([1, 0.62, 0.57, 0.53, 0.49, 0.45, 0.41, 0.36, 0.18, 0]);
const BENDS = 9;

/** The painted part of the corner, below and above the lamp, and what closes it on top and toward the tailgate. */
function rearCorner(b: Builder) {
  const foot = footAt(CORNER);
  const band = (low: number, high: number, rows: number) => b.surface(BENDS, rows, (u, v) => cornerAt(low + (high - low) * v, bend(u)), { color: PAINT, gloss: GLOSS });
  band(foot, LAMP_LOW, 6);
  band(LAMP_HIGH, RAIL, 2);
  b.surface(1, 1, (u, v) => [INNER, foot + (topAt(CORNER) - foot) * v, 2.52 + (REAR - 2.52) * u], { color: 0x4d0c12 });
  b.box([0.02, 0.62, 0.01], [INNER - 0.001, 0.95, 2.56], { color: 0x120305 }); // it is dark in the gap beside the tailgate
  // The black rail of the bed goes on round the corner.
  b.surface(BENDS, 4, (u, v) => {
    const t = bend(u);
    const [x, , z] = cornerAt(topAt(CORNER), t);
    const outer = x + 0.004 * (1 - t);
    return [outer + (0.765 - outer) * v * (t < 1 ? 1 : 0), RAIL + 0.022 * Math.sin(v * Math.PI) ** 0.5 * Math.sqrt(1 - t ** 4), z];
  }, { color: 0x1b1c1e, gloss: 0.12 });
}

/** The inside of the lamp: a silver bowl with ridges, and four bulbs. */
function rearHousing(b: Builder) {
  const high = LAMP_HIGH - LAMP_LOW;
  const silver = { color: 0xb4b7ba, gloss: 0.62 };
  b.surface(BENDS * 4, 5, (u, v) => cornerAt(LAMP_LOW + high * v, bend(u), DEEP - 0.004 * (Math.round(u * BENDS * 4) % 2)), { ...silver, tintAt: (u, v) => 0.62 + 0.22 * (Math.round(u * BENDS * 4) % 2) + 0.08 * v });
  b.surface(BENDS, 1, (u, v) => cornerAt(LAMP_LOW, bend(u), DEEP * v), { ...silver, color: 0x8e9194 });
  b.surface(BENDS, 1, (u, v) => cornerAt(LAMP_HIGH, bend(u), DEEP * (1 - v)), { ...silver, color: 0x6e7174 });
  b.surface(1, 4, (u, v) => cornerAt(LAMP_LOW + high * v, 1, DEEP * u), { ...silver, color: 0x808386 });
  b.surface(1, 4, (u, v) => cornerAt(LAMP_LOW + high * v, 0, DEEP * (1 - u)), { ...silver, color: 0x808386 });
  // The walls between the lamps.
  for (const y of [WHITE.low, WHITE.high]) for (const way of [0, 1]) b.surface(BENDS, 1, (u, v) => cornerAt(y + (way ? 0.002 : -0.002), bend(u), DEEP * (way ? v : 1 - v)), { ...silver, color: 0x9a9da0 });
  for (const [y, t] of BULBS) {
    b.ball(0.0165, cornerAt(y, t, 0.026), { sides: 10, color: 0xdfe5e8, gloss: 0.7 });
    b.ball(0.011, cornerAt(y, t, 0.043), { sides: 8, color: 0x5c5f62, gloss: 0.5 });
  }
}
/** Height, and place round the corner. */
const BULBS: [number, number][] = [[0.86, 0.84], [0.98, 0.84], [1.12, 0.84], [1.12, 0.22]];

/** A piece of the glass over the right-hand rear lamp, a little proud of the paint and rounded over at its edge. */
const pane = (b: Builder, [low, high]: [number, number], [from, to]: [number, number], look: { color: number; gloss?: number; tintAt?: (y: number, t: number) => number }, out = 0.005) => {
  const places = [1, 0.985, 0.92, 0.8, 0.7, WHITE.side, 0.62, 0.57, 0.53, 0.49, 0.45, 0.41, 0.36, 0.2, 0.05, 0].filter((t) => t <= to + 1e-6 && t >= from - 1e-6);
  const heights = [LAMP_LOW, LAMP_LOW + 0.007, 0.86, WHITE.low, 0.98, WHITE.high, 1.075, 1.12, 1.165, LAMP_HIGH - 0.007, LAMP_HIGH].filter((y) => y <= high + 1e-6 && y >= low - 1e-6);
  const [t, y] = [along(places), along(heights)];
  const edge = (u: number, v: number) => { const [a, h] = [t(u), y(v)]; return Math.min(1, Math.min(a / 0.05, (1 - a) / 0.015, (h - LAMP_LOW) / 0.007, (LAMP_HIGH - h) / 0.007)); };
  b.surface(places.length - 1, heights.length - 1, (u, v) => cornerAt(y(v), t(u), -out * edge(u, v)), { color: look.color, gloss: look.gloss, tintAt: look.tintAt && ((u, v) => look.tintAt!(y(v), t(u))) });
};

function rearCover(b: Builder) {
  const red = { color: 0xfa4038 };
  pane(b, [LAMP_LOW, WHITE.low], [0, 1], red);
  pane(b, [WHITE.high, LAMP_HIGH], [0, 1], red);
  pane(b, [WHITE.low, WHITE.high], [0, WHITE.side], red);
  pane(b, [WHITE.low, WHITE.high], [WHITE.side, 1], { color: 0xf4f6f7 });
}

/** What shines while the truck blinks. It is laid over the lamps, and is added to what is seen there. */
function drawSignals(): Signals {
  const halo = (b: Builder, at: V3, way: 1 | -1, color: number, size = 0.24) => {
    // A soft glow in the air round the lamp, facing forward or back.
    b.surface(16, 3, (u, v) => { const a = way * u * Math.PI * 2; const r = size * (1 - v); return [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2]]; }, { color, tintAt: (_, v) => 0.3 * v * v });
  };
  const corners = new Builder(onSheet(PLAIN));
  both(corners, (b) => {
    const lit = (y: number, t: number) => 0.45 + 0.55 * Math.max(...BULBS.slice(2).map(([by, bt]) => Math.exp(-(((y - by) / 0.05) ** 2) - ((t - bt) / 0.14) ** 2)));
    pane(b, [WHITE.high, LAMP_HIGH], [0, 1], { color: 0xff3a1c, tintAt: lit }, 0.007);
    halo(b, [0.84, 1.12, REAR + 0.012], 1, 0xe01808);
    const amber = 0xff9a1c;
    const glow = (y: number, s: number) => 0.3 + 0.7 * Math.max(...AMBERS.map(([by, bs]) => Math.exp(-(((y - by) / 0.05) ** 2) - ((s - bs) / 0.09) ** 2)));
    lampGlass(b, 'side', { color: 0xd86a0c, tintAt: glow }, 0.009);
    lampGlass(b, 'tab', { color: 0xd86a0c, tintAt: glow }, 0.009);
    halo(b, [0.755, 0.885, noseAt(FACE) - 0.03], -1, amber, 0.16); // small enough that the grille and the bumper do not cut it off
  });
  const mirror = new Builder(onSheet(PLAIN));
  mirror.surface(6, 3, (u, v) => mirrorSkin(0.13 - u * 0.24, 0.32 + v * 0.2, 0.026), { color: 0xffa42a });
  return { corners, front_right: mirror, front_left: new Builder(onSheet(PLAIN)).join(mirror, undefined, undefined, true) };
}

/** Where the starter key goes in: right of the steering wheel, for whoever sits behind it. */
export const LOCK: V3 = [-0.205, 1 + DASH_UP, -0.945];
/** The button of the hazard lights, above the screen, and how far the panel leans back. */
export const HAZARD: V3 = [0.024, 1.1989 + DASH_UP, -0.9845];
export const PANEL_TILT = -14;

/** Dashboard, wheel, seats and floor. */
function inside(b: Builder) {
  b.box([1.7, 0.05, 2.3], [0, 0.62, -0.25], { color: 0x2f2d2b });
  dashboard(b, onSheet(PLAIN), LOCK, PANEL_TILT);
}

export function drawGloveDoor() {
  const uv = onSheet(PLAIN);
  const door = new Builder(uv);
  gloveDoor(door, uv, PANEL_TILT);
  return door;
}

/** Where the steering wheel turns, and how many degrees it leans back. */
export const STEERING = { at: [-0.42, 1.05 + DASH_UP, -0.78] as V3, tilt: -24 };


/** For the light: roughly where the truck keeps light away. */
export function truckBlocks(block: (size: V3, at: V3) => void) {
  block([1.46, 0.5, 0.9], [0, 0.83, -1.85]);
  // The cab: floor, sides, and the walls in front and behind. Light comes in through its windows.
  block([1.7, 0.1, 2.2], [0, 0.57, -0.2]);
  for (const s of [-1, 1]) block([0.02, 0.62, 2.1], [s * 0.86, 0.88, -0.15]);
  block([1.66, 0.52, 0.05], [0, 0.84, -1.28]);
  block([1.66, 0.6, 0.05], [0, 0.88, 0.89]);
  block([1.3, 0.04, 1.4], [0, 1.7, 0.03]);
  block([1.6, 0.3, 1.6], [0, 0.6, 1.75]);
  for (const s of [-1, 1]) block([0.08, 0.45, 1.6], [s * 0.85, 1.0, 1.75]);
  block([1.6, 0.45, 0.05], [0, 1.0, 2.57]);
}
