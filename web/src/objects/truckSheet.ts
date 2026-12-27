import sheet from '../art/sheet.webp?url';
import { loadPictures } from '../engine/art';
import type { Uv } from '../engine/build';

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

/** Lamps, plates and plain metal: see the cut-outs above. */
export const { sheet: SHEET } = await loadPictures({ sheet });
