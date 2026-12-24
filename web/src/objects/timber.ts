import type { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { draw, grain } from './sheet';

/** Firewood: how thick and how long a piece is. */
export const LOG = { radius: 0.095, long: 0.42 };
const BARK = 0x5f4735;
const FRESH = 0xe0b982;

/** A piece of firewood that stands on its end, or the half of one with its bark toward x. The middle of the wood is at 0. */
function timber(half: boolean): Builder {
  const { radius, long } = LOG;
  const b = draw();
  const [round, from] = [half ? Math.PI : Math.PI * 2, half ? 0 : -Math.PI];
  const shift = half ? -radius * 0.42 : 0;
  const rim = (a: number, part = 1): [number, number] => {
    const r = radius * part * (1 + 0.045 * Math.sin(a * 3 + 1) + 0.025 * Math.sin(a * 8));
    return [Math.sin(a) * r + shift, Math.cos(a) * r];
  };
  const steps = half ? 9 : 16;
  b.surface(steps, 2, (u, v) => { const [x, z] = rim(from + u * round); return [x, (v - 0.5) * long, z]; }, { color: BARK, uv: grain('y'), tintAt: (u) => 0.8 + 0.3 * Math.sin(u * round * 5) ** 2 });
  for (const way of [1, -1]) b.surface(steps, 5, (u, v) => {
    const [x, z] = rim(from + (way > 0 ? u : 1 - u) * round, 1 - v);
    return [x, (way * long) / 2, z];
  }, { color: 0xc79a66, uv: grain('x'), tintAt: (_, v) => (v < 0.1 ? 0.45 : 0.82 + 0.16 * Math.cos(v * 26)) });
  // The fresh face, with splinters along it.
  if (half) b.surface(5, 7, (u, v) => [shift + (u > 0 && u < 1 && v > 0 && v < 1 ? 0.004 * Math.sin(u * 23 + v * 9) : 0), (v - 0.5) * long, (u - 0.5) * radius * 1.95] as V3, { color: FRESH, uv: grain('y'), tintAt: (u) => 0.88 + 0.12 * Math.sin(u * 17) });
  return b;
}
export const drawLog = () => timber(false);
export const drawHalfLog = () => timber(true);
