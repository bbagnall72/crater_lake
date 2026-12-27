import type { V3 } from '../engine/shapes';
import { along, CHROME, ease, GLOSS, HOOD, hoodFront, hoodLine, PAINT } from './shape';
import { Builder } from '../engine/build';
import { onSheet, PLAIN } from '../objects/truckSheet';

/** A place on the hood, from its left side to its right (0 to 1) and from its front edge to its hinge line. Measured from that line. */
export function hoodPoint(u: number, v: number, lower = 0): V3 {
  const x = (u - 0.5) * 1.46;
  const front = hoodFront(x);
  const z = front + (HOOD[2] + 0.03 * (1 - (x / 0.73) ** 2) * -1 - front) * v;
  const middle = 0.022 * (1 - ease(0.36, 0.45, Math.abs(x) + (1 - v) * 0.02)) * ease(0, 0.12, v);
  const y = hoodLine(z, v) + 0.05 - 0.028 * (x / 0.73) ** 2 + middle;
  return [x, y - lower - HOOD[1], z - HOOD[2]];
}

/** The hood with its raised middle, its front edge, and a dark underside with ribs. Measured from the hinge line. */
export function hood() {
  const b = new Builder(onSheet(PLAIN));
  const point = hoodPoint;
  const rows = along([0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 1]);
  const cols = along([0, 0.1, 0.18, 0.2, 0.22, 0.25, 0.4, 0.5, 0.6, 0.75, 0.78, 0.8, 0.82, 0.9, 1]);
  b.surface(14, 10, (u, v) => point(1 - cols(u), rows(v)), { color: PAINT, gloss: GLOSS });
  b.surface(8, 6, (u, v) => point(u, v, 0.03), { color: 0x5c1a1d });
  b.surface(14, 1, (u, v) => point(1 - cols(u), 0, 0.03 * (1 - v)), { color: PAINT, gloss: GLOSS });
  for (const s of [0, 1]) b.surface(10, 1, (u, v) => point(s, rows(s ? 1 - u : u), 0.03 * (1 - v)), { color: 0x6d1014 });
  // Stiffening ribs, seen when it is open.
  for (const [u0, v0, u1, v1] of [[0.08, 0.14, 0.92, 0.14], [0.08, 0.9, 0.92, 0.9], [0.1, 0.14, 0.1, 0.9], [0.9, 0.14, 0.9, 0.9], [0.2, 0.18, 0.46, 0.88], [0.8, 0.18, 0.54, 0.88]]) {
    const [du, dv] = [(v1 - v0) * 0.035, (u1 - u0) * 0.04];
    for (const s of [-1, 1]) b.surface(10, 1, (u, v) => point(u0 + (u1 - u0) * u + s * du * (v - 0.5) * 2, v0 + (v1 - v0) * u - s * dv * (v - 0.5) * 2, 0.05), { color: 0x7a2a2c });
  }
  // A steel grip just behind the front edge, to pull it shut with.
  const grip = HOOD_GRIP;
  for (const s of [-1, 1]) b.box([0.034, 0.006, 0.05], [grip[0] + s * 0.075, grip[1] + 0.022, grip[2]], { color: CHROME, gloss: 0.6 });
  b.pipe([[-0.075, 0.026, 0], [-0.075, 0.016, 0], [-0.06, 0, 0], [0.06, 0, 0], [0.075, 0.016, 0], [0.075, 0.026, 0]].map(([x, y, z]): V3 => [grip[0] + x, grip[1] + y, grip[2] + z]), 0.0085, { sides: 8, color: 0xb9bcbf, gloss: 0.65 });
  return b;
}
/** The grip under the front edge of the hood, from its hinge line. */
export const HOOD_GRIP: V3 = [0, -0.173, -1.135];
