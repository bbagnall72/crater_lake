import type { V3 } from '../../engine/shapes';
import layout from './layout.json';
import { SUN } from './models/light';
import things from './things.json';
import trees from './trees.json';

export type Point = [number, number];
export type TreeKind = 'pine' | 'spruce' | 'birch' | 'maple';

/** The plan of the campground. tools/art/camp_ground.py paints the ground from the same numbers, and says where the trees are. */
export const LAYOUT = layout;
export const TREES = trees as [kind: TreeKind, x: number, z: number, tall: number][];
/** What stands where: x, z and degrees to turn. */
export const THINGS = things as unknown as Record<string, V3[]>;
/** The middle of campsites 9 and 10, where the story is. */
export const CAMP = layout.camp as Point;
export const MUSIC = { name: 'trailer_b', number: 1, window: 0 };
/** The camper of the man who listens to a comedy show at night, and the window he is seen in. */
export const NEIGHBOR = { name: 'trailer_c', number: 0, window: 0 };
export const TRUCK = layout.truck as V3;
export const HAZE = 0xc3d3dc;
export const WATER = -0.22;

/** Rounds the corners of a line, as the Python script does. */
export function smooth(line: number[][], times: number): Point[] {
  let points = line as Point[];
  for (let i = 0; i < times; i++) {
    points = [points[0], ...points.slice(1).flatMap((b, j): Point[] => {
      const a = points[j];
      return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]];
    }), points[points.length - 1]];
  }
  return points;
}

/** The waterline from east to west. The land is north of it. */
export const SHORE = smooth(layout.shore, 2);
const RING: Point[] = [...SHORE, [-150, -300], [150, -300]];
const EDGES = RING.map(([ax, az], i) => {
  const [bx, bz] = RING[(i + 1) % RING.length];
  const dx = bx - ax, dz = bz - az;
  return { ax, az, bz, dx, dz, squared: dx * dx + dz * dz };
});

/** Metres from the water: above 0 on land. */
export function inland(x: number, z: number): number {
  let near = Infinity;
  let inside = false;
  for (let i = 0; i < EDGES.length; i++) {
    const { ax, az, bz, dx, dz, squared } = EDGES[i];
    const px = x - ax, pz = z - az;
    if ((az > z) !== (bz > z) && x < (dx * pz) / dz + ax) inside = !inside;
    if (i >= SHORE.length - 1) continue;
    const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / squared));
    const nx = px - t * dx, nz = pz - t * dz;
    near = Math.min(near, nx * nx + nz * nz);
  }
  return (inside ? 1 : -1) * Math.sqrt(near);
}

/** Where the light of the sun that falls on this place goes through the crown of a tree, and how much of it is left. */
const CROWNS: Record<TreeKind, [high: number, wide: number][]> = {
  pine: [[0.5, 0.13], [0.68, 0.15], [0.86, 0.1]], spruce: [[0.2, 0.16], [0.42, 0.13], [0.7, 0.08]], birch: [[0.5, 0.15], [0.7, 0.17], [0.88, 0.1]], maple: [[0.42, 0.2], [0.62, 0.24], [0.84, 0.15]],
};
const [SX, SY, SZ] = SUN.map((n) => n / Math.hypot(...SUN));
export function throughTrees(near: typeof TREES, x: number, y: number, z: number): number {
  let left = 1;
  for (const [kind, tx, tz, tall] of near) {
    for (const [high, wide] of CROWNS[kind]) {
      const [dx, dy, dz] = [tx - x, tall * high - y, tz - z];
      const along = dx * SX + dy * SY + dz * SZ;
      if (along < 0) continue;
      const radius = tall * wide;
      const limit = radius * 1.1;
      const offSquared = dx * dx + dy * dy + dz * dz - along * along;
      if (offSquared >= limit * limit) continue;
      const off = Math.sqrt(Math.max(0, offSquared)) / radius;
      if (off < 1.1) {
        left *= 1 - 0.55 * Math.min(1, (1.1 - off) * 2.2);
        if (left <= 0.42) return 0.42;
      }
    }
  }
  return Math.max(0.42, left);
}
/** The trees that can throw their shade on something here. */
export const treesNear = (x: number, z: number, reach = 17) => TREES.filter((t) => Math.hypot(t[1] - x - 5, t[2] - z - 6) < reach);

/** The same numbers every time, from 0 to 1. */
export function dice(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Whether something is over the dock, or less than `beside` metres from it. Measured from the land. */
export function onDock(x: number, z: number, beside = 0) {
  const [[dx, dz, turn]] = THINGS.dock;
  const a = (turn * Math.PI) / 180;
  const across = (x - dx) * Math.cos(a) - (z - dz) * Math.sin(a);
  const along = (x - dx) * Math.sin(a) + (z - dz) * Math.cos(a);
  return Math.abs(across) < 0.95 + beside && along > -beside && along < 12 + beside;
}
