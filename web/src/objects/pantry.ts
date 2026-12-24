import type { Vector3 } from 'three';
import type { Builder, Uv } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { draw, plate, ROUGH, slide, spot } from './sheet';

/** Things from the kitchen and the bedroom. The middle of each is at 0 and its front looks along z. */

const flat = (view: Parameters<typeof spot>[0], wide: number, deep = wide): Uv => slide(view, (p) => 0.5 + p.x / wide, (p) => 0.5 + p.z / deep);

/** The two ends of a tin, with their rims. */
function ends(b: Builder, r: number, high: number, view: 'beans_top' | 'tuna_top') {
  const from = b.corners;
  const h = high / 2;
  b.lathe([[0, -h + 0.002], [r - 0.002, -h + 0.002], [r - 0.001, -h], [r + 0.0014, -h], [r + 0.0014, -h + 0.004], [r, -h + 0.005]], [0, 0, 0], { sides: 22, gloss: 0.3 });
  b.lathe([[r, h - 0.005], [r + 0.0014, h - 0.004], [r + 0.0014, h], [r - 0.001, h], [r - 0.002, h - 0.003], [0, h - 0.003]], [0, 0, 0], { sides: 22, gloss: 0.3 });
  b.project(flat(view, r * 2 + 0.004), from);
}

/** A tin of 11 cm with the unrolled label all the way round it. */
function labelled(view: 'beans' | 'corn'): Builder {
  const [r, high] = [0.0365, 0.112];
  const b = draw();
  b.surface(22, 1, (u, v) => { const a = (u - 0.5) * Math.PI * 2; return [Math.sin(a) * r, (v - 0.5) * (high - 0.009), Math.cos(a) * r]; }, { gloss: 0.12, uvAt: (u, v) => spot(view, u, 1 - v) });
  ends(b, r, high, 'beans_top');
  return b;
}
export const drawBeans = () => labelled('beans');
export const drawCorn = () => labelled('corn');

export function drawTuna(): Builder {
  const [r, high] = [0.043, 0.054];
  const b = draw();
  const v = (p: Vector3) => 0.5 - p.y / high;
  // The front half from one picture, the back half from the other.
  for (const [way, uv] of [[1, slide('tuna_front', (p) => 0.5 + p.x / (r * 2), v)], [-1, slide('tuna_side', (p) => 0.62 - (p.x / (r * 2)) * 0.75, v)]] as const) {
    b.surface(11, 1, (u, up) => { const a = (u - 0.5) * Math.PI; return [Math.sin(a) * r * way, (up - 0.5) * (high - 0.009), Math.cos(a) * r * way]; }, { gloss: 0.12, uv });
  }
  ends(b, r, high, 'tuna_top');
  return b;
}

/** A ham in its egg-shaped tin, 17 cm high. */
export function drawHam(): Builder {
  const size: [number, number] = [0.12, 0.17];
  const deep = 0.06;
  const b = draw().add(plate('ham_front', size, [0.5, 0.5], deep, 0.0025), { gloss: 0.25 });
  const v = (p: Vector3) => 0.5 - p.y / size[1];
  const front = slide('ham_front', (p) => 0.5 + p.x / size[0], v);
  const side = slide('ham_side', (p) => 0.5 + p.z / deep, v);
  const back = slide('ham_side', (p) => 0.5 + (p.x / size[0]) * 0.8, (p) => 0.8 - (p.y / size[1]) * 0.3);
  return b.project((p, n) => (n.z > 0.5 ? front : n.z < -0.5 ? back : side)(p, n));
}

/** A strip of sheet metal through these places, seen from both sides. Its width lies along z. */
function strap(b: Builder, path: V3[], wide: number, color: number) {
  for (const way of [1, -1]) b.surface(1, path.length - 1, (u, v) => {
    const at = v * (path.length - 1);
    const i = Math.max(0, Math.min(path.length - 2, Math.floor(at + 1e-6)));
    const [p, q] = [path[i], path[i + 1]];
    return [p[0] + (q[0] - p[0]) * (at - i) + way * 0.0008, p[1] + (q[1] - p[1]) * (at - i), (0.5 - u) * wide * way];
  }, { color, gloss: 0.3, uv: ROUGH });
}

/** A tin mug, 8 cm high, with its handle at -x. */
export function drawCup(): Builder {
  const step = 0.00042; // metres for each point of the picture
  const high = 187 * step;
  const at = (x: number, y: number): V3 => [(x - 499.5) * step, (498 - y) * step - high / 2, 0];
  const b = draw();
  const h = high / 2;
  b.lathe([[0, -h + 0.002], [0.032, -h + 0.002], [0.034, -h], [0.0345, -h + 0.004], [0.036, -h + 0.014], [0.037, -h + 0.016], [0.0365, -h + 0.02], [0.0395, h - 0.018], [0.0405, h - 0.016], [0.04, h - 0.013], [0.0408, h - 0.004], [0.042, h - 0.002], [0.0415, h], [0.0402, h - 0.002]], [0, 0, 0], { sides: 22, gloss: 0.3 });
  const v = (p: Vector3) => 0.5 - p.y / high;
  b.project(slide('cup_front', (p) => 0.62 + (p.x / 0.042) * 0.32, v));
  const from = b.corners;
  // Inside, from the rim down to the bottom.
  b.lathe([[0.0402, h - 0.002], [0.034, -h + 0.005], [0, -h + 0.004]], [0, 0, 0], { sides: 22, gloss: 0.15 });
  b.project(slide('cup_top', (p) => 0.62 + (p.x / 0.042) * 0.375, (p) => 0.5 + (p.z / 0.042) * 0.48), from);
  strap(b, [at(415, 340), at(398, 324), at(372, 321), at(350, 332), at(340, 352), at(345, 374), at(368, 402), at(396, 430), at(413, 452), at(418, 470)], 0.015, 0x8b8983);
  return b;
}

/** A dinner plate of 24 cm. */
export function drawPlate(): Builder {
  const h = 0.018;
  const b = draw().lathe(([[0, 0.003], [0.07, 0.003], [0.072, 0], [0.076, 0], [0.079, 0.005], [0.092, 0.012], [0.12, 0.033], [0.1195, 0.036], [0.117, 0.036], [0.087, 0.018], [0.08, 0.013], [0, 0.012]] as [number, number][]).map(([r, y]) => [r, y - h]), [0, 0, 0], { sides: 28, gloss: 0.25 });
  const [top, under] = [flat('plate_top', 0.242), flat('plate_under', 0.242)];
  return b.project((p, n) => (n.y > 0 ? top : under)(p, n));
}

/** A stained pillow of 60 cm. */
export function drawPillow(): Builder {
  const [wide, thick, deep] = [0.6, 0.15, 0.34];
  const b = draw();
  for (const way of [1, -1]) b.surface(16, 10, (u, v) => {
    const [a, c] = [(u - 0.5) * 2, (0.5 - v) * 2 * way];
    // The corners stick out, and the edges are drawn in between them.
    const [x, z] = [a * (1 - 0.06 * (1 - c * c)), c * (1 - 0.09 * (1 - a * a) + 0.012 * Math.cos(a * 16) * c * c)];
    const full = (1 - Math.abs(a) ** 2.6) ** 0.55 * (1 - Math.abs(c) ** 2.4) ** 0.55;
    const crease = 0.05 * Math.sin(a * 13 + c * 5) * Math.abs(c) ** 2 * full;
    return [(x * wide) / 2, way * (thick / 2) * (full + crease) * (way > 0 ? 1.08 : 0.92), (z * deep) / 2];
  }, {});
  return b.project(slide('pillow_top', (p) => 0.5 + (p.x / wide) * 0.97, (p) => 0.5 + (p.z / deep) * 0.97)).shade((_, n) => 0.82 + 0.18 * n.y);
}
