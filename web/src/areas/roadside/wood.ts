import type { Builder, Piece } from '../../engine/build';
import type { V3 } from '../../engine/shapes';

/** The picture has 16 boards on top of each other, 1.92 m in all, and is 3.8 m long. */
export const ROW = 0.12;
const LONG = 3.8;
let next = 0;

/** A single sawn board, with the grain along its longest side. `row` picks one of the 16 on the picture. */
export function board(builder: Builder, size: V3, at: V3, { row, along, ...piece }: Omit<Piece, 'uv' | 'at'> & { row?: number; along?: number } = {}) {
  const longest = size.indexOf(Math.max(...size));
  const from = along ?? (next = (next * 7 + 3) % 97) / 97;
  const which = (row ?? next) % 16;
  return builder.box(size, at, {
    ...piece,
    uv: (p, f) => {
      const a = [p.x, p.y, p.z];
      const n = [Math.abs(f.x), Math.abs(f.y), Math.abs(f.z)];
      const facing = n.indexOf(Math.max(...n));
      const across = facing === longest ? (longest + 1) % 3 : 3 - facing - longest;
      const long = facing === longest ? 3 - facing - across : longest;
      // The upper part of each board on the picture lies in the shadow of the next.
      return [from + a[long] / LONG, (which + 0.32 + 0.62 * Math.max(0, Math.min(1, a[across] / size[across] + 0.5))) / 16];
    },
  });
}

/** Boards lapped over each other, for a wall: `along` metres from its left end and `up` from its foot. */
export const siding = (along: number, up: number): [number, number] => [along / LONG, 1 - up / (ROW * 16)];
