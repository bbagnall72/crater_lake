import { Color } from 'three';
import type { Weather } from '../../engine/bake';
import type { V3 } from '../../engine/shapes';
import { AT_LAKE, CAMP_ORIGIN, FORK_Z, inCampRoad, lookoutHeight, shoreHeight, shorePosition } from './shoreRoute';
export { AT_LAKE } from './shoreRoute';

/** LOOPs of plain road that came later: one before the fire sign, so that the music plays before the next sign speaks, and one for the falling rocks. */
const LONGER = 2 * 288;
/** The road runs straight to the north, along z. Straight and level, so that nobody gets sick. */
/** Area 1, as it is seen at the start: where its middle lies. */
export const SHACK = { x: 2.4, z: 1174 + LONGER };
/** The truck stands there where it stood in area 1: on the right half of the road. */
export const [START_X, START] = [SHACK.x + 0.2, SHACK.z - 1.5];
/** The wheat ends here and the forest begins. A multiple of PIECE. */
export const FOREST = 744 + LONGER;
/** Where the tree lies, and where the truck pulls up: at the tree, and by the man at the lake. */
export const TREE = -20;
export const AT_TREE = TREE + 7;
/** The farthest south the driver can park and walk to the tree. */
export const TREE_APPROACH = TREE + 44;
/** The plain road is one stretch of LOOP metres, in pieces of PIECE metres that are used again and again: see loop.ts. */
export const [LOOP, PIECE] = [288, 24];
/** From south to north, where the road is not plain and has a forest of its own: at the gorge, and at the lake. */
export const GORGE_ZONE = [72, -120] as const;
export const LAKE_ZONE = [-480, -600] as const;
/** Half the width of the road. The wheels run on two pale tracks in the middle of it. */
export const ROAD = 2.2;
/** The gorge on the right is open between these two places. */
export const GORGE = [28, -76] as const;
/** How far below the road the river runs. */
export const RIVER = -32;

/** A bright, overcast day: no hard shadows, as in the pictures. */
export const SUN: V3 = [0.25, 1, 0.1];
export const WEATHER: Weather = { sun: new Color(0.34, 0.33, 0.31), sky: new Color(0.72, 0.75, 0.78), ground: new Color(0.3, 0.26, 0.2) };
export const HAZE = 0xc3cdc8;
/** And at dusk, when the road comes to the lake. */
export const DUSK_HAZE = 0x6d7086;

const ease = (t: number) => { const s = Math.max(0, Math.min(1, t)); return s * s * (3 - 2 * s); };

/** Bumps come back after one LOOP, so that its pieces fit together everywhere. */
const TURN = (Math.PI * 2) / LOOP;

/** Where the ground on the right ends: at the edge of the cliff, close by the road where the tree lies. */
export function lipAt(z: number): number {
  const [south, north] = GORGE;
  const wide = 3.4 * Math.max(ease((z - 2) / 16), ease((-34 - z) / 14));
  const closes = 13 * Math.max(ease((z - south + 10) / 14), ease((north + 10 - z) / 14));
  const notch = 3.76 * (1 - ease((Math.abs(z - TREE) - 0.65) / 2.4));
  return 5.15 - notch + wide + closes + 0.16 * Math.sin(z * TURN * 50) + 0.12 * Math.sin(z * TURN * 124 + 1);
}

/** Over the last metres the road goes down to the edge above the lake, so that the hood of the truck does not hide the view. */
export const dropAt = lookoutHeight;

/** The middle of the river. It comes round a bend and goes round the next one. */
export const riverAt = (z: number) => 35 + 5 * Math.sin((z + 16) / 11) + 0.0028 * (z + 23) ** 2 + 9 * ease((-z - 86) / 24);

/** How high the ground looks. It is flat where the player walks, and goes up a little under the trees. */
export function groundAt(x: number, z: number): number {
  if (inCampRoad(x, z)) return CAMP_ORIGIN.y - 0.012;
  if (z < FORK_Z) {
    const route = shorePosition(x, z);
    if (route) return shoreHeight(route.at, route.side, route.y);
  }
  const out = Math.abs(x);
  const bumps = 0.5 + 0.5 * Math.sin(z * TURN * 14 + x * 0.4) * Math.sin(z * TURN * 6 + 2);
  const bank = ease((out - 4.7) / 7) * (x < 0 ? 1.1 + 0.9 * bumps : 0.35 + 0.8 * bumps);
  const ruts = out < ROAD ? -0.012 * Math.exp(-(((out - 0.85) / 0.3) ** 2)) : 0;
  const open = x > 0 ? 1 - ease((lipAt(z) - 24) / -14) : 1; // level by the cliff
  return dropAt(z) - 0.012 + ruts + bank * open * ease((z - AT_LAKE + 4) / 10);
}

/** The same numbers every time, from 0 to 1. */
export function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** So far to the left the player can walk, behind the stump. */
export const BEHIND_STUMP = -7.2;
