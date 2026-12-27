import type { V3 } from '../engine/shapes';
import { along, footAt, GLOSS, PAINT, sideAt, topAt } from './shape';
import { Builder } from '../engine/build';

/** Where the side of the bed ends and the corner with the lamp begins, how far back the corner goes, and how round it is. */
export const [CORNER, REAR, ROUND] = [2.47, 2.622, 0.045];
/** The edge of the corner next to the tailgate. */
const INNER = 0.753;
/** How high the black rail of the bed begins. */
const RAIL = 1.262;
/** From where to where the lamp goes up, and how deep it is. */
export const [LAMP_LOW, LAMP_HIGH, DEEP] = [0.79, 1.21, 0.05];
/** The white lamp for driving backward sits between the red ones, on the back only. */
export const WHITE = { low: 0.93, high: 1.03, side: 0.64 };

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
export function rearCorner(b: Builder) {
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
export function rearHousing(b: Builder) {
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
export const BULBS: [number, number][] = [[0.86, 0.84], [0.98, 0.84], [1.12, 0.84], [1.12, 0.22]];

/** A piece of the glass over the right-hand rear lamp, a little proud of the paint and rounded over at its edge. */
export const pane = (b: Builder, [low, high]: [number, number], [from, to]: [number, number], look: { color: number; gloss?: number; tintAt?: (y: number, t: number) => number }, out = 0.005) => {
  const places = [1, 0.985, 0.92, 0.8, 0.7, WHITE.side, 0.62, 0.57, 0.53, 0.49, 0.45, 0.41, 0.36, 0.2, 0.05, 0].filter((t) => t <= to + 1e-6 && t >= from - 1e-6);
  const heights = [LAMP_LOW, LAMP_LOW + 0.007, 0.86, WHITE.low, 0.98, WHITE.high, 1.075, 1.12, 1.165, LAMP_HIGH - 0.007, LAMP_HIGH].filter((y) => y <= high + 1e-6 && y >= low - 1e-6);
  const [t, y] = [along(places), along(heights)];
  const edge = (u: number, v: number) => { const [a, h] = [t(u), y(v)]; return Math.min(1, Math.min(a / 0.05, (1 - a) / 0.015, (h - LAMP_LOW) / 0.007, (LAMP_HIGH - h) / 0.007)); };
  b.surface(places.length - 1, heights.length - 1, (u, v) => cornerAt(y(v), t(u), -out * edge(u, v)), { color: look.color, gloss: look.gloss, tintAt: look.tintAt && ((u, v) => look.tintAt!(y(v), t(u))) });
};

export function rearCover(b: Builder) {
  const red = { color: 0xfa4038 };
  pane(b, [LAMP_LOW, WHITE.low], [0, 1], red);
  pane(b, [WHITE.high, LAMP_HIGH], [0, 1], red);
  pane(b, [WHITE.low, WHITE.high], [0, WHITE.side], red);
  pane(b, [WHITE.low, WHITE.high], [WHITE.side, 1], { color: 0xf4f6f7 });
}
