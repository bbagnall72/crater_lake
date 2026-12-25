import { Color } from 'three';
import type { Weather } from '../../engine/bake';
import type { V3 } from '../../engine/shapes';

/** The road runs straight to the north, along z. Straight and level, so that nobody gets sick. */
export const START = 140;
/** Where the tree lies, and where the truck pulls up: at the tree, and by the man at the lake. */
export const TREE = -20;
export const AT_TREE = TREE + 7;
export const AT_LAKE = -115;
/** Half the width of the road. The wheels run on two pale tracks in the middle of it. */
export const ROAD = 2.2;
/** The gorge on the right is open between these two places. */
export const GORGE = [28, -76] as const;
/** How far below the road the river runs. */
export const RIVER = -38;
export const LAKE = { x: 0, y: -14, z: -196, radius: 52 };
/** Where the land starts to go down to the lake. */
export const RIM = 75;

/** A bright, overcast day: no hard shadows, as in the pictures. */
export const SUN: V3 = [0.25, 1, 0.1];
export const WEATHER: Weather = { sun: new Color(0.34, 0.33, 0.31), sky: new Color(0.72, 0.75, 0.78), ground: new Color(0.3, 0.26, 0.2) };
export const HAZE = 0xc3cdc8;

const ease = (t: number) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };

/** Where the ground on the right ends: at the edge of the cliff, close by the road where the tree lies. */
export function lipAt(z: number): number {
  const [south, north] = GORGE;
  const wide = 3.4 * Math.max(ease((z - 2) / 16), ease((-34 - z) / 14));
  const closes = 13 * Math.max(ease((z - south + 10) / 14), ease((north + 10 - z) / 14));
  return 5.15 + wide + closes + 0.16 * Math.sin(z * 1.1) + 0.12 * Math.sin(z * 2.7 + 1);
}

/** The middle of the river. It comes round a bend and goes round the next one. */
export const riverAt = (z: number) => 40 + 0.0055 * (z + 25) ** 2 + 4 * Math.sin(z / 19);

/** How high the ground looks. It is flat where the player walks, and goes up a little under the trees. */
export function groundAt(x: number, z: number): number {
  const out = Math.abs(x);
  const bumps = 0.5 + 0.5 * Math.sin(z * 0.31 + x * 0.4) * Math.sin(z * 0.13 + 2);
  const bank = ease((out - 4.7) / 7) * (x < 0 ? 1.1 + 0.9 * bumps : 0.35 + 0.8 * bumps);
  const ruts = out < ROAD ? -0.012 * Math.exp(-(((out - 0.85) / 0.3) ** 2)) : 0;
  const open = x > 0 ? 1 - ease((lipAt(z) - 24) / -14) : 1; // level by the cliff
  return -0.012 + ruts + bank * open * ease((z + 119) / 10);
}

/** The same numbers every time, from 0 to 1. */
export function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}
