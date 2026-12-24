import { Shape, Vector2, Vector3 } from 'three';
import type { Builder } from '../../engine/build';
import type { V3 } from '../../engine/shapes';
import { along, draw, extrude, grain, PLAIN, slide, threeWays } from '../../objects/sheet';

const BRASS = 0x8f7138;
const RED = 0x8e231c;

/** A squat red oil can, 14 cm high to the tip of its spout. It stands on 0 and its spout points along x. */
export function drawOilCan(): Builder {
  const step = 0.05 / 58; // metres for each point of the picture
  const at = (x: number, y: number, z = 0): V3 => [(x - 102) * step, (172 - y) * step, z];
  const b = draw();
  b.lathe(([[0, 57], [3, 59], [44, 57], [47, 59], [51, 57], [66, 52], [78, 43], [87, 33], [89, 33], [108, 33], [110, 30]] as [number, number][]).map(([y, r]) => [r * step, y * step]), [0, 0, 0], { sides: 18, gloss: 0.25 });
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

/** A bench vice, 34 cm long. It stands on 0; the handle is at +z and the anvil at -z. */
export function drawVise(): Builder {
  const long = 0.34;
  const step = long / 303;
  const high = 152 * step;
  const b = draw();
  const part = (points: [number, number][], thick: number, x = 0) => {
    const shape = new Shape(points.map(([px, py]) => new Vector2((151 - px) * -step, (148 - py) * step)));
    b.add(along(extrude(shape, thick, 0.004), new Vector3(0, 0, -1), new Vector3(0, 1, 0), new Vector3(1, 0, 0)), { at: [x, 0, 0] });
  };
  // From the picture of its side: the jaw that slides, the bar, the fixed jaw with the anvil, and the foot.
  part([[30, 63], [35, 23], [60, 5], [80, 5], [80, 60], [84, 78], [84, 96], [72, 108], [32, 106]], 0.075);
  part([[30, 65], [300, 65], [300, 102], [30, 102]], 0.045);
  part([[160, 5], [190, 18], [212, 40], [262, 42], [262, 86], [258, 114], [140, 122], [160, 100], [165, 61]], 0.08);
  part([[262, 42], [301, 44], [262, 70]], 0.05);
  for (const [from, to] of [[72, 95], [147, 167]]) part([[from, 4], [to, 4], [to, 27], [from, 30]], 0.104);
  b.project(threeWays(
    slide('vise_side', (p) => 0.5 - p.z / long, (p) => 1 - (p.y / step + 4) / 152),
    slide('vise_top', (p) => 0.5 - p.z / long, (p) => 0.5 + p.x / 0.176),
    slide('vise_front', (p) => 0.5 + p.x / 0.15, (p) => 1 - p.y / high),
  ));
  b.rod(0.066, 28 * step, [0, 14 * step, (151 - 200) * step], { sides: 18, color: 0x35444a });
  for (const x of [0.055, -0.055]) for (const z of [0.05, -0.05]) b.rod(0.02, 0.012, [x, 0.006, (151 - 200) * step + z], { sides: 10, color: 0x35444a }).rod(0.008, 0.012, [x, 0.016, (151 - 200) * step + z], { sides: 6, color: 0x5b5a58 });
  // The screw and the bar to turn it with.
  const y = 65 * step;
  b.rod(0.014, 0.04, [0, y, 0.15], { turn: [90, 0, 0], sides: 10, color: 0x6d6862, gloss: 0.3 });
  b.rod(0.0055, 0.15, [0, y - 0.01, 0.154], { sides: 7, color: 0x8a857d, gloss: 0.35 });
  for (const end of [-0.085, 0.065]) b.ball(0.0085, [0, y + end, 0.154], { sides: 8, color: 0x8a857d });
  return b;
}

/** A garden hose on its bracket, half a metre across. The wall is at x 0 and it is seen from -x. */
export function drawHose(): Builder {
  const step = 0.0024;
  const b = draw();
  const hose: V3[] = [];
  const loops = 6;
  for (let i = 0; i <= loops * 22; i++) {
    const a = -0.4 + (i / 22) * Math.PI * 2;
    const loop = i / 22;
    // It hangs from the bracket, so it is looser at the bottom.
    const r = 0.185 + 0.03 * Math.sin(loop * 2.4 + 0.6) + (Math.sin(a) < 0 ? -Math.sin(a) * 0.012 * Math.cos(loop * 3) : 0);
    hose.push([-0.028 - 0.026 * ((loop * 1.7) % 3.2), Math.sin(a) * r, Math.cos(a) * r]);
  }
  const last = hose[hose.length - 1];
  hose.push([last[0] - 0.03, -0.04, 0.215], [last[0] - 0.035, -0.17, 0.2]);
  b.pipe(hose, 0.0145, { sides: 6, gloss: 0.12, color: 0x17503c });
  for (const [y, z, turn] of [[-0.19, 0.195, 8], [0.05, 0.232, -12]] as const) b.rod(0.014, 0.05, [last[0] - 0.035, y, z], { turn: [turn, 0, 0], sides: 8, color: BRASS, gloss: 0.4 }).rod(0.018, 0.012, [last[0] - 0.035, y + 0.012, z], { turn: [turn, 0, 0], sides: 8, color: BRASS, gloss: 0.4 });
  // The bracket: a trough over which the hose hangs, with a plate at the wall and one in front.
  const from = b.corners;
  const arc = (inner: number, outer: number, x: number, x2: number, flip = false) => b.surface(16, 1, (u, v) => {
    const a = Math.PI * (0.1 + 0.8 * (flip ? 1 - u : u));
    const r = inner + (outer - inner) * v;
    return [x + (x2 - x) * v, Math.sin(a) * r, Math.cos(a) * r];
  });
  arc(0.115, 0.255, -0.115, -0.128, true);
  arc(0.255, 0.115, -0.126, -0.112, true);
  arc(0.12, 0.25, -0.006, -0.002, true);
  arc(0.125, 0.125, -0.004, -0.115);
  arc(0.12, 0.12, -0.115, -0.004);
  return b.project(slide('hose', (p) => (100 + p.z / step) / 200, (p) => (120 - p.y / step) / 226), from);
}

/** A light bulb in its brass socket, on a twisted cord of `cord` metres. The middle of the glass is at 0. */
export function drawSocket(cord: number): Builder {
  const step = 0.00064;
  const y = (row: number) => (345 - row) * step;
  const b = draw();
  b.lathe(([[252, 0], [251, 26], [247, 31], [225, 34], [216, 31], [210, 35], [162, 35], [158, 38], [145, 38], [135, 33], [125, 22], [118, 14], [100, 12], [95, 17], [72, 16], [68, 9], [66, 0]] as [number, number][]).map(([row, r]) => [r * step, y(row)]), [0, 0, 0], { sides: 14, gloss: 0.4 });
  b.project(slide('bulb', (p) => (43 + (p.x / step) * 0.94) / 130, (p) => (345 - p.y / step) / 385));
  for (const s of [0, Math.PI]) {
    const turns = Math.ceil(cord / 0.012);
    b.pipe([...Array(turns + 1)].map((_, i): V3 => { const a = s + i * 1.25; return [Math.cos(a) * 0.0026, y(70) + (i / turns) * cord, Math.sin(a) * 0.0026]; }), 0.003, { sides: 4, color: 0x4b3426, uv: PLAIN });
  }
  // The switch at the side, with its pull cord.
  b.rod(0.0045, 0.012, [0.03, y(178), 0], { turn: [0, 0, 90], sides: 6, color: BRASS });
  b.pipe([[0.036, y(178), 0], [0.045, y(182), 0], [0.052, y(200), 0], [0.056, y(260), 0], [0.058, y(340), 0]], 0.0013, { sides: 4, color: 0xb9a78a, uv: PLAIN });
  b.lathe([[0, -0.03], [0.006, -0.029], [0.0085, -0.022], [0.0065, -0.008], [0.003, 0]], [0.058, y(340), 0], { sides: 8, color: 0x7a4a2c, uv: grain('y') });
  return b;
}
/** Only the glass, seen from outside. */
export const BULB: [number, number][] = ([[394, 0], [388, 25], [372, 45], [350, 53], [325, 50], [300, 38], [275, 25], [250, 22]] as [number, number][]).map(([row, r]) => [r * 0.00064, (345 - row) * 0.00064]);

