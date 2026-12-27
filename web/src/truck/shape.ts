import { onSheet, PLAIN } from '../objects/truckSheet';
import type { V3 } from '../engine/shapes';
import { Builder } from '../engine/build';

export const PAINT = 0x780913;
export const BLACK = 0x17181a;
export const TRIM = 0x26282b;
export const CHROME = 0x9ea1a4;
export const TYRE = 0x2a2a2b;
export const GLOSS = 0.42;

/** The truck looks north. These are measured from its middle, on the ground. */
export const FRONT_WHEEL = -1.8;
export const REAR_WHEEL = 1.6;
export const HOOD: V3 = [0, 1.22, -1.4];
/** The floor of the bed, in the middle. */
export const BED: V3 = [0, 0.77, 1.75];
export const WHEEL = 0.385;
export const ARCH = 0.475;
export const BELT = 1.2;
/** Where the doors begin and end, from front to back, and the height of the sill under them. */
export const DOORS = [-1.2, -0.05, 0.9];
export const SILL = 0.56;
/** Half of the dark line round a door. */
export const GAP = 0.005;
export const ROOF = 1.71;

const line = (points: [number, number][]) => (at: number) => {
  let i = points.findIndex((p) => p[0] >= at);
  if (i < 0) return points[points.length - 1][1];
  if (i === 0) return points[0][1];
  const [a, b] = [points[i - 1], points[i]];
  const t = (at - a[0]) / (b[0] - a[0]);
  return a[1] + (b[1] - a[1]) * t;
};
export const ease = (low: number, high: number, x: number) => { const t = Math.max(0, Math.min(1, (x - low) / (high - low))); return t * t * (3 - 2 * t); };

/** Half the width of the body, and the height of its shoulder, from front to back. */
const halfAt = (z: number) => 0.925 - 0.06 * Math.max(0, (-1.9 - z) / 0.55) ** 2 - 0.085 * (1 - Math.sqrt(1 - Math.min(1, Math.max(0, (-2.24 - z) / 0.205)) ** 2)) - 0.02 * Math.max(0, (z - 2.2) / 0.4) ** 2;
export const topAt = line([[-2.56, 1.07], [-2.4, 1.115], [-2.1, 1.16], [-1.7, 1.185], [-1.3, BELT], [0.9, BELT], [0.96, 1.265], [2.62, 1.265]]);
export const footAt = line([[-2.6, 0.62], [-2.28, 0.6], [-2.2, 0.44], [2.05, 0.44], [2.62, 0.5]]);
/** The front of the truck is round, seen from above. */
export const noseAt = (x: number) => -2.6 + 0.15 * (Math.abs(x) / 0.78) ** 2.4;

/** How far out the side is at this height. */
export function sideAt(y: number, z: number) {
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

export function arch(z: number) {
  for (const wheel of [FRONT_WHEEL, REAR_WHEEL]) {
    const d = z - wheel;
    if (Math.abs(d) < ARCH) return WHEEL + Math.sqrt(ARCH * ARCH - d * d);
  }
  return 0;
}

/** Runs a line of places at even steps. */
export const along = (places: number[]) => (u: number) => {
  const t = u * (places.length - 1);
  const i = Math.min(places.length - 2, Math.floor(t));
  return places[i] + (places[i + 1] - places[i]) * (t - i);
};
export const round = (wheel: number) => Array.from({ length: 25 }, (_, i) => wheel - ARCH * Math.cos((i / 24) * Math.PI));
export const steps = (from: number, to: number, count: number) => Array.from({ length: count }, (_, i) => from + ((to - from) * (i + 0.5)) / count);

/** Across the top of the right-hand fender at one place, from the shoulder (0) to the hood (1). */
export function fenderTop(z: number, v: number, x = sideAt(topAt(z), z), y = topAt(z)): V3 {
  return [x + (SPLIT - x) * v, y + (hoodEdge(z) - y) * Math.sin((v * Math.PI) / 2), z];
}

/** How far back the round front corner goes along the side, and the line between the hood and the fender. */
export const [FENDER, SPLIT] = [-2.15, 0.735];
/** Where the straight front ends and the corner begins: just inside the edge of the grille. */
export const FACE = 0.6;
const NOSE: [number, number][] = [[FACE, noseAt(FACE)], [0.81, -2.453], [0.889, -2.39], [halfAt(FENDER), FENDER]];

/**
 * The right-hand front corner of the truck in one curve, like `cornerAt` for the rear: `s` runs from the grille (0) round to the
 * side (1), and from -1 to 0 along the front from its middle. Paint, bumper, glass and the inside of the lamp all follow it,
 * `inset` metres further in, so that no gap can open between them. Without `y` it is the plain curve, as the bumper has it.
 */
export function nose(s: number, y?: number, inset = 0): V3 {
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
export const facing = (s: number) => { const [p, q] = [nose(s), nose(s, undefined, 1)]; return (-Math.asin(p[0] - q[0]) * 180) / Math.PI; };
/** The place on the curve that is this far to the right, or this far back. */
export const find = (axis: 0 | 2, to: number) => { let [low, high] = [0, 1]; for (let i = 0; i < 24; i++) { const s = (low + high) / 2; if (nose(s)[axis] < to) low = s; else high = s; } return low; };

/** The height of the hood `v` of the way back from its front edge, not counting how it bulges in the middle. */
export const hoodLine = (z: number, v: number) => topAt(Math.max(z, -2.45)) - 0.055 * (1 - ease(0, 0.1, v)) ** 2 - (z < -2.45 ? (-2.45 - z) * 0.28 : 0);
/** Its front edge follows the same curve as the paint under it. */
export const hoodFront = (x: number) => nose(Math.abs(x) < FACE ? Math.abs(x) / FACE - 1 : find(0, Math.abs(x)), 1.045)[2] - 0.004;
/** The height of the side of the hood, which the fender meets. */
export const hoodEdge = (z: number) => { const front = hoodFront(0.73); return hoodLine(z, Math.max(0, (z - front) / (HOOD[2] - front))) + 0.022; };

/** Where the slanted side of the cab is, on the right. */
export const cabX = (y: number) => 0.868 - 0.185 * Math.max(0, (y - BELT) / (ROOF - BELT)) ** 1.15;

/** A flat piece in the slanted side of the cab, given as places [z, y]: rear low, front low, front high, rear high. */
export const cabPane = (b: Builder) => ([a, c, d, e]: [number, number][], color: number, gloss = 0, out = 0) => {
  b.surface(3, 4, (u, v) => {
    const z = (a[0] + (c[0] - a[0]) * u) * (1 - v) + (e[0] + (d[0] - e[0]) * u) * v;
    const y = (a[1] + (c[1] - a[1]) * u) * (1 - v) + (e[1] + (d[1] - e[1]) * u) * v;
    return [cabX(y) + out, y, z];
  }, { color, gloss });
};
/** The lower edge of the side windows. */
export const LOW = BELT + 0.035;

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

/** Draws the right-hand half with `draw`, and its mirror image. */
export function both(into: Builder, draw: (half: Builder) => void) {
  const half = new Builder(onSheet(PLAIN));
  draw(half);
  into.join(half).join(half, undefined, undefined, true);
}
