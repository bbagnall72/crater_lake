import { Mesh, type Object3D } from 'three';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { SHEET } from '../../truck';
import { onSheet, PLAIN, STEEL } from '../../truckLook';

const RUBBER = 0x202122;
const ALLOY = 0x9a9d9f;

/** What is under the hood. `top` is the height of the valve cover that the four plugs stand in, at these places. */
export function drawEngine(truck: Object3D, daylight: Daylight, top: number, plugs: V3[]): Mesh {
  const b = new Builder(onSheet(PLAIN));
  const steel = onSheet(STEEL, 0.6);
  const [front, back] = [-2.44, -1.46];
  // The bay: floor, inner fenders and firewall.
  b.quad([[-0.78, 0.62, back], [0.78, 0.62, back], [0.78, 0.62, front], [-0.78, 0.62, front]].reverse() as [V3, V3, V3, V3], { color: 0x191a1b });
  b.quad([[-0.78, 0.62, front], [0.78, 0.62, front], [0.78, 0.62, back], [-0.78, 0.62, back]].reverse() as [V3, V3, V3, V3], { color: 0x191a1b });
  for (const x of [-0.75, 0.75]) b.box([0.01, 0.6, back - front], [x, 0.88, (front + back) / 2], { color: 0x5a1014 });
  b.box([1.56, 0.62, 0.01], [0, 0.89, back], { color: 0x2a2b2c });
  // Block, and the ribbed cover along the row of plugs.
  b.box([0.62, 0.3, 0.86], [0.02, top - 0.23, -1.96], { color: 0x5e6163, uv: steel });
  b.box([0.2, 0.09, 0.84], [0.18, top - 0.045, -1.96], { color: 0x3b3d40, uv: steel });
  b.box([0.15, 0.02, 0.78], [0.18, top + 0.004, -1.96], { color: 0x54575a, uv: steel });
  for (let i = 0; i < 9; i++) b.box([0.018, 0.06, 0.02], [0.292, top - 0.04, -2.32 + i * 0.09], { color: 0x55585b });
  for (const [x, , z] of plugs) b.rod(0.034, 0.018, [x, top + 0.01, z], { sides: 12, color: ALLOY, uv: steel });
  // Leads from the plugs to the coil, laid beside them.
  plugs.forEach(([x, , z], i) => {
    b.pipe([[x - 0.055, top + 0.035, z + 0.02], [x - 0.12, top + 0.075, z + 0.03], [x - 0.2, top + 0.05, z * 0.8 - 0.36], [-0.08, top - 0.02, -1.72 - i * 0.03]], 0.008, { color: 0x7e2a1c });
  });
  b.box([0.14, 0.1, 0.2], [-0.12, top - 0.02, -1.74], { color: 0x2b2c2e });
  // Round air filter with its wing nut, and the hose to the front.
  b.lathe([[0, 0.0], [0.17, 0], [0.175, 0.02], [0.175, 0.075], [0.16, 0.09], [0.03, 0.1], [0, 0.1]], [-0.2, top - 0.01, -2.02], { sides: 24, color: 0x8d9092, gloss: 0.5 });
  b.box([0.05, 0.02, 0.012], [-0.2, top + 0.1, -2.02], { color: ALLOY });
  b.pipe([[-0.33, top + 0.03, -2.12], [-0.44, top + 0.02, -2.22], [-0.48, top - 0.02, -2.34], [-0.48, top - 0.05, -2.42]], 0.045, { sides: 9, color: RUBBER });
  // Radiator, fan and belts.
  b.box([1.05, 0.42, 0.05], [0, 0.88, -2.41], { color: 0x2c2e30, uv: steel });
  for (let i = 0; i < 13; i++) b.box([1.0, 0.006, 0.012], [0, 0.71 + i * 0.027, -2.382], { color: 0x5a5d60 });
  b.box([1.08, 0.03, 0.08], [0, 1.1, -2.41], { color: 0x3a3c3e, uv: steel });
  b.rod(0.035, 0.03, [0.32, 1.125, -2.41], { color: ALLOY, gloss: 0.5 });
  for (const [x, y, r] of [[0.05, 0.74, 0.1], [-0.2, 0.84, 0.055], [0.25, 0.78, 0.05]]) b.rod(r, 0.04, [x, y, -2.355], { turn: [90, 0, 0], sides: 18, color: 0x707376, uv: steel });
  b.pipe([[0.05, 0.845, -2.355], [-0.2, 0.9, -2.355], [-0.255, 0.84, -2.355], [-0.04, 0.68, -2.355], [0.1, 0.66, -2.355], [0.29, 0.75, -2.355], [0.27, 0.83, -2.355], [0.05, 0.845, -2.355]], 0.012, { color: RUBBER });
  b.pipe([[0.4, 1.02, -2.36], [0.42, 1.03, -2.25], [0.38, 1.0, -2.1], [0.3, top - 0.1, -1.98]], 0.028, { sides: 8, color: RUBBER });
  // Battery with its two leads, the washer bottle and the brake cylinder.
  b.box([0.24, 0.2, 0.18], [0.56, 0.93, -1.66], { color: 0x1b1d20 }).box([0.235, 0.02, 0.175], [0.56, 1.035, -1.66], { color: 0xb8bab6 });
  for (const [x, color] of [[0.49, 0xa02018], [0.63, 0x1d1d1d]]) {
    b.rod(0.016, 0.03, [x, 1.055, -1.63], { color: 0xb0b0aa });
    b.pipe([[x, 1.07, -1.63], [x - 0.03, 1.09, -1.55], [x - 0.12, 0.98, -1.49], [x - 0.2, 0.8, -1.52]], 0.011, { color });
  }
  b.box([0.16, 0.18, 0.16], [-0.6, 0.94, -2.2], { color: 0xc9ccbe }).rod(0.03, 0.03, [-0.6, 1.045, -2.2], { color: 0x25508a });
  b.lathe([[0, 0], [0.11, 0], [0.12, 0.03], [0.09, 0.1], [0, 0.11]], [-0.48, 0.98, -1.47], { turn: [-90, 0, 0], color: 0x3a3c3e });
  b.box([0.07, 0.07, 0.13], [-0.48, 0.98, -1.64], { color: 0xb8b39e });
  // Rust, oil and shadow: darker further down.
  b.shade((at, normal) => (0.35 + 0.65 * Math.max(0, Math.min(1, (at.y - 0.6) / 0.42))) * (0.62 + 0.28 * normal.y));
  const engine = new Mesh(b.build(), daylight.paint({ map: SHEET, gloss: true }));
  truck.add(engine);
  return engine;
}
