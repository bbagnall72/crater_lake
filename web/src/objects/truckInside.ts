import places from '../art/truck_inside.json';
import sheet from '../art/truck_inside.webp?url';
import { loadPictures } from '../engine/art';
import { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';

/** The seats, the console and the door panels, on one sheet made by tools/art/truck_inside.py. */
export const { sheet: INSIDE } = await loadPictures({ sheet });

type View = keyof typeof places;
/** The place on the sheet of a point on one of Brian's pictures, given in points of the whole picture. */
export const on = (view: View) => (x: number, y: number): [number, number] => {
  const [left, top, wide, high] = places[view];
  return [left + x * wide, top + y * high];
};
/** Plain, for parts that only have a colour. */
export const plain = (): [number, number] => on('white')(0, 0);

/** A line of points [at, value], in the order of `at`. */
export const curve = (points: [number, number][]) => (at: number) => {
  let i = points.findIndex((p) => p[0] >= at);
  i = i < 1 ? (i < 0 ? points.length - 1 : 1) : i;
  const [[a, from], [b, to]] = [points[i - 1], points[i]];
  return from + (to - from) * Math.max(0, Math.min(1, (at - a) / (b - a)));
};
/** Goes through a list of places at even steps, so that a sheet can have its corners where the picture has them. */
export const steps = (places: number[]) => (t: number) => {
  const at = t * (places.length - 1);
  const i = Math.max(0, Math.min(places.length - 2, Math.floor(at + 1e-6)));
  return places[i] + (places[i + 1] - places[i]) * (at - i);
};

export interface Pillow {
  /** Heights on the picture where it changes, from low to high. */
  rows: number[];
  /** Its outline on the front picture, and the front and back of it on the side picture, for each height. */
  left(row: number): number; right(row: number): number; near(row: number): number; far(row: number): number;
  front: View; side: View;
  /** From the points of the pictures to metres. */
  x(px: number): number; y(py: number): number; z(side: number): number;
  /** Metres that the front comes forward, from its left (-1) to its right (1) edge. */
  relief?(s: number, row: number): number;
  /** Metres that its upright edges are rounded. */
  soft: number;
  cells?: number;
  /** How light it is. */
  tone?: number;
}

/** A cushion with a front, two sides, a back and a top. It looks to -z; the side picture has its front on the right. */
export function pillow(b: Builder, p: Pillow) {
  const { soft, relief = () => 0, tone = 1 } = p;
  const row = steps(p.rows);
  const cells = p.cells ?? 10;
  const v = p.rows.length - 1;
  const [front, side] = [on(p.front), on(p.side)];
  // Seen from the front its left is at +x.
  const face = (s: number, r: number): V3 => {
    const [left, right] = [p.x(p.left(r)), p.x(p.right(r))];
    const round = soft * (1 - Math.sqrt(Math.max(0, 1 - Math.abs(s) ** 5)));
    return [(left + right) / 2 + ((right - left) / 2) * s, p.y(r), p.z(p.near(r)) + round - relief(s, r) * (1 - s ** 6)];
  };
  const tint = (_: number, t: number) => tone * (0.94 + 0.12 * t);
  b.surface(cells, v, (u, t) => face(u * 2 - 1, row(t)), {
    uvAt: (u, t) => { const r = row(t); return front(p.left(r) + (p.right(r) - p.left(r)) * (0.012 + 0.976 * u), r); }, tintAt: tint,
  });
  for (const way of [-1, 1]) {
    b.surface(3, v, (u, t) => {
      const r = row(t);
      const deep = way < 0 ? 1 - u : u;
      const [x, y, z] = face(way, r);
      const back = p.z(p.far(r));
      return [x - way * Math.sign(p.x(1) - p.x(0)) * 0.012 * deep ** 3, y, z + (back - z) * deep];
    }, { uvAt: (u, t) => { const r = row(t); const deep = way < 0 ? 1 - u : u; return side(p.near(r) + (p.far(r) - p.near(r)) * (0.04 + 0.92 * deep), r); }, tintAt: tint });
  }
  const [low, high] = [p.rows[0], p.rows[p.rows.length - 1]];
  b.surface(1, 2, (u, t) => { const r = low + (high - low) * t; const [x, y] = face(1 - u * 2, r); return [x, y, p.z(p.far(r))]; }, {
    uvAt: (u, t) => { const r = low + (high - low) * t; return side(p.far(r) + (p.near(r) - p.far(r)) * (0.1 + 0.3 * u), r); }, tintAt: tint,
  });
  b.surface(cells, 1, (u, t) => {
    const [x, y, z] = face(u * 2 - 1, high);
    return [x, y + 0.004 * t, z + (p.z(p.far(high)) - z) * t];
  }, { uvAt: (u, t) => front(p.left(high) + (p.right(high) - p.left(high)) * (0.05 + 0.9 * u), high + 9 + 8 * t), tintAt: () => tone * 1.1 });
}
