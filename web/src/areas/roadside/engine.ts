import { Mesh, type Object3D, type Vector3 } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { draw, OBJECTS, PLAIN as SMOOTH, ROUGH, slide, spot } from '../../objects/sheet';
import { drawBattery, drawWasher } from '../../objects/truckParts';
import { onSheet, PLAIN, SHEET, STEEL } from '../../objects/truckSheet';

const RUBBER = 0x202122;
const ALLOY = 0x9a9d9f;
/** The rim of the radiator's neck, and the tube of the dipstick (x and z). */
export const RADIATOR: V3 = [0.32, 1.119, -2.41];
export const DIPSTICK = [0.315, -1.895];
/** What these two stand on. */
const BATTERY: V3 = [0.56, 0.85, -1.66];
export const WASHER: V3 = [-0.6, 0.87, -2.2];

/** What is under the hood. `top` is the height of the valve cover that the four plugs stand in, at these places. */
export function drawEngine(truck: Object3D, daylight: Daylight, top: number, plugs: V3[], [lx, ly, lz]: V3): Mesh {
  const b = new Builder(onSheet(PLAIN));
  const steel = onSheet(STEEL, 0.6);
  const [front, back] = [-2.44, -1.46];
  // The bay: floor, inner fenders and firewall.
  b.quad([[-0.78, 0.62, back], [0.78, 0.62, back], [0.78, 0.62, front], [-0.78, 0.62, front]].reverse() as [V3, V3, V3, V3], { color: 0x191a1b });
  b.quad([[-0.78, 0.62, front], [0.78, 0.62, front], [0.78, 0.62, back], [-0.78, 0.62, back]].reverse() as [V3, V3, V3, V3], { color: 0x191a1b });
  for (const x of [-0.75, 0.75]) b.box([0.01, 0.52, back + 2.33], [x, 0.84, (back - 2.33) / 2], { color: 0x5a1014 }); // from the headlamps back, and under the edge of the fenders
  b.box([1.56, 0.62, 0.01], [0, 0.89, back], { color: 0x2a2b2c });
  // Radiator, fan and belts.
  b.box([1.05, 0.42, 0.05], [0, 0.88, -2.41], { color: 0x2c2e30, uv: steel });
  for (let i = 0; i < 13; i++) b.box([1.0, 0.006, 0.012], [0, 0.71 + i * 0.027, -2.382], { color: 0x5a5d60 });
  b.box([1.08, 0.03, 0.08], [0, 1.1, -2.41], { color: 0x3a3c3e, uv: steel });
  // The neck that the cap goes on, with green coolant up to its rim.
  const [cx, cy, cz] = RADIATOR;
  b.lathe([[0.026, -0.02], [0.026, -0.002], [0.029, 0], [0.029, 0.003], [0.023, 0.003], [0.022, -0.004]], [cx, cy, cz], { sides: 20, color: ALLOY, gloss: 0.5 });
  b.rod(0.0225, 0.001, [cx, cy - 0.003, cz], { sides: 18, color: 0x2f7a26, gloss: 0.3 });
  for (const [x, y, r] of [[0.05, 0.74, 0.1], [-0.2, 0.84, 0.055], [0.25, 0.78, 0.05]]) b.rod(r, 0.04, [x, y, -2.355], { turn: [90, 0, 0], sides: 18, color: 0x707376, uv: steel });
  b.pipe([[0.05, 0.845, -2.355], [-0.2, 0.9, -2.355], [-0.255, 0.84, -2.355], [-0.04, 0.68, -2.355], [0.1, 0.66, -2.355], [0.29, 0.75, -2.355], [0.27, 0.83, -2.355], [0.05, 0.845, -2.355]], 0.012, { color: RUBBER });
  b.pipe([[0.4, 1.02, -2.36], [0.42, 1.03, -2.25], [0.38, 1.0, -2.1], [0.3, top - 0.1, -1.98]], 0.028, { sides: 8, color: RUBBER });
  // Battery with its two leads, the washer bottle and the brake cylinder.
  const [bx, by, bz] = BATTERY;
  b.box([0.29, 0.02, 0.17], [bx, by - 0.01, bz], { color: 0x2a2b2c }).box([0.25, by - 0.64, 0.13], [bx, (by + 0.6) / 2, bz], { color: 0x202122 });
  for (const [x, color] of [[bx + 0.102, 0xa02018], [bx - 0.102, 0x1d1d1d]]) {
    b.box([0.034, 0.012, 0.05], [x, by + 0.172, bz - 0.03], { color: 0xb0b0aa });
    b.pipe([[x, by + 0.178, bz - 0.01], [x - 0.02, by + 0.195, bz + 0.06], [x - 0.1, by + 0.15, bz + 0.15], [x - 0.2, by - 0.02, bz + 0.14]], 0.011, { color });
  }
  b.box([0.18, WASHER[1] - 0.62, 0.09], [WASHER[0], (WASHER[1] + 0.62) / 2, WASHER[2]], { color: 0x232425 });
  b.lathe([[0, 0], [0.11, 0], [0.12, 0.03], [0.09, 0.1], [0, 0.11]], [-0.48, 0.98, -1.47], { turn: [-90, 0, 0], color: 0x3a3c3e });
  b.box([0.07, 0.07, 0.13], [-0.48, 0.98, -1.64], { color: 0xb8b39e });
  // The secondary catch is pinned to a low bracket over the grille.
  const bracket = { color: 0x383736, gloss: 0.17 };
  b.box([0.19, 0.014, 0.055], [lx + 0.07, ly - 0.02, lz + 0.010], bracket);
  b.rod(0.015, 0.025, [lx, ly - 0.01, lz], { ...bracket, sides: 10 });
  for (const x of [lx - 0.012, lx + 0.144]) {
    b.rod(0.006, 0.005, [x, ly - 0.012, lz + 0.025], { ...bracket, color: 0x686968, sides: 6 });
  }
  // Rust, oil and shadow: darker further down.
  b.shade((at, normal) => (0.35 + 0.65 * Math.max(0, Math.min(1, (at.y - 0.6) / 0.42))) * (0.62 + 0.28 * normal.y));
  const bay = new Mesh(b.build(), daylight.paint({ map: SHEET, gloss: true }));
  const parts = drawV8(top, plugs);
  for (const [part, at] of [[drawBattery(), BATTERY], [drawWasher(), WASHER]] as const) parts.join(part.shade((p, n) => 0.62 + 0.8 * p.y + 0.2 * n.y), at, [0, 180, 0]);
  bay.add(new Mesh(parts.build(), daylight.paint({ map: OBJECTS, gloss: true })));
  truck.add(bay);
  return bay;
}

const [FRONT, BACK] = [-2.34, -1.55];
const LONG = BACK - FRONT;
const MIDDLE = (FRONT + BACK) / 2;
/** The shallow brackets under the covers and the fuel lines. */
const SUPPORTS: [V3, V3][] = [
  [[0.25, 0.025, LONG], [-0.61, 0.862, MIDDLE]],
  [[0.2, 0.025, LONG], [-0.31, 0.862, MIDDLE]],
  [[0.13, 0.025, LONG], [0.035, 0.867, MIDDLE]],
  [[0.19, 0.025, LONG], [0.34, 0.862, MIDDLE]],
];

/** The block, both covers and the stepped profile of the intake ribs. The socket moves the seated plug through the cover. */
export function blockEngine(area: Area, truck: Object3D, top: number) {
  const block = (box: V3, at: V3) => area.block({ parent: truck, box, at });
  for (const [size, at] of SUPPORTS) block(size, at);
  block([0.5, 0.3, LONG], [-0.12, top - 0.27, MIDDLE]);
  block([0.2, 0.065, LONG], [0.18, top - 0.0325, MIDDLE]);
  // Short treads follow the tilted cover and keep small round parts from rolling behind it.
  for (let i = 0; i < 5; i++) {
    const x = -0.54 + i * 0.035;
    const high = top - 0.05 + (x + 0.46) * 0.625;
    block([0.035, 0.08, LONG], [x, high - 0.04, MIDDLE]);
  }
  block([0.26, 0.13, 0.67], [-0.135, top - 0.035, -1.925]);
  block([0.18, 0.05, 0.67], [-0.135, top + 0.055, -1.925]);
  block([0.08, 0.02, 0.67], [-0.135, top + 0.09, -1.925]);
  block([0.13, 0.07, 0.11], [0.37, top + 0.02, FRONT + 0.02]);
  block([0.14, 0.09, 0.72], [0.32, top - 0.16, MIDDLE + 0.02]);
}

/** The V8 of the reference picture, seen mostly from above. The plugs stand in the cover of its right-hand row. */
export function drawV8(top: number, plugs: V3[]): Builder {
  const b = draw();
  const [front, back, long, middle] = [FRONT, BACK, LONG, MIDDLE];
  // From the picture of its right side, where the front of the engine is at the right: u along the engine, v downward.
  const u = (p: Vector3) => 0.06 + ((back - p.z) / long) * 0.78;
  const side = slide('engine_side', u, (p) => 0.42 + ((top - 0.06 - p.y) / 0.32) * 0.5);
  b.box([0.5, 0.3, long], [-0.12, top - 0.27, middle], { gloss: 0.15 });
  b.project((p, n) => (Math.abs(n.x) > 0.5 ? side(p, n) : ROUGH(p, n))).shade((_, n) => (Math.abs(n.x) > 0.5 ? 1 : 0.2));
  for (const [size, at] of SUPPORTS) b.box(size, at, { color: 0x292b2d, uv: SMOOTH });
  // The two black covers with their coils. The left one is tilted outward; the right one lies flat, for the plugs.
  const cover = (x: number, tilt: number, way: number) => {
    const part = draw();
    part.box([0.2, 0.055, long], [0, -0.0275, 0], { gloss: 0.3 }).box([0.225, 0.02, long + 0.03], [0, -0.055, 0], { color: 0x55585a });
    part.project((p, n) => {
      const along = 0.5 - (p.z / long) * 0.92;
      return n.y > 0.5 ? spot('engine_side', 0.14 + along * 0.66, 0.31 + way * p.x * 0.95) : Math.abs(n.x) > 0.5 && p.y > -0.05 ? spot('engine_side', 0.14 + along * 0.66, 0.4 - p.y * 0.4) : SMOOTH(p, n);
    });
    part.shade((p, n) => (n.y > 0.5 || Math.abs(n.x) > 0.5 ? 1 : 0.12));
    b.join(part, [x, top - (way < 0 ? 0.05 : 0), middle], [0, 0, tilt]);
  };
  cover(0.18, 0, 1);
  cover(-0.46, 32, -1);
  // The black manifold between them: seven ribs over a round trunk, and the throttle at the front.
  const [mx, my] = [-0.135, top - 0.05];
  b.surface(8, 1, (a, v) => [mx + Math.cos(Math.PI * a) * -0.13, my + Math.sin(Math.PI * a) * 0.095, back - 0.03 - v * (long - 0.12)], { color: 0x111214, gloss: 0.35, uv: SMOOTH });
  for (let i = 0; i < 7; i++) {
    const z = back - 0.07 - i * 0.1;
    b.pipe([...Array(8)].map((_, k): V3 => { const a = (k / 7) * Math.PI; return [mx + Math.cos(a) * 0.15, my - 0.005 + Math.sin(a) * 0.112, z]; }), 0.036, { sides: 7, color: 0x1b1c1f, gloss: 0.4, uv: SMOOTH });
  }
  b.rod(0.062, 0.07, [mx, my + 0.03, front + 0.03], { turn: [90, 0, 0], sides: 16, color: 0xa3a5a4, gloss: 0.45 });
  b.rod(0.048, 0.002, [mx, my + 0.03, front - 0.006], { turn: [90, 0, 0], sides: 16, color: 0x7a6a45, gloss: 0.5 });
  // Fuel lines and wires along both sides of it.
  for (const [x, y, color] of [[mx + 0.175, 0.0, 0x1a1a1b], [mx + 0.195, -0.015, 0x3a3a3c], [mx - 0.18, 0.005, 0x1a1a1b]] as const) b.pipe([[x, top + y, back - 0.02], [x + 0.01, top + y + 0.012, middle + 0.15], [x - 0.006, top + y + 0.006, middle - 0.12], [x, top + y, front + 0.06]], 0.009, { sides: 5, color, uv: SMOOTH });
  plugs.forEach(([x, , z]) => {
    b.rod(0.034, 0.016, [x, top + 0.006, z], { sides: 14, color: 0x8f9294, gloss: 0.4 });
    b.box([0.034, 0.028, 0.05], [x - 0.062, top + 0.012, z], { color: 0x1c1d1f, gloss: 0.25, uv: SMOOTH });
    b.pipe([[x - 0.05, top + 0.022, z], [x - 0.09, top + 0.035, z + 0.02], [mx + 0.18, top + 0.008, z + 0.03]], 0.006, { color: 0x4a1d17, uv: SMOOTH });
  });
  // The bronze exhaust below the right-hand cover: four pipes that run together at the back.
  for (const [, , z] of plugs) b.pipe([[0.24, top - 0.09, z], [0.32, top - 0.1, z + 0.02], [0.36, top - 0.17, z + 0.07], [0.345, top - 0.24, z + 0.12]], 0.027, { sides: 8, color: 0x7d6656, gloss: 0.3 });
  b.pipe([[0.345, top - 0.24, front + 0.12], [0.35, top - 0.25, middle], [0.345, top - 0.26, back - 0.06], [0.33, top - 0.36, back]], 0.034, { sides: 9, color: 0x745c4d, gloss: 0.3 });
  // The tube of the dipstick, the oil cap, and the alternator with its slots.
  b.pipe([[DIPSTICK[0] - 0.004, top - 0.32, DIPSTICK[1]], [DIPSTICK[0], top - 0.03, DIPSTICK[1]], [DIPSTICK[0], top + 0.018, DIPSTICK[1]]], 0.0065, { sides: 8, color: 0x6e7072, gloss: 0.4, uv: SMOOTH });
  b.rod(0.0085, 0.006, [DIPSTICK[0], top + 0.016, DIPSTICK[1]], { sides: 10, color: 0x8a8c8e, gloss: 0.4, uv: SMOOTH });
  b.rod(0.028, 0.022, [0.13, top + 0.012, front + 0.03], { sides: 10, color: 0x161718, gloss: 0.3, uv: SMOOTH });
  b.rod(0.075, 0.11, [0.37, top - 0.02, front + 0.02], { turn: [90, 0, 0], sides: 16, color: 0xa9abab, gloss: 0.4 });
  for (let i = 0; i < 10; i++) b.box([0.012, 0.004, 0.075], [0.37 + Math.sin(i * 0.4 - 1.8) * 0.075, top - 0.02 + Math.cos(i * 0.4 - 1.8) * 0.075, front + 0.02], { turn: [0, 0, -(i * 0.4 - 1.8) * 57.3], color: 0x1c1c1c, uv: SMOOTH });
  return b.shade((p, n) => (0.3 + 0.7 * Math.max(0, Math.min(1, (p.y - top + 0.34) / 0.36))) * (0.66 + 0.28 * n.y + 0.1 * n.x));
}
