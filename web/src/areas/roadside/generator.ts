import type { Builder } from '../../engine/build';
import type { V3 } from '../../engine/shapes';
import { draw, PLAIN, slide, threeWays } from '../../objects/sheet';

const [WIDE, HIGH, DEEP] = [0.96, 0.86, 0.6];
const TUBE = 0x24272a;
const IRON = 0x4f4d4a;

/** The opening of the tank. */
export const FILLER: V3 = [-0.12, (1 - 21 / 199) * HIGH, -0.1];

/** The generator: a white tank and a red engine in a frame of black tube. It stands on 0 and is seen from +z. The spark plug goes in at [0.26, 0.66, 0.2]. */
export function drawGenerator(): Builder {
  const b = draw();
  // Points on the picture of its front, 262 wide and 199 high.
  const x = (px: number) => (px / 262 - 0.5) * WIDE;
  const y = (py: number) => (1 - py / 199) * HIGH;
  const box = (left: number, top: number, right: number, bottom: number, back: number, front: number, gloss = 0) => b.box([x(right) - x(left), y(top) - y(bottom), front - back], [(x(left) + x(right)) / 2, (y(top) + y(bottom)) / 2, (back + front) / 2], { gloss });
  // The tank has round edges: two boxes and four tubes.
  const [l, r, t, m] = [33, 232, 21, 60];
  box(l + 6, t, r - 6, m, -0.24, 0.05, 0.35);
  box(l, t + 6, r, m - 6, -0.255, 0.065, 0.35);
  for (const z of [-0.243, 0.053]) b.rod(0.0225, x(r) - x(l) - 0.03, [(x(l) + x(r)) / 2, y(t) - 0.0225, z - Math.sign(z) * 0.01], { turn: [0, 0, 90], sides: 10, gloss: 0.35 });
  box(34, 56, 116, 86, -0.2, 0.04);
  // The grille over the silencer, the red cowls, the engine and the dynamo behind them.
  box(31, 106, 135, 176, -0.05, 0.25, 0.2);
  b.rod(0.115, 0.12, [x(26), y(140), 0.04], { turn: [0, 0, 90], sides: 18, gloss: 0.2 });
  box(140, 95, 212, 182, -0.12, 0.1);
  box(209, 80, 235, 172, -0.2, 0.15, 0.2);
  box(40, 92, 210, 180, -0.24, -0.06);
  box(60, 172, 200, 188, -0.2, 0.18);
  const top = slide('generator_top', (p) => 0.5 + p.x / WIDE, (p) => 0.5 + p.z / DEEP * 0.94);
  b.project(threeWays(
    slide('generator_side', (p) => 0.5 - p.z / DEEP, (p) => 1 - p.y / HIGH),
    (p, n) => (p.y > y(60) ? top(p, n) : PLAIN(p, n)),
    slide('generator_front', (p) => 0.5 + p.x / WIDE, (p) => 1 - p.y / HIGH),
  ));
  // What lies under the tank is in its shadow.
  b.shade((p, n) => (p.y < y(60) && Math.abs(n.y) > 0.6 ? 0.06 : 1));
  // The cylinder with its fins, standing in front, so that a wrench can get at the plug.
  b.rod(0.05, 0.3, [0.26, 0.49, 0.2], { sides: 14, color: IRON });
  for (let i = 0; i < 7; i++) b.rod(0.078 - (i > 5 ? 0.01 : 0), 0.009, [0.26, 0.45 + i * 0.029, 0.2], { sides: 16, color: 0x6a6762 });
  b.box([0.17, 0.12, 0.15], [0.26, 0.37, 0.185], { color: 0x8c2219 });
  b.rod(0.034, 0.016, [0.26, 0.642, 0.2], { sides: 6, color: 0x9a968d, gloss: 0.3 });
  b.pipe([[0.215, 0.655, 0.16], [0.17, 0.67, 0.13], [0.12, 0.6, 0.12], [0.1, 0.5, 0.11]], 0.007, { color: 0x191919 });
  // The bent pipe of the exhaust, and the opening of the tank.
  b.pipe([[0.19, 0.47, 0.2], [0.12, 0.49, 0.215], [0.06, 0.48, 0.21], [0.03, 0.42, 0.19], [0.02, 0.36, 0.17]], 0.026, { sides: 9, color: 0x9d9a92, gloss: 0.2 });
  const [fx, fy, fz] = FILLER;
  b.lathe([[0.05, -0.004], [0.044, 0.003], [0.036, 0.007], [0.031, 0.007], [0.03, -0.006]], [fx, fy, fz], { sides: 18, color: 0x9a978f, gloss: 0.3 });
  b.rod(0.0305, 0.001, [fx, fy + 0.0005, fz], { sides: 16, color: 0x070605, uv: PLAIN }); // black and dry inside
  // The frame: a hoop at the front and one at the back, joined at the corners.
  const [w, h, z, c] = [WIDE / 2 - 0.018, HIGH - 0.02, DEEP / 2 - 0.018, 0.06];
  for (const side of [-z, z]) {
    const hoop: V3[] = [[-w + c, 0.02], [w - c, 0.02], [w - 0.02, 0.04], [w, c + 0.02], [w, h - c], [w - 0.02, h - 0.02], [w - c, h], [-w + c, h], [-w + 0.02, h - 0.02], [-w, h - c], [-w, c + 0.02], [-w + 0.02, 0.04], [-w + c, 0.02]].map(([px, py]) => [px, py, side]);
    b.pipe(hoop, 0.0165, { sides: 8, color: TUBE, gloss: 0.3 });
  }
  for (const [px, py] of [[-w, h - c], [w, h - c], [-w, c + 0.03], [w, c + 0.03], [-0.3, 0.02], [0.3, 0.02], [-0.02, h]]) b.rod(0.0145, z * 2, [px, py, 0], { turn: [90, 0, 0], sides: 8, color: TUBE, gloss: 0.3 });
  b.rod(0.0145, w * 2, [0, y(50), -z], { turn: [0, 0, 90], sides: 8, color: TUBE });
  for (const px of [-0.26, 0.24]) b.rod(0.035, 0.035, [px, 0.04, 0.08], { sides: 10, color: 0x151515, uv: PLAIN });
  return b;
}
