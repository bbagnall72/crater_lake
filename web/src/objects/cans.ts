import { Shape, Vector3 } from 'three';
import type { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { along, draw, extrude, slide, threeWays } from './sheet';

const BRASS = 0x8f7138;
const RED = 0x8e231c;

/** A squat red oil can, 14 cm high to the tip of its spout. It stands on 0 and its spout points along x. */
export function drawOilCan(): Builder {
  const step = 0.05 / 58; // metres for each point of the picture
  const at = (x: number, y: number, z = 0): V3 => [(x - 102) * step, (172 - y) * step, z];
  const b = draw();
  b.lathe(([[0, 0], [0, 57], [3, 59], [44, 57], [47, 59], [51, 57], [66, 52], [78, 43], [87, 33], [89, 33], [108, 33], [110, 30]] as [number, number][]).map(([y, r]) => [r * step, y * step]), [0, 0, 0], { sides: 18, gloss: 0.25 });
  b.project(slide('oil', (p) => (102 + (p.x / step) * 0.88) / 280, (p) => 1 - p.y / step / 172));
  b.rod(0.027, 0.006, [0, 110 * step, 0], { sides: 14, color: BRASS, gloss: 0.4 });
  b.pipe([at(112, 62), at(130, 52), at(160, 38), at(205, 24), at(255, 10), at(264, 8)], 0.0052, { sides: 7, color: BRASS, gloss: 0.4 });
  b.pipe([at(262, 8.5), at(280, 7)], 0.0068, { sides: 7, color: BRASS, gloss: 0.4 });
  b.rod(0.012, 0.012, at(112, 60), { turn: [0, 0, -60], sides: 8, color: BRASS, gloss: 0.4 });
  // The strap to hold it by, and the lever for the thumb.
  for (const z of [-0.004, 0, 0.004]) b.pipe([at(60, 150, z), at(38, 152, z), at(20, 132, z), at(6, 100, z), at(7, 70, z), at(20, 58, z), at(34, 64, z), at(42, 104, z)], 0.0028, { sides: 5, color: RED });
  for (const z of [-0.004, 0.004]) b.pipe([at(98, 44, z), at(78, 46, z), at(62, 40, z), at(44, 26, z), at(32, 32, z)], 0.0036, { sides: 5, color: 0x77777a, gloss: 0.4 });
  return b;
}

/** A red gasoline can, 37 cm wide and 29 cm high with its handle. It stands on 0 and its front looks along z. */
export function drawGasCan(): Builder {
  const [wide, tall, deep] = [0.368, 0.212, 0.262];
  const step = wide / 262;
  const b = draw();
  const r = 0.045;
  const [x, z] = [wide / 2 - r, deep / 2 - r];
  const outline = new Shape();
  outline.absarc(x, z, r, 0, Math.PI / 2).absarc(-x, z, r, Math.PI / 2, Math.PI).absarc(-x, -z, r, Math.PI, Math.PI * 1.5).absarc(x, -z, r, Math.PI * 1.5, Math.PI * 2);
  const up = new Vector3(0, 1, 0);
  b.add(along(extrude(outline, tall, 0.012), new Vector3(1, 0, 0), new Vector3(0, 0, -1), up), { at: [0, tall / 2, 0], gloss: 0.3 });
  // Rims at the top and the bottom.
  const ring = (y: number) => {
    const points = [...Array(29)].map((_, i): V3 => { const p = outline.getPointAt((i % 28) / 28); return [p.x * 1.006, y, -p.y * 1.008]; });
    b.pipe(points, 0.005, { sides: 5, gloss: 0.3, color: 0xa3352a });
  };
  // The body is not the whole picture: the handle and the spout stand out above it.
  const v = (part: number) => (p: Vector3) => 1 - Math.max(0.03, Math.min(0.985, p.y / tall)) * part;
  b.project(threeWays(
    slide('gas_side', (p) => (105 - (p.z / (step * 1.222)) * 0.92) / 180, v(0.715)),
    slide('gas_top', (p) => (102 + p.x / (step * 1.31)) / 200, (p) => (78 + p.z / (step * 1.31)) / 174),
    slide('gas_front', (p) => (133 + (p.x / step) * 0.96) / 264, v(0.755)),
  ));
  ring(0.012);
  ring(tall - 0.022);
  for (const dz of [-0.007, 0, 0.007]) b.pipe([[-0.082, tall, dz], [-0.072, tall + 0.042, dz], [-0.05, tall + 0.058, dz], [0.05, tall + 0.058, dz], [0.072, tall + 0.042, dz], [0.082, tall, dz]], 0.0045, { sides: 5, color: 0x74201a });
  b.rod(0.018, 0.018, [-0.125, tall + 0.008, -0.075], { sides: 8, color: BRASS, gloss: 0.4 }).box([0.036, 0.012, 0.007], [-0.125, tall + 0.022, -0.075], { turn: [0, 40, 0], color: BRASS });
  b.rod(0.027, 0.016, [0.118, tall + 0.007, -0.07], { sides: 12, color: BRASS, gloss: 0.4 });
  // The bendy spout, and the collar it is screwed to.
  b.rod(0.027, 0.02, [0.112, tall + 0.008, 0.06], { sides: 8, color: BRASS, gloss: 0.4 });
  const hose: V3[] = [];
  for (let i = 0; i <= 26; i++) {
    const a = Math.min(1, i / 17) * Math.PI;
    hose.push([0.112 + i * 0.0007, tall + 0.02 + Math.sin(a) * 0.05 - Math.max(0, i - 17) * 0.013, 0.06 + (1 - Math.cos(a)) * 0.0445]);
  }
  b.pipe(hose, 0.0125, { sides: 7, color: 0x8b8a83, gloss: 0.35 });
  for (let i = 1; i < 26; i += 2) b.pipe([hose[i], hose[i + 1]].map((p, k) => p.map((n, j) => (k ? hose[i][j] + (n - hose[i][j]) * 0.6 : n)) as V3), 0.0145, { sides: 7, color: 0xa3a299, gloss: 0.35 });
  return b;
}
