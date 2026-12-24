import { Mesh, type Material, type Object3D } from 'three';
import { Builder } from '../../engine/build';
import { onSheet, PLAIN, STEEL } from '../../truckLook';

const GREEN = 0x5a6c4a;
const IRON = 0x4c4a47;

/** An old one-cylinder generator on skids: engine with fins and flywheel to the right, dynamo to the left, tank on top. */
export function drawGenerator(parent: Object3D, paint: Material) {
  const b = new Builder(onSheet(PLAIN));
  const steel = onSheet(STEEL, 0.45);
  for (const z of [-0.24, 0.24]) b.box([0.95, 0.06, 0.07], [0, 0.04, z], { color: 0x2e2a27, uv: steel });
  for (const x of [-0.4, 0.4]) b.box([0.05, 0.05, 0.55], [x, 0.09, 0], { color: 0x2e2a27, uv: steel });
  // Dynamo, with its cooling slots and terminal box.
  b.rod(0.19, 0.36, [-0.2, 0.32, 0], { turn: [0, 0, 90], sides: 20, color: GREEN, uv: steel });
  b.rod(0.2, 0.03, [-0.03, 0.32, 0], { turn: [0, 0, 90], sides: 20, color: 0x47563a, uv: steel }).rod(0.2, 0.03, [-0.37, 0.32, 0], { turn: [0, 0, 90], sides: 20, color: 0x47563a, uv: steel });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; b.box([0.006, 0.07, 0.022], [-0.387, 0.32 + Math.cos(a) * 0.12, Math.sin(a) * 0.12], { turn: [(a * 180) / Math.PI, 0, 0], color: 0x151412 }); }
  b.box([0.2, 0.1, 0.12], [-0.2, 0.55, 0.02], { color: 0x3b3a38, uv: steel });
  b.pipe([[-0.29, 0.55, 0.08], [-0.42, 0.5, 0.16], [-0.46, 0.25, 0.22], [-0.44, 0.02, 0.3]], 0.012, { color: 0x1c1b1a });
  // Crankcase, and the cylinder with its fins. The plug sits on the head at [0.26, 0.66, 0.2].
  b.box([0.34, 0.26, 0.34], [0.2, 0.26, 0], { color: GREEN, uv: steel });
  b.rod(0.115, 0.28, [0.26, 0.5, 0.17], { sides: 16, color: IRON, uv: steel });
  for (let i = 0; i < 6; i++) b.rod(0.15, 0.012, [0.26, 0.41 + i * 0.036, 0.17], { sides: 18, color: 0x5d5a55, uv: steel });
  b.rod(0.13, 0.035, [0.26, 0.622, 0.17], { sides: 18, color: 0x6b6862, uv: steel });
  b.rod(0.034, 0.018, [0.26, 0.642, 0.2], { sides: 6, color: 0x9a968d, uv: steel });
  for (const [x, z] of [[0.17, 0.1], [0.35, 0.1], [0.18, 0.26], [0.34, 0.26]]) b.rod(0.012, 0.02, [x, 0.645, z], { sides: 6, color: 0xa39d92 });
  b.pipe([[0.2, 0.67, 0.07], [0.1, 0.66, 0.0], [0.05, 0.5, 0.1], [0.06, 0.4, 0.17]], 0.009, { color: 0x7e2a1c });
  // Flywheel, exhaust, tank on its straps, and the crank handle.
  b.lathe([[0, -0.035], [0.05, -0.03], [0.06, -0.015], [0.17, -0.015], [0.18, -0.035], [0.21, -0.035], [0.215, 0.035], [0.18, 0.035], [0.17, 0.012], [0.05, 0.012], [0, 0.04]], [0.43, 0.3, 0], { turn: [0, 0, -90], sides: 26, color: 0x7d3f33, uv: steel });
  b.pipe([[0.26, 0.45, 0.02], [0.27, 0.46, -0.14], [0.27, 0.55, -0.22], [0.27, 0.72, -0.22]], 0.026, { sides: 8, color: 0x5b4032 });
  b.rod(0.055, 0.22, [0.27, 0.8, -0.22], { sides: 12, color: 0x62493b, uv: steel });
  b.rod(0.13, 0.42, [-0.14, 0.78, -0.06], { turn: [0, 0, 90], sides: 18, color: 0x7d3f33, uv: steel });
  b.rod(0.035, 0.035, [-0.2, 0.92, -0.06], { sides: 12, color: 0xb5b0a4 });
  for (const x of [-0.28, 0.0]) { b.rod(0.134, 0.025, [x, 0.78, -0.06], { turn: [0, 0, 90], sides: 18, color: 0x33302d }); b.box([0.03, 0.2, 0.03], [x, 0.6, -0.12], { color: 0x33302d }); }
  b.shade((at, normal) => 0.45 + 0.28 * normal.y + 0.3 * Math.min(1, at.y));
  parent.add(new Mesh(b.build(), paint));
}
