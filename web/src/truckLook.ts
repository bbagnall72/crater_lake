import { CylinderGeometry, TorusGeometry, Vector3 } from 'three';
import { Builder, type Uv } from './engine/build';
import type { V3 } from './engine/shapes';

/** Places on art/sheet.webp: left, top, width and height, from 0 to 1. */
type Cut = [number, number, number, number];
const cut = (x: number, y: number, w: number, h: number): Cut => [x / 1024, y / 1024, w / 1024, h / 1024];
export const HEADLAMP = cut(514, 258, 252, 252);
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
/** `housings` are the insides of the rear lamps, and `covers` the coloured glass over them. */
export interface TruckLook { body: Builder; glass: Builder; housings: Builder; covers: Builder; signals: Signals; hood: Builder; steering: Builder; doors: Record<DoorName, Builder> }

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
  const [housings, covers] = [new Builder(onSheet(PLAIN)), new Builder(onSheet(PLAIN))];
  both(housings, rearHousing);
  both(covers, rearCover);
  front(body);
  cab(body, glass);
  bed(body);
  back(body);
  inside(body);
  // Underneath: frame, axles, tank, exhaust.
  body.box([1.5, 0.22, 4.7], [0, 0.47, 0.05], { color: 0x141414 });
  for (const z of [FRONT_WHEEL, REAR_WHEEL]) body.rod(0.05, 1.5, [0, WHEEL, z], { turn: [0, 0, 90], color: 0x1c1c1c, sides: 6 });
  body.rod(0.035, 1.6, [0.5, 0.33, 1.8], { turn: [90, 0, 0], color: 0x4a4744, sides: 6 });
  const doors = {} as TruckLook['doors'];
  for (const place of ['front', 'rear'] as const) {
    const right = new Builder(onSheet(PLAIN));
    door(right, place === 'front');
    doors[`${place}_right`] = right;
    doors[`${place}_left`] = new Builder(onSheet(PLAIN)).join(right, undefined, undefined, true);
  }
  return { body, glass, housings, covers, signals: drawSignals(), hood: hood(), steering: steering(), doors };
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
  sheet([-2.443, -2.436, -2.42, -2.39, -2.345, -2.3, ...round(FRONT_WHEEL), -1.26, front], 22, topAt);
  sheet([back, 0.93, 0.965, 1.05, ...round(REAR_WHEEL), 2.14, 2.3, CORNER], 22, topAt);
  sheet([front, ...steps(front, back, 8), back], 3, () => SILL);
  // The rolled edge of the wheel arch, and the dark well behind it.
  for (const wheel of [FRONT_WHEEL, REAR_WHEEL]) {
    const start = wheel === FRONT_WHEEL ? 0.5 : 0.12; // the front end goes behind the bumper
    const rim = (u: number, out: number) => { const a = 0.12 + u * (Math.PI - start - 0.12); return [wheel + (ARCH - out) * Math.cos(a), WHEEL + (ARCH - out) * Math.sin(a)]; };
    b.surface(20, 1, (u, v) => { const [zz, y] = rim(1 - u, (1 - v) * 0.03); return [sideAt(Math.max(y, 0.44), zz) - (1 - v) * 0.03, y, zz]; }, { color: 0x6d1014 });
    b.surface(16, 1, (u, v) => { const [zz, y] = rim(u, -0.03); return [0.5 + v * 0.4, y, zz]; }, { color: 0x0c0c0c });
    b.surface(16, 1, (u, v) => { const [zz, y] = rim(1 - u, 0); return [0.56, WHEEL - 0.1 + (y - WHEEL + 0.1) * v, zz]; }, { color: 0x0a0a0a });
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
    b.box([0.085, BELT - SILL + 0.1, 0.01], [0.8625, (BELT + SILL) / 2, z - way * 0.004], { color: 0x4d0c12 });
    b.box([0.255, 0.54, 0.01], [0.6925, 0.83, z - way * 0.004], { color: 0x4d0c12 }); // lower than the dashboard
  }
  b.box([0.05, BELT - SILL, 0.09], [0.77, (BELT + SILL) / 2, DOORS[1]], { color: 0x4d0c12 });
  // A rocker strip, a side badge and the fuel lid.
  b.box([0.012, 0.028, 0.2], [sideAt(1.06, -1.5) + 0.004, 1.06, -1.5], { color: 0xc4c7c9, gloss: 0.8 });
  b.surface(24, 1, (u, v) => {
    const a = -u * Math.PI * 2;
    const [y, zz] = [1.03 + Math.sin(a) * (0.078 - v * 0.008), 1.17 + Math.cos(a) * (0.078 - v * 0.008)];
    return [sideAt(y, zz) + 0.002, y, zz];
  }, { color: 0x250507 });
  b.surface(1, 1, (u, v) => [sideAt(0.5, 0) - 0.05 * (1 - v), 0.4 + v * 0.045, 0.98 - u * 2.2], { color: 0x1a1a1a });
  // The bow over the headlamp, from the fender to the hood.
  b.surface(18, 4, (t, v) => {
    const u = 1 - (1 - t) ** 2; // closer together toward the round corner
    const front = noseAt(0.8);
    const near = -1.4 + (front + 1.4) * u;
    const outer = sideAt(topAt(near), near);
    const x = 0.735 + (outer - 0.735) * (1 - v);
    const zz = near * (1 - v) + (-1.4 + (noseAt(x) + 0.03 + 1.4) * u) * v;
    return [x, topAt(near) + 0.022 * Math.sin((v * Math.PI) / 2), zz];
  }, { color: PAINT, gloss: GLOSS });
  // The corner between the fender, the headlamp and the bumper.
  b.surface(2, 5, (u, v) => {
    const y = 0.62 + v * 0.47;
    const x = sideAt(y, -2.45);
    return [x + (0.772 - x) * u, y, -2.45 + (noseAt(0.772) + 0.012 + 0.02 * u + 2.45) * u];
  }, { color: PAINT, gloss: GLOSS });
  b.surface(5, 4, (u, v) => {
    const x = 0.785 - (0.785 - 0.728) * u;
    const top = topAt(-2.44) + 0.022 * Math.sin((u * Math.PI) / 2);
    const a = (v * Math.PI) / 2;
    return [x, 1.035 + (top - 1.035) * Math.sin(a), noseAt(x) - 0.012 + 0.05 * (1 - Math.cos(a))];
  }, { color: PAINT, gloss: GLOSS });
  for (const turned of [false, true]) {
    b.surface(8, 1, (s, v) => {
      const zz = -1.4 + (noseAt(0.8) + 1.4) * (turned ? 1 - s : s);
      return [0.735, topAt(zz) + 0.022 - (1 - v) * 0.13, zz];
    }, { color: 0x6d1014 });
  }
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

/** The glass of the right-hand headlamp: `t` from the grille to the side, `v` from the bottom up. */
function headlamp(t: number, v: number, out = 0): V3 {
  const x = 0.55 + t * 0.262;
  const wrap = Math.max(0, t - 0.8) * 0.9;
  return [x, 0.745 + v * 0.3 - (1 - v) * 0.03 * (1 - t) + 0.02 * v * (1 - t), noseAt(x) - 0.022 + wrap * 0.35 + 0.035 * v * v - out];
}

function front(b: Builder) {
  const at = (x: number, y: number, out: number): V3 => [x, y, noseAt(x) - out];
  // The face, the grille with three bars, and a plain badge.
  b.surface(20, 4, (u, v) => { const x = 0.79 - u * 1.58; return at(x, 0.62 + v * 0.47, -0.02 + 0.02 * Math.sin(v * Math.PI) - 0.03 * v ** 6); }, { color: PAINT, gloss: GLOSS });
  b.surface(12, 1, (u, v) => at(0.5 - u, 0.7 + v * 0.35, 0.006), { color: 0x151617 });
  const bar = (y: number, high: number, wide: number, out: number, deep = 0.03) => {
    b.surface(12, 4, (u, v) => {
      const a = (v - 0.5) * Math.PI;
      return at((0.5 - u) * wide, y + (Math.sin(a) * high) / 2, 0.006 + out + Math.cos(a) * deep);
    }, { color: CHROME, gloss: 0.92 });
  };
  bar(1.045, 0.06, 1.08, 0.012);
  bar(0.705, 0.05, 1.08, 0.012);
  for (const y of [0.79, 0.875, 0.96]) bar(y, 0.034, 0.98, 0, 0.026);
  for (const s of [-1, 1]) {
    b.box([0.055, 0.35, 0.05], at(s * 0.51, 0.875, 0.012), { color: CHROME, gloss: 0.9, turn: [0, -s * 9, 0] });
    b.box([0.016, 0.3, 0.02], at(s * 0.25, 0.875, 0.006), { color: 0x1d1e20 });
  }
  b.add(new CylinderGeometry(0.075, 0.075, 0.03, 24), { at: at(0, 0.875, 0.04), turn: [90, 0, 0], scale: [1.5, 1, 0.8], color: CHROME, gloss: 0.85 });
  b.add(new CylinderGeometry(0.062, 0.062, 0.034, 24), { at: at(0, 0.875, 0.041), turn: [90, 0, 0], scale: [1.5, 1, 0.76], color: 0x223049, gloss: 0.5 });
  // Bumper, wrapped round the corners, with fog lamps and the black part under it.
  b.surface(26, 8, (u, v) => {
    const x = 0.865 - u * 1.73;
    const a = (v - 0.5) * Math.PI;
    const back = Math.max(0, (Math.abs(x) - 0.74) / 0.125) ** 2.2 * 0.2;
    return [x, 0.535 + 0.105 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7, noseAt(x) - 0.03 - 0.05 * Math.cos(a) ** 0.5 + back];
  }, { color: 0x85888b, gloss: 0.93 });
  b.surface(12, 1, (u, v) => at(0.7 - u * 1.4, 0.3 + v * 0.14, -0.02 + v * 0.03), { color: BLACK });
  b.box([0.5, 0.075, 0.02], at(0, 0.53, 0.08), { color: 0x121314 });
  for (const s of [-1, 1]) {
    b.rod(0.055, 0.03, at(s * 0.56, 0.535, 0.07), { turn: [90, 0, 0], sides: 16, color: 0x1a1b1c }).rod(0.043, 0.034, at(s * 0.56, 0.535, 0.071), { turn: [90, 0, 0], sides: 16, color: 0xdfe3e4, gloss: 0.6 });
    // Headlamps wrap round the corner.
    b.surface(8, 3, (u, v) => {
      const [x, y, z] = headlamp(s > 0 ? 1 - u : u, v);
      return [s * x, y, z];
    }, { gloss: 0.3, uvAt: (u, v) => { const [x, y, w, h] = HEADLAMP; return [x + (s > 0 ? u : 1 - u) * w, y + (1 - v) * h]; } });
  }
}

/** The hood with its raised middle, its front edge, and a dark underside with ribs. Measured from the hinge line. */
function hood() {
  const b = new Builder(onSheet(PLAIN));
  const point = (u: number, v: number, lower = 0): V3 => {
    const x = (u - 0.5) * 1.46;
    const nose = noseAt(x) - 0.005;
    const z = nose + (HOOD[2] + 0.03 * (1 - (x / 0.73) ** 2) * -1 - nose) * v;
    const middle = 0.022 * (1 - ease(0.36, 0.45, Math.abs(x) + (1 - v) * 0.02)) * ease(0, 0.12, v);
    const y = topAt(Math.max(z, -2.45)) + 0.05 - 0.028 * (x / 0.73) ** 2 + middle - 0.055 * (1 - ease(0, 0.1, v)) ** 2 - (z < -2.45 ? (-2.45 - z) * 0.28 : 0);
    return [x, y - lower - HOOD[1], z - HOOD[2]];
  };
  const rows = along([0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1]);
  const cols = along([0, 0.1, 0.18, 0.2, 0.22, 0.25, 0.4, 0.5, 0.6, 0.75, 0.78, 0.8, 0.82, 0.9, 1]);
  b.surface(14, 10, (u, v) => point(1 - cols(u), rows(v)), { color: PAINT, gloss: GLOSS });
  b.surface(8, 6, (u, v) => point(u, v, 0.03), { color: 0x5c1a1d });
  b.surface(14, 1, (u, v) => point(1 - cols(u), 0, 0.03 * (1 - v)), { color: 0x6d1014 });
  for (const s of [0, 1]) b.surface(10, 1, (u, v) => point(s, rows(s ? 1 - u : u), 0.03 * (1 - v)), { color: 0x6d1014 });
  // Stiffening ribs, seen when it is open.
  for (const [u0, v0, u1, v1] of [[0.08, 0.14, 0.92, 0.14], [0.08, 0.9, 0.92, 0.9], [0.1, 0.14, 0.1, 0.9], [0.9, 0.14, 0.9, 0.9], [0.2, 0.18, 0.46, 0.88], [0.8, 0.18, 0.54, 0.88]]) {
    const [du, dv] = [(v1 - v0) * 0.035, (u1 - u0) * 0.04];
    for (const s of [-1, 1]) b.surface(10, 1, (u, v) => point(u0 + (u1 - u0) * u + s * du * (v - 0.5) * 2, v0 + (v1 - v0) * u - s * dv * (v - 0.5) * 2, 0.05), { color: 0x7a2a2c });
  }
  // A steel grip just behind the front edge, to pull it shut with.
  const grip = HOOD_GRIP;
  for (const s of [-1, 1]) b.box([0.034, 0.006, 0.05], [grip[0] + s * 0.075, grip[1] + 0.052, grip[2]], { color: CHROME, gloss: 0.6 });
  b.pipe([[-0.075, 0.055, 0], [-0.075, 0.016, 0], [-0.06, 0, 0], [0.06, 0, 0], [0.075, 0.016, 0], [0.075, 0.055, 0]].map(([x, y, z]): V3 => [grip[0] + x, grip[1] + y, grip[2] + z]), 0.0085, { sides: 8, color: 0xb9bcbf, gloss: 0.65 });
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
  // The inside of the pillars.
  for (const [z0, z1, z2, z3] of [[-1.17, -1.35, -0.7, -0.6], [0.03, -0.11, -0.11, 0.03], [0.92, 0.66, 0.62, 0.76]]) {
    b.surface(1, 2, (u, v) => { const t = 1 - u; const y = BELT + v * 0.45; return [cabX(y) - 0.03, y, (z0 + (z1 - z0) * t) * (1 - v) + (z3 + (z2 - z3) * t) * v]; }, { color: 0x3c3b39 });
  }
}

export type DoorName = 'front_left' | 'front_right' | 'rear_left' | 'rear_right';
/** The upright line that a door turns about, and where its handle is, measured from there. */
export function doorPlace(name: DoorName): { hinge: V3; handle: V3; long: number; side: 1 | -1 } {
  const i = name.startsWith('front') ? 0 : 1;
  const side = name.endsWith('right') ? 1 : -1;
  const at = [-0.27, 0.7][i];
  return { hinge: [side * 0.915, 0, DOORS[i]], handle: [side * (sideAt(1.045, at) + 0.022 - 0.915), 1.045, at - DOORS[i]], long: DOORS[i + 1] - DOORS[i], side };
}

/** A door on the right-hand side, where it is when it is shut. The front window is rolled down; the rear one is dark. */
function door(b: Builder, front: boolean) {
  const [z0, z1] = front ? [DOORS[0] + GAP, DOORS[1] - GAP] : [DOORS[1] + GAP, DOORS[2] - GAP];
  const [bottom, inner, middle] = [SILL + GAP, 0.8, (z0 + z1) / 2];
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
  b.surface(3, 4, (u, v) => [inner, bottom + (BELT - bottom) * v, z0 + (z1 - z0) * u], { color: 0x3b3a38 });
  b.box([0.012, 0.2, (z1 - z0) * 0.8], [inner - 0.004, 1.06, middle], { color: 0x55524e });
  b.box([0.07, 0.04, (z1 - z0) * 0.55], [inner - 0.03, 0.94, middle], { color: 0x5b5853 });
  b.box([0.045, 0.12, (z1 - z0) * 0.6], [inner - 0.015, 0.68, middle], { color: 0x2f2e2c });
  b.box([0.02, 0.022, 0.09], [inner - 0.014, 1.06, z0 + 0.16], { color: CHROME, gloss: 0.5 });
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
  b.surface(12, 1, (u, v) => { const x = (0.5 - u) * -1.72; return [x, 1.2 + v * 0.02, -1.45 + v * 0.3]; }, { color: 0x131415 });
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
  // Back wall: window with a frame, the third brake lamp, and the wall behind the bed.
  const wall = (u: number, v: number, out = 0): V3 => [(u - 0.5) * 2 * (cabX(BELT + v * 0.5) + 0.002), BELT + v * 0.5, 0.92 - 0.14 * v + out + 0.03 * (1 - (2 * u - 1) ** 2)];
  const frame = (u0: number, v0: number, u1: number, v1: number, color = PAINT) => b.surface(10, 3, (u, v) => wall(u0 + (u1 - u0) * u, v0 + (v1 - v0) * v), { color, gloss: GLOSS });
  frame(0, 0, 0.09, 1);
  frame(0.91, 0, 1, 1);
  frame(0.09, 0, 0.91, 0.14);
  frame(0.09, 0.86, 0.91, 1);
  glass.surface(10, 3, (u, v) => wall(0.09 + u * 0.82, 0.14 + v * 0.72, -0.008), { color: 0x0b0f12, gloss: 0.36 });
  b.box([0.24, 0.02, 0.02], [0, 1.678, 0.818], { color: 0x6a1216 });
  b.surface(8, 2, (u, v) => [(u - 0.5) * 1.74, 0.75 + v * (BELT - 0.75), 0.92], { color: PAINT, gloss: 0.2 });
}

function bed(b: Builder) {
  const [, floor] = BED;
  const [north, south, wide] = [0.955, 2.53, 0.775];
  // A black ribbed liner, and the rail round it.
  const ribs = along(Array.from({ length: 19 * 4 + 1 }, (_, i) => i / 76));
  b.surface(76, 1, (u, v) => {
    const t = ribs(u);
    const phase = (t * 19) % 1;
    return [(t - 0.5) * 2 * wide, floor + (phase > 0.45 && phase < 0.95 ? 0.0 : -0.014), south - v * (south - north)];
  }, { color: 0x27282a });
  for (const s of [-1, 1]) {
    b.surface(24, 2, (u, v) => {
      const z = s > 0 ? north + u * (south - north) : south - u * (south - north);
      return [s * (wide + 0.0 - (Math.round(u * 24) % 2) * 0.012), floor + v * 0.48, z];
    }, { color: 0x1f2022 });
    b.surface(6, 4, (u, v) => {
      const z = 0.945 + (s > 0 ? 1 - u : u) * (CORNER - 0.945);
      const outer = sideAt(1.26, z) + 0.004;
      const t = v;
      return [s * (outer + (wide - 0.01 - outer) * t), 1.262 + 0.022 * Math.sin(t * Math.PI) ** 0.5, z];
    }, { color: 0x1b1c1e, gloss: 0.12 });
  }
  b.surface(24, 1, (u, v) => [(u - 0.5) * 2 * wide, floor + v * 0.49, north + (Math.round(u * 24) % 2) * 0.012], { color: 0x222325 });
  b.surface(12, 1, (u, v) => [(0.5 - u) * 2 * wide, floor + v * 0.49, south], { color: 0x1d1e20 });
  b.box([1.72, 0.03, 0.05], [0, 1.262, 0.94], { color: 0x1b1c1e });
}

function back(b: Builder) {
  // Tailgate with a pressed panel, a black edge on top, a handle and a plain badge.
  b.surface(18, 10, (u, v) => {
    const x = (u - 0.5) * 1.5;
    const y = 0.7 + v * 0.56;
    const inner = ease(0.72, 0.66, Math.abs(x)) * ease(0.02, 0.1, v) * ease(0.86, 0.78, v);
    return [x, y, 2.615 - inner * 0.02 + 0.012 * Math.exp(-(((v - 0.9) / 0.06) ** 2))];
  }, { color: PAINT, gloss: GLOSS });
  b.box([1.52, 0.035, 0.09], [0, 1.27, 2.575], { color: 0x1b1c1e });
  b.box([0.2, 0.085, 0.012], [0, 1.13, 2.608], { color: 0x141516 }).box([0.15, 0.03, 0.022], [0, 1.14, 2.615], { color: 0x2a2b2d, gloss: 0.2 });
  b.add(new CylinderGeometry(0.05, 0.05, 0.012, 20), { at: [0, 0.965, 2.6], turn: [90, 0, 0], scale: [1.6, 1, 0.85], color: CHROME, gloss: 0.7 });
  b.box([0.2, 0.022, 0.008], [-0.5, 0.965, 2.6], { color: CHROME, gloss: 0.7 });
  // Bumper with a step and the licence plate.
  b.surface(24, 7, (u, v) => {
    const x = (u - 0.5) * 1.78;
    const a = (v - 0.5) * Math.PI;
    const dip = 0.03 * ease(0.42, 0.34, Math.abs(x)) * ease(-0.2, 0.6, Math.sin(a));
    return [x, 0.56 + 0.09 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 - dip, 2.6 + 0.12 * Math.cos(a) ** 0.4 - Math.max(0, (Math.abs(x) - 0.76) / 0.13) ** 2 * 0.1];
  }, { color: 0x808386, gloss: 0.92 });
  b.box([0.9, 0.012, 0.13], [0, 0.625, 2.65], { color: 0x1d1e20 }).box([0.72, 0.13, 0.02], [0, 0.55, 2.712], { color: 0x232426 });
  for (const s of [-1, 1]) for (const wide of [0.008]) b.box([wide, 0.56, 0.004], [s * 0.745, 0.98, 2.614], { color: 0x250507 });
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
  const halo = (b: Builder, at: V3, way: 1 | -1, color: number) => {
    // A soft glow in the air round the lamp, facing forward or back.
    b.surface(16, 3, (u, v) => { const a = way * u * Math.PI * 2; const r = 0.24 * (1 - v); return [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r, at[2]]; }, { color, tintAt: (_, v) => 0.3 * v * v });
  };
  const corners = new Builder(onSheet(PLAIN));
  both(corners, (b) => {
    const lit = (y: number, t: number) => 0.45 + 0.55 * Math.max(...BULBS.slice(2).map(([by, bt]) => Math.exp(-(((y - by) / 0.05) ** 2) - ((t - bt) / 0.14) ** 2)));
    pane(b, [WHITE.high, LAMP_HIGH], [0, 1], { color: 0xff3a1c, tintAt: lit }, 0.007);
    halo(b, [0.84, 1.12, REAR + 0.012], 1, 0xe01808);
    const amber = 0xff9a1c;
    b.surface(6, 5, (u, v) => headlamp(1 - u * 0.26, 0.05 + v * 0.9, 0.006), { color: amber, tintAt: (u, v) => 0.35 + 0.65 * Math.exp(-(((u - 0.4) / 0.35) ** 2) - ((v - 0.5) / 0.3) ** 2) });
    halo(b, [0.8, 0.9, noseAt(0.8) - 0.045], -1, amber);
  });
  const mirror = new Builder(onSheet(PLAIN));
  mirror.surface(6, 3, (u, v) => mirrorSkin(0.13 - u * 0.24, 0.32 + v * 0.2, 0.026), { color: 0xffa42a });
  return { corners, front_right: mirror, front_left: new Builder(onSheet(PLAIN)).join(mirror, undefined, undefined, true) };
}

/** Where the starter key goes in: right of the steering wheel, for whoever sits behind it. */
export const LOCK: V3 = [-0.205, 1, -0.945];
/** The button of the hazard lights, left of the screen, and how far the panel leans back. */
export const HAZARD: V3 = [-0.135, 1.047, -0.951];
export const PANEL_TILT = -14;

/** Dashboard, wheel, seats and floor. */
function inside(b: Builder) {
  b.box([1.7, 0.05, 2.3], [0, 0.62, -0.25], { color: 0x2f2d2b });
  const dash = (v: number): [number, number] => { const a = v * Math.PI * 0.55; return [0.78 + 0.36 * Math.sin(a), -0.93 - 0.28 * (1 - Math.cos(a)) - 0.04 * v]; };
  b.surface(8, 5, (u, v) => [(u - 0.5) * 1.62, ...dash(v)], { color: 0x343536 });
  for (const s of [-1, 1]) b.surface(1, 5, (u, v) => { const [y, z] = dash(v); return [s * 0.81, y, s > 0 ? z + (-1.3 - z) * u : -1.3 + (z + 1.3) * u]; }, { color: 0x2c2d2e });
  b.box([1.6, 0.02, 0.36], [0, 0.775, -1.11], { color: 0x1c1d1e }).box([1.6, 0.6, 0.02], [0, 0.92, -1.27], { color: 0x1c1d1e });
  // The top of the dashboard goes on under the glass, all the way to its lower edge and into both corners.
  b.surface(14, 5, (u, v) => {
    const x = (u - 0.5) * 2 * (0.8 + 0.075 * v);
    const glass = -1.42 + 0.13 * (x / 0.84) ** 2 - 0.012;
    return [x, 1.137 + 0.105 * v ** 1.5, -1.235 + (glass + 1.235) * v];
  }, { color: 0x2a2b2c });
  for (const s of [-1, 1]) b.surface(3, 3, (u, v) => [s * (0.79 + v * 0.085), 1.1 + v * 0.15, s > 0 ? -1.12 - u * 0.24 : -1.36 + u * 0.24], { color: 0x232425 });
  for (const s of [-1, 1]) b.box([0.02, 0.2, 0.19], [s * 0.853, 1.135, -1.295], { color: 0x232425 });
  b.box([0.34, 0.2, 0.03], [0, 1.0, -0.955], { color: 0x1c1d1e, turn: [-14, 0, 0] });
  b.box([0.2, 0.06, 0.03], [0, 1.045, -0.942], { color: 0x4a6a6e, turn: [-14, 0, 0] });
  // The frame round the button of the hazard lights.
  for (const [w, h, dx, dy] of [[0.052, 0.005, 0, 0.0185], [0.052, 0.005, 0, -0.0185], [0.005, 0.042, 0.0235, 0], [0.005, 0.042, -0.0235, 0]]) {
    b.box([w, h, 0.012], [HAZARD[0] + dx, HAZARD[1] + dy * 0.97, HAZARD[2] - dy * 0.242], { color: 0x323436, turn: [-14, 0, 0] });
  }
  b.box([0.32, 0.12, 0.06], [-0.42, 1.09, -0.98], { color: 0x18191a, turn: [-20, 0, 0] });
  b.pipe([[-0.42, 0.98, -0.98], [-0.42, 1.043, -0.805]], 0.03, { color: 0x222223 });
  for (const x of [-0.42, 0.42]) {
    seat(b, x, -0.3, 0.52);
    seat(b, x, 0.58, 0.66);
  }
  b.box([0.2, 0.26, 0.7], [0, 0.78, -0.35], { color: 0x2b2a29 });
  // The housing of the starter lock, between the wheel and the radio.
  b.box([0.066, 0.07, 0.12], [LOCK[0], LOCK[1], LOCK[2] - 0.055], { color: 0x202122 });
}

/** Where the steering wheel turns, and how many degrees it leans back. */
export const STEERING = { at: [-0.42, 1.05, -0.78] as V3, tilt: -24 };

/** The steering wheel, on its own because it turns: a rim, three spokes and a hub, where they are in the cab. */
function steering(): Builder {
  const wheel = new Builder(onSheet(PLAIN));
  wheel.add(new TorusGeometry(0.17, 0.0155, 8, 28), { color: 0x1a1a1b, gloss: 0.15 });
  for (const a of [0, 180, 270]) {
    const [x, y] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
    wheel.box([0.125, 0.034, 0.016], [x * 0.105, y * 0.105, -0.004], { turn: [0, 0, a], color: 0x232324 }).box([0.09, 0.008, 0.004], [x * 0.1, y * 0.1, 0.0055], { turn: [0, 0, a], color: 0x8d9194, gloss: 0.5 });
  }
  wheel.box([0.105, 0.085, 0.03], [0, -0.004, 0.004], { color: 0x1d1e1f, gloss: 0.12 }).rod(0.02, 0.006, [0, 0, 0.021], { turn: [90, 0, 0], sides: 14, color: 0x8d9194, gloss: 0.5 });
  return new Builder(onSheet(PLAIN)).join(wheel, STEERING.at, [STEERING.tilt, 0, 0]);
}

function seat(b: Builder, x: number, z: number, wide: number) {
  b.surface(6, 8, (u, v) => {
    const place = line([[0, 0.74], [0.12, 0.84], [0.45, 0.8], [0.5, 0.84], [0.92, 1.3], [1, 1.33]]);
    const back = line([[0, -0.3], [0.12, -0.31], [0.45, 0.06], [0.5, 0.1], [0.92, 0.2], [1, 0.26]]);
    const round = 0.03 * (1 - (2 * u - 1) ** 4);
    return [x + (0.5 - u) * wide, place(v) + (v < 0.48 ? round : 0), z + back(v) - (v >= 0.48 ? round : 0)];
  }, { color: FABRIC });
  b.box([wide - 0.012, 0.52, 0.12], [x, 1.07, z + 0.215], { turn: [11, 0, 0], color: 0x3c3b3a });
  b.box([wide - 0.012, 0.2, 0.44], [x, 0.73, z - 0.07], { color: 0x3c3b3a });
  b.box([wide * 0.5, 0.15, 0.08], [x, 1.42, z + 0.24], { turn: [6, 0, 0], color: FABRIC });
}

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
