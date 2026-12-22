import type { Area, V3 } from '../../engine/area';

/** Half the inside width of the tower. */
export const HALF = 3;
/** Heights of the floors: ground, two landings and the lookout deck. */
export const LEVEL = [0, 2.6, 5.2, 7.8] as const;
const TIMBER = 0x6e5742;
const BOARDS = 0x80684c;

/** A rectangle on a floor: west, east, north, south. */
export type Hole = [x0: number, x1: number, z0: number, z1: number];
/** The hole above a ladder: the climber comes up through it, south of the rungs. */
export const above = (x: number, z: number): Hole => [x - 0.55, x + 0.55, z, z + 1];

/** A wooden floor over the whole tower, with holes for ladders. */
export function floor(area: Area, y: number, holes: Hole[]) {
  const edges = [...new Set([-HALF, HALF, ...holes.flatMap((h) => [h[2], h[3]])])].sort((a, b) => a - b);
  for (let i = 1; i < edges.length; i++) {
    const [z0, z1] = [edges[i - 1], edges[i]];
    let x = -HALF;
    const piece = (to: number) => {
      if (to - x > 0.01) area.solid({ box: [to - x, 0.1, z1 - z0], at: [(x + to) / 2, y - 0.05, (z0 + z1) / 2], color: BOARDS });
    };
    for (const [a, b] of holes.filter((h) => h[2] < z1 - 0.01 && h[3] > z0 + 0.01).sort((p, q) => p[0] - q[0])) {
      piece(a);
      x = b;
    }
    piece(HALF);
  }
}

/** A wall running west to east, from one floor to the next, with low gaps to crawl through (each 1 m wide and high). */
export function crawlWall(area: Area, y: number, z: number, from: number, to: number, gaps: number[]) {
  const piece = (a: number, b: number, low: number) => {
    if (b - a > 0.01) area.solid({ box: [b - a, 2.5 - low, 0.14], at: [(a + b) / 2, y + (low + 2.5) / 2, z], color: TIMBER });
  };
  let x = from;
  for (const gap of gaps) {
    piece(x, gap, 0);
    piece(gap, gap + 1, 1);
    x = gap + 1;
  }
  piece(x, to, 0);
}

/** A ranger's paint mark on a wall that faces south or north. It shows only in the flashlight's beam. */
export function mark(area: Area, name: string, at: V3, kind: 'up' | 'down' | 'no') {
  const group = area.group(at);
  const PAINT = kind === 'no' ? 0xff5540 : 0xfff06a;
  const stroke = (size: V3, where: V3, turn: number) => area.decor({ parent: group, box: size, at: where, turn: [0, 0, turn], color: PAINT, glow: 0.9 });
  if (kind === 'no') {
    for (const turn of [45, -45]) stroke([0.5, 0.07, 0.01], [0, 0, 0], turn);
  } else {
    const way = kind === 'up' ? 1 : -1;
    stroke([0.07, 0.45, 0.01], [0, 0, 0], 0);
    for (const side of [-1, 1]) stroke([0.07, 0.25, 0.01], [side * 0.08, way * 0.15, 0], side * way * 45);
  }
  group.visible = false;
  area.register(name, group);
  area.onUpdate(() => { group.visible = area.isLit(group.position); });
}
