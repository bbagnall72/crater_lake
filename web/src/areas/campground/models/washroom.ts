import { Color } from 'three';
import { beam, bounced, cover, disc, DOOR_CIRCLE, footing, gaps, GREEN, LOG_TINT, newSheet, part, plate, pole, ridgeCap, roofBlock, slope, stick, wallOf } from './buildings';
import type { Builder } from '../../../engine/build';
import type { V3 } from '../../../engine/shapes';
import type { Block, Model, Models } from './model';

export const FLOOR = 0.12;
export const CEILING = 2.45;
export const WALL = 0.18;
export const FRONT = 1.75;

/** The washrooms: logs and a green roof like the office, a door for each. */
export function washroom(): Model {
  const b = newSheet();
  const [hx, hz, foot, eave, ridge, pitch] = [2.25, FRONT, FLOOR, 2.64, 3.75, 0.55];
  const walls = [0, 1, 2, 3].map((i) => wallOf(i, [hx, hz]));
  const doors = [-1.2, 1.2].map((x) => ({ from: x + hx - 0.465, to: x + hx + 0.465, low: FLOOR, high: 2.16 }));
  const window = { from: 0.73, to: 1.27, low: 1.92, high: 2.28 };
  const blocks: Block[] = [
    { box: [4.5, FLOOR, 3.5], at: [0, FLOOR / 2, 0] },
    { box: [4.5, 0.09, 3.5], at: [0, CEILING + 0.045, 0] },
    { box: [WALL, CEILING - FLOOR, 3.5 - WALL * 2], at: [0, (CEILING + FLOOR) / 2, 0] },
  ];
  walls.forEach((w, i) => {
    const holes = i === 0 ? doors : i % 2 ? [window] : [];
    const rows = [...new Set([FLOOR, eave, ...holes.flatMap((h) => [h.low, h.high])])].sort((a, b) => a - b);
    for (let j = 1; j < rows.length; j++) {
      const [lo, hi] = rows.slice(j - 1, j + 1);
      for (const [a, z] of gaps(0, w.long, lo, hi, holes)) blocks.push({
        box: w.size(z - a, hi - lo, WALL), at: w.at((z + a) / 2, (lo + hi) / 2, -WALL / 2),
      });
    }
    cover(b, 'logs', w.long, foot, eave, (a, y) => w.at(a, y, 0), { color: LOG_TINT, shift: i * 2.1, cell: 0.75, holes });
    if (i % 2) cover(b, 'logs', w.long, eave, ridge - 0.05, (a, y) => w.at(a, y, 0), { color: LOG_TINT, narrow: (y) => { const half = Math.max(0.02, Math.min(hz, (ridge - 0.04 - y) / pitch)); return [hz - half, hz + half]; } });
    footing(b, w, foot + 0.02, 0.03);
  });
  for (const x of [-hx, hx]) for (const z of [-hz, hz]) pole(b, [x * 0.99, 0.02, z * 0.99], [x * 0.99, eave, z * 0.99], 0.11, { color: 0xb98754, sides: 7 });
  const [out, end] = [hx + 0.35, hz + 0.45];
  const low = ridge - end * pitch;
  const wood = 0xb07e4c;
  for (const s of [-1, 1]) {
    slope(b, 'tin', [[-s * out, low, s * end], [s * out, low, s * end], [-s * out, ridge, 0]], { color: GREEN, gloss: 0.12 });
    slope(b, 'plank', [[s * out, low - 0.06, s * end], [-s * out, low - 0.06, s * end], [s * out, ridge - 0.06, 0]], { color: wood, cell: 1.8 });
    beam(b, [out * 2, 0.13, 0.03], [0, low - 0.063, s * (end - 0.012)], { color: wood });
    for (const x of [-out, out]) beam(b, [0.035, 0.15, Math.hypot(end, ridge - low)], [x, (ridge + low) / 2 - 0.08, (s * end) / 2], { color: wood, turn: [(s * Math.atan(pitch) * 180) / Math.PI, 0, 0] });
  }
  ridgeCap(b, 'x', out, [ridge, 0], pitch, 0x38634f);
  const front = walls[0];
  for (const { from, to } of doors) {
    for (const a of [from - 0.034, to + 0.034]) beam(b, [0.069, 2.08, 0.22], front.at(a, 1.16, -0.078), { color: 0x694326 });
    beam(b, [to - from + 0.11, 0.065, 0.22], front.at((from + to) / 2, 2.177, -0.078), { color: 0x694326 });
  }
  for (const i of [1, 3]) {
    const w = walls[i];
    const a = (window.from + window.to) / 2;
    b.box(w.size(0.61, 0.43, 0.20), w.at(a, 2.10, -0.085), { color: 0x825b3b });
    b.box(w.size(0.49, 0.31, 0.21), w.at(a, 2.10, -0.085), { color: 0xb5c5be, gloss: 0.28 });
    blocks.push({ box: w.size(0.54, 0.36, 0.08), at: w.at(a, 2.10, -0.09) });
  }
  pole(b, [-1.2, ridge - 0.6, -0.7], [-1.2, ridge + 0.25, -0.7], 0.05, { color: 0xb6b8b8, strip: null, sides: 7, gloss: 0.3 });
  pole(b, [1.2, ridge - 0.6, -0.7], [1.2, ridge + 0.25, -0.7], 0.05, { color: 0xb6b8b8, strip: null, sides: 7, gloss: 0.3 });
  // Lamp over the signs, a slab to stand on, a bin.
  b.box([0.3, 0.1, 0.12], front.at(hx, 2.32, 0.06), { color: 0xe9e2cc });
  for (let i = 0; i < 4; i++) {
    const [w, z] = [hx / 2 + 0.05, hz + 0.6];
    b.box([w, 0.1, 1.15], [(i - 1.5) * w, 0.05, z], { color: 0xb9b6ae, uv: (p, n) => part('concrete')(0.5 + (p.x / w) * (i % 2 ? 0.96 : -0.96), n.y > 0.5 ? 0.5 + p.z * 0.8 : 0.5 + p.y) });
  }
  pole(b, [hx - 0.1, 0.1, hz + 0.32], [hx - 0.1, 0.85, hz + 0.32], 0.2, { color: 0x4d6e58, strip: null, sides: 10, gloss: 0.15 });
  disc(b, null, 0.2, [hx - 0.1, 0.85, hz + 0.32], 'up', { color: 0x222826, sides: 10 });
  bounced(b, (_, n, light) => light.add(n.z > 0.5 ? new Color(0.14, 0.125, 0.1) : new Color(0.05, 0.045, 0.04)));
  return {
    looks: { buildings: b },
    blocks: [
      ...blocks,
      roofBlock('x', out * 2 - 0.02, 0, [end, low], [0, ridge]), roofBlock('x', out * 2 - 0.02, 0, [-end, low], [0, ridge]),
      { box: [hx * 2 + 0.18, 0.10, 1.20], at: [0, 0.05, hz + 0.575] }, { box: [0.28, 0.8, 0.28], at: [hx - 0.1, 0.42, hz + 0.32] },
    ],
  };
}

export const MODELS = { washroom } satisfies Models;

export const CERAMIC = 0xf2f0e7;
export const CHROME = 0xb5c6cb;
const BLUE = 0x81aaa4;
const GROUT = 0xbac4bc;

export const WASHROOM_KNOBS: [V3, V3] = [-0.074, 0.074].map((z): V3 =>
  [0.9 * DOOR_CIRCLE[0], 2.02 * DOOR_CIRCLE[1], z]) as [V3, V3];

export function entrance(women: boolean): Model {
  const b = newSheet();
  b.box([0.9, 2.02, 0.058], [0.45, 1.01, 0], { color: 0x52745f });
  for (const side of [0, 2]) {
    const w = wallOf(side, [0.45, 0.03], 0);
    const face = { ...w, at: (a: number, y: number, out: number): V3 => {
      const [x, h, z] = w.at(a, y, out);
      return [x + 0.45, h, z];
    } };
    stick(b, face, 'door', [0, 0.9], [0, 2.02], 0.001, { color: 0x6f9a80, uvAt: (u, v) => part('door')(side ? 1 - u : u, v) });
    beam(b, [0.72, 0.86, 0.018], [0.45, 1.45, side ? -0.040 : 0.040], { color: 0x7ea78e });
    plate(b, face, women ? 'woman' : 'man', [0.325, 0.575], [1.29, 1.65], 0.021, { deep: 0.009, back: 0x4a2f1e });
    const [x, y, z] = WASHROOM_KNOBS[side ? 0 : 1];
    pole(b, [x, y, Math.sign(z) * 0.029], [x, y, z], 0.014, { color: CHROME, strip: null, gloss: 0.55 });
    b.ball(0.029, [x, y, z], { color: CHROME, sides: 10, gloss: 0.55 });
  }
  return { looks: { buildings: bounced(b, (_, __, light) => light.addScalar(0.17)) }, blocks: [] };
}

export function lining(b: Builder, women: boolean) {
  const [left, right] = women ? [-2.07, -0.09] : [0.09, 2.07];
  const middle = (left + right) / 2;
  const wall = (x: number, z: number, long: number, side: boolean, low: number, high: number, color: number) => {
    const sign = side ? Math.sign(middle - x) : -Math.sign(z);
    const a = long / 2 * sign * (side ? -1 : 1);
    const ends = (t: number, y: number): V3 => side ? [x + 0.007 * sign, y, z + a * t] : [x + a * t, y, z + 0.007 * sign];
    b.quad([ends(-1, low), ends(1, low), ends(1, high), ends(-1, high)], {
      color, cells: [Math.ceil(long / 0.48), Math.ceil((high - low) / 0.48)],
    });
  };
  const paint = (x: number, z: number, long: number, side: boolean) => {
    wall(x, z, long, side, FLOOR, 1.12, women ? CERAMIC : 0x879589);
    wall(x, z, long, side, 1.12, 1.32, women ? BLUE : 0xbfbeb0);
    wall(x, z, long, side, 1.32, CEILING, women ? 0xeae5d8 : 0xd2cdbf);
    if (!women) return;
    const groutX = x + (side ? (x < middle ? 0.002 : -0.002) : 0);
    const groutZ = z + (side ? 0 : (z < 0 ? 0.002 : -0.002));
    for (let y = 0.32; y < 1.32; y += 0.2) wall(groutX, groutZ, long, side, y - 0.0025, y + 0.0025, GROUT);
    for (let d = 0.2; d < long - 0.03; d += 0.2) wall(groutX + (side ? 0 : d - long / 2), groutZ + (side ? d - long / 2 : 0), 0.005, side, FLOOR, 1.32, GROUT);
  };
  paint(middle, -1.577, 1.98, false);
  paint(women ? -0.09 : 0.09, 0, 3.14, true);
  const outer = women ? left : right;
  const windowZ = women ? -0.75 : 0.75;
  paint(outer, (-1.57 + windowZ - 0.31) / 2, windowZ + 1.26, true);
  paint(outer, (1.57 + windowZ + 0.31) / 2, 1.26 - windowZ, true);
  wall(outer, windowZ, 0.62, true, FLOOR, 1.89, women ? CERAMIC : 0x879589);
  wall(outer, windowZ, 0.62, true, 2.31, CEILING, 0xd2cdbf);
  b.box([0.028, 0.42, 0.61], [outer, 2.10, windowZ], { color: 0x795e49 });
  b.box([0.017, 0.31, 0.49], [outer + (women ? 0.018 : -0.018), 2.10, windowZ], { color: 0xc8d5cf, gloss: 0.18 });
  const door = women ? -1.2 : 1.2;
  for (const [a, z] of [[left, door - 0.465], [door + 0.465, right]]) paint((a + z) / 2, 1.577, z - a, false);
  wall(middle, 1.577, 1.98, false, 2.16, CEILING, 0xd2cdbf);
  b.quad([[left, CEILING, -1.57], [right, CEILING, -1.57], [right, CEILING, 1.57], [left, CEILING, 1.57]],
    { color: 0xe1ded1, cells: [8, 12] });
  b.quad([[left, FLOOR + 0.0005, 1.57], [right, FLOOR + 0.0005, 1.57], [right, FLOOR + 0.0005, -1.57], [left, FLOOR + 0.0005, -1.57]], {
    color: women ? 0xaab8ad : 0xb9b6ae, cells: [8, 11],
    ...(women ? {} : { uvAt: part('concrete') }),
  });
  if (women) {
    const line = (l: number, r: number, near: number, far: number) => {
      const y = FLOOR + 0.002;
      b.quad([[l, y, near], [r, y, near], [r, y, far], [l, y, far]], {
        color: 0x879589, cells: [Math.ceil((r - l) / 0.48), Math.ceil((near - far) / 0.48)],
      });
    };
    for (let x = left + 0.22; x < right; x += 0.22) line(x - 0.0025, x + 0.0025, 1.57, -1.57);
    for (let z = -1.35; z < 1.57; z += 0.22) line(left, right, z + 0.0025, z - 0.0025);
  } else {
    disc(b, null, 0.079, [1.24, FLOOR + 0.004, 0.45], 'up', { color: 0x777e7c, sides: 12 });
    for (let i = -2; i <= 2; i++) b.box([0.085, 0.002, 0.005], [1.24, FLOOR + 0.005, 0.45 + i * 0.019], { color: 0x353d3c });
  }
}

export function partition(b: Builder, wide: number, at: V3, side: boolean, women: boolean) {
  const [x, y, z] = at;
  const color = women ? 0x8eaeaa : 0x707d70;
  b.box(side ? [0.034, 1.65, wide] : [wide, 1.65, 0.034], at, { color });
  b.box(side ? [0.044, 0.028, wide] : [wide, 0.028, 0.044], [x, y + 0.825, z], { color: CHROME, gloss: 0.25 });
}

export function bowl(b: Builder, at: V3, radius: number, length: number, height: number, color = CERAMIC) {
  b.lathe([[0, -height], [0.55, -height], [0.84, -height * 0.74], [1, -0.03], [1, 0], [0.88, 0], [0.79, -0.035], [0.58, -height * 0.8], [0, -height * 0.84]],
    at, { sides: 16, scale: [radius, 1, length], color, gloss: 0.19 });
}

export function toiletBody(b: Builder, [x, , z]: V3) {
  b.lathe([[0, 0], [0.15, 0], [0.15, 0.04], [0.11, 0.17], [0.145, 0.28]], [x, FLOOR, z + 0.26], { sides: 12, color: CERAMIC });
  b.box([0.39, 0.35, 0.18], [x, FLOOR + 0.49, z + 0.09], { color: CERAMIC, gloss: 0.15 });
  b.box([0.41, 0.027, 0.20], [x, FLOOR + 0.67, z + 0.09], { color: CERAMIC });
  bowl(b, [x, FLOOR + 0.41, z + 0.34], 0.186, 0.23, 0.19);
  b.lathe([[0.147, -0.003], [0.182, -0.003], [0.183, 0.017], [0.146, 0.017]], [x, FLOOR + 0.413, z + 0.34], { sides: 16, scale: [1, 1, 1.22], color: 0xe4e2d8 });
}

export function basin(b: Builder, [x, , z]: V3, turn: number, women: boolean) {
  const at = (along: number, y: number, out: number): V3 => [x + out * Math.sign(turn), y, z - along * Math.sign(turn)];
  const shape = (wide: number, high: number, deep: number): V3 => [deep, high, wide];
  if (women) {
    b.box(shape(0.77, 0.61, 0.445), at(0, FLOOR + 0.305, 0.20), { color: 0x825638 });
    for (const a of [-0.19, 0.19]) {
      b.box(shape(0.34, 0.53, 0.026), at(a, FLOOR + 0.36, 0.429), { color: 0xa67750 });
      b.box(shape(0.075, 0.015, 0.023), at(a, FLOOR + 0.62, 0.45), { color: 0x543b2b });
    }
    b.box(shape(0.77, 0.125, 0.025), at(0, 0.793, 0.438), { color: 0x825638 });
    for (const a of [-0.369, 0.369]) b.box(shape(0.026, 0.125, 0.445), at(a, 0.793, 0.20), { color: 0x825638 });
    // A rectangular top with an oval cutout beneath the porcelain rim.
    const corner = Math.atan2(0.235, 0.405);
    const angles = [corner, Math.PI - corner, Math.PI + corner, 2 * Math.PI - corner, 2 * Math.PI + corner];
    for (let i = 0; i < 4; i++) {
      b.surface(5, 1, (u, v) => {
        const theta = angles[i] + u * (angles[i + 1] - angles[i]);
        const [a, d] = [Math.cos(theta), Math.sin(theta)];
        const edge = Math.min(0.405 / Math.abs(a), 0.235 / Math.abs(d));
        return at(a * (0.175 * (1 - v) + edge * v), 0.886, 0.225 + d * (0.181 * (1 - v) + edge * v));
      }, { color: 0xa7805d });
    }
    for (const d of [-0.01, 0.46]) b.box(shape(0.81, 0.039, 0.014), at(0, 0.866, d), { color: 0x9f7653 });
    for (const a of [-0.402, 0.402]) b.box(shape(0.014, 0.039, 0.47), at(a, 0.866, 0.225), { color: 0x9f7653 });
  } else {
    b.rod(0.064, 0.34, at(0, 0.57, 0.21), { color: CERAMIC, top: 0.09, sides: 9 });
  }
  bowl(b, at(0, 0.9, women ? 0.225 : 0.24), women ? 0.19 : 0.235, 0.18, 0.119);
  const mirror = (radius: number, out: number, color: number) => {
    if (women) b.rod(radius, 0.017, at(0, 1.47, out), { turn: [0, 0, 90], scale: [1.33, 1, 1], sides: 24, color, gloss: out > 0.03 ? 0.38 : 0.08 });
    else b.box(shape(radius * 2, radius * 2.4, 0.018), at(0, 1.46, out), { color, gloss: 0.25 });
  };
  mirror(0.265, 0.026, women ? 0x99633b : 0x555e57);
  mirror(0.238, 0.037, 0xa3b5b7);
  pole(b, at(0, 0.9, 0.078), at(0, 1.035, 0.078), 0.018, { color: CHROME, strip: null, gloss: 0.6 });
  pole(b, at(0, 1.035, 0.078), at(0, 1.035, 0.22), 0.016, { color: CHROME, strip: null, gloss: 0.6 });
  pole(b, at(0, 1.035, 0.22), at(0, 1.006, 0.22), 0.016, { color: CHROME, strip: null, gloss: 0.6 });
  return at;
}

export function urinalBody(b: Builder, [x, , z]: V3) {
  // A continuous shell, from the wall flange over the rounded rim and into the bowl.
  const rings = [0.91, 1, 0.99, 0.93, 0.86, 0.57, 0.27, 0.01];
  b.surface(24, rings.length - 1, (u, v) => {
    const a = u * Math.PI * 2;
    const h = Math.cos(a);
    const across = Math.sin(a);
    const row = v * (rings.length - 1);
    const then = Math.min(rings.length - 2, Math.floor(row));
    const f = row - then;
    const point = (i: number) => {
      const r = rings[i];
      const rim = 0.089 + 0.241 * Math.max(0, -h) ** 1.8 + 0.054 * across ** 2;
      const depth = [0.005, rim - 0.018, rim, rim - 0.003, rim - 0.022, 0.067 + 0.089 * Math.max(0, -h), 0.058, 0.051][i];
      const low = [0.42, 0.45, 0.58, 0.58, 0.55, 0.47, 0.49, 0.52][i];
      const height = 0.65 + (h > 0 ? 0.36 : 0.65 - low) * h * r;
      return [x + depth, FLOOR + height, z + 0.18 * across * r * (0.91 + 0.09 * h)] as V3;
    };
    const from = point(then), to = point(then + 1);
    return [from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, from[2] + (to[2] - from[2]) * f];
  }, { color: CERAMIC, gloss: 0.27 });
  b.rod(0.032, 0.009, [x + 0.149, FLOOR + 0.553, z], { color: CHROME, sides: 10, gloss: 0.48 });
  for (let i = -2; i <= 2; i++) b.box([0.036, 0.003, 0.003], [x + 0.149, FLOOR + 0.559, z + i * 0.009], { color: 0x455356 });
  pole(b, [x + 0.08, 1.13, z], [x + 0.08, 1.37, z], 0.018, { color: CHROME, strip: null, gloss: 0.68 });
  b.rod(0.038, 0.067, [x + 0.08, 1.31, z], { color: CHROME, sides: 10, gloss: 0.65 });
  b.rod(0.041, 0.012, [x + 0.08, 1.35, z], { color: CHROME, sides: 10, gloss: 0.65 });
}

export function toiletries(b: Builder, women: boolean) {
  if (!women) {
    b.box([0.15, 0.29, 0.28], [1.99, 1.35, 0.02], { color: 0x656c63 });
    b.box([0.153, 0.015, 0.21], [1.988, 1.227, 0.02], { color: 0x343b36 });
    b.box([0.10, 0.045, 0.13], [1.97, 1.206, 0.02], { color: 0xe3e0d5 });
    b.lathe([[0, 0], [0.13, 0], [0.155, 0.35], [0.15, 0.35], [0.126, 0.05], [0, 0.05]], [1.87, FLOOR, 1.34], { color: 0x596361, sides: 10 });
    return;
  }
  b.lathe([[0, 0], [0.049, 0], [0.059, 0.08], [0.026, 0.13], [0.028, 0.18], [0.019, 0.18], [0.019, 0.135]], [-1.78, 0.886, 1.09], { color: 0x588a80, gloss: 0.24, sides: 10 });
  for (let i = 0; i < 5; i++) {
    const at: V3 = [-1.78 + Math.sin(i * 2.4) * 0.063, 1.125 + (i % 3) * 0.038, 1.09 + Math.cos(i * 2.4) * 0.064];
    pole(b, [-1.78, 1.02, 1.09], at, 0.004, { color: 0x537947, strip: null, sides: 4 });
    for (let j = 0; j < 5; j++) b.ball(0.012, [at[0] + 0.015 * Math.sin(j * 1.257), at[1], at[2] + 0.015 * Math.cos(j * 1.257)], { color: i % 2 ? 0xe7e1b2 : 0xc49acb, sides: 5 });
    b.ball(0.009, at, { color: 0xdbac49, sides: 5 });
  }
  loon(b);
}

function loon(b: Builder) {
  const [x, y, z] = [-0.103, 1.55, 0.57];
  b.box([0.028, 0.355, 0.46], [x, y, z], { color: 0x795337 });
  b.box([0.03, 0.31, 0.41], [x - 0.004, y, z], { color: 0xeee4c9 });
  b.box([0.032, 0.25, 0.35], [x - 0.008, y, z], { color: 0x7faaa9 });
  for (let i = 0; i < 5; i++) b.box([0.001, 0.004, 0.10 + i * 0.046], [x - 0.025, y - 0.02 - i * 0.019, z + (i % 2) * 0.014], { color: 0xa6c2bd });
  const oval = (a: number, h: number, u: number, v: number, color: number) =>
    b.rod(1, 0.001, [x - 0.027 - a * 0.003, y + h, z + u], { turn: [0, 0, 90], scale: [v, 1, a], sides: 12, color });
  oval(0.11, -0.032, -0.015, 0.032, 0x263539);
  oval(0.023, 0.012, 0.049, 0.052, 0x263539);
  oval(0.031, 0.052, 0.064, 0.026, 0x263539);
  b.box([0.001, 0.009, 0.037], [x - 0.029, y + 0.054, z + 0.105], { color: 0x323e42 });
  for (let i = 0; i < 8; i++) b.box([0.002, 0.005, 0.008], [x - 0.03, y - 0.015 - (i % 2) * 0.012, z - 0.077 + i * 0.013], { color: 0xd6dace });
  b.box([0.002, 0.005, 0.005], [x - 0.03, y + 0.056, z + 0.070], { color: 0xcb644b });
}

export const washroomBulb = (women: boolean): V3 => [women ? -1.08 : 1.08, CEILING - (women ? 0.07 : 0.065), 0.15];

export function ceilingLamp(b: Builder, women: boolean) {
  const [x] = washroomBulb(women);
  if (women) {
    b.rod(0.18, 0.035, [x, CEILING - 0.018, 0.15], { color: 0x8f7754, sides: 14 });
    b.lathe([[0, 0], [0.11, 0.007], [0.155, 0.035], [0.17, 0.085]], [x, CEILING - 0.12, 0.15], { color: 0xffeed3, gloss: 0.26, sides: 16 });
  } else {
    b.box([0.12, 0.044, 0.85], [x, CEILING - 0.022, 0.15], { color: 0x8f938b });
    pole(b, [x, CEILING - 0.065, -0.23], [x, CEILING - 0.065, 0.53], 0.022, { color: 0xecf4e8, strip: null });
  }
}
