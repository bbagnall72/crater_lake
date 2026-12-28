import type { MeshLambertMaterial } from 'three';
import places from '../art/store.json';
import sheet from '../art/store.webp?url';
import { loadPictures } from '../engine/art';
import { Builder, type Uv } from '../engine/build';
import { litPaint } from '../engine/paint';
import { curve } from './truckInside';

/** Goods, a cash register, a desk bell and bins after Brian's pictures (docs/art_reference/03.*). tools/art/store.py makes the sheet. */
export const { sheet: STORE } = await loadPictures({ sheet });
/** For what lamps and the flashlight have to reach. */
export const storePaint = (gloss = 0.16): MeshLambertMaterial => litPaint(STORE, gloss);

type View = keyof typeof places;
const inside = (n: number) => Math.max(0.004, Math.min(0.996, n));
/** A place on one of the pictures: u goes right and v goes down, both from 0 to 1. */
export const onStore = (view: View, u: number, v: number): [number, number] => {
  const [x, y, w, h] = places[view];
  return [x + inside(u) * w, y + inside(v) * h];
};
/** Only the colour shows. */
export const PLAIN: Uv = () => onStore('white', 0.5, 0.5);
export const newStore = () => new Builder(PLAIN);

// ---- Food. The middle of each is at 0 and its front looks along z. ----

/** Something turned or oval: rows of [height from the top, half its width, half its depth], from low to high, in parts of `high`. */
function vessel(rows: [number, number, number][], high: number, views: { front: View; rear: View; side?: View }, { sides = 9, gloss = 0.3, square = 2, widest = 0, ends = [] as number[] } = {}) {
  const b = newStore();
  const wide = widest || Math.max(...rows.map((r) => r[1]));
  const deep = Math.max(...rows.map((r) => r[2]));
  const [w, d] = [curve(rows.map((r) => [1 - r[0], r[1]])), curve(rows.map((r) => [1 - r[0], r[2]]))];
  const at = (t: number) => { const i = Math.min(rows.length - 2, Math.floor(t * (rows.length - 1) + 1e-6)); return 1 - (rows[i][0] + (rows[i + 1][0] - rows[i][0]) * (t * (rows.length - 1) - i)); };
  const bend = (n: number) => Math.sign(n) * Math.abs(n) ** (2 / square);
  for (const way of [1, -1]) {
    b.surface(sides, rows.length - 1, (u, t) => {
      const a = (u - 0.5) * Math.PI;
      const up = at(t);
      return [bend(Math.sin(a)) * w(up) * way, (up - 0.5) * high, bend(Math.cos(a)) * d(up) * way];
    }, {
      gloss, uv: (p, n) => {
        const v = 0.5 - p.y / high;
        if (views.side && Math.abs(n.x) > 0.9) return onStore(views.side, 0.5 - (p.z / deep / 2) * Math.sign(n.x), v);
        return onStore(way > 0 ? views.front : views.rear, 0.5 + (p.x / wide / 2) * way * 0.97, v);
      },
    });
  }
  // What closes it below, hollow as the foot of a bottle is, and on top.
  ends.forEach((color, up) => b.surface(sides * 2, 2, (u, t) => {
    const a = u * Math.PI * 2;
    const out = up ? 1 - t : t;
    return [bend(Math.sin(a)) * w(up) * out, (up - 0.5) * high + (up ? 0 : 0.012 * (1 - out)), bend(Math.cos(a)) * d(up) * out];
  }, { gloss, uv: PLAIN, color }));
  return b;
}

export const CEREAL: [number, number, number] = [0.195, 0.285, 0.062];
export function drawCereal() {
  const [w, h, d] = CEREAL;
  return newStore().box(CEREAL, [0, 0, 0], {
    uv: (p, n) => (Math.abs(n.y) > 0.5 ? onStore('cereal_top', 0.5 + p.x / w, 0.5 + p.z / d) : Math.abs(n.x) > 0.5 ? onStore('cereal_side', 0.5 - (p.z / d) * Math.sign(n.x), 0.5 - p.y / h) : onStore(n.z > 0 ? 'cereal_front' : 'cereal_rear', 0.5 + (p.x / w) * Math.sign(n.z), 0.5 - p.y / h)),
  });
}

export const OATS = { r: 0.052, high: 0.176 };
export function drawOats() {
  const { r, high } = OATS;
  const b = vessel([[1, r, r], [0.985, r + 0.0012, r + 0.0012], [0.97, r, r], [0.03, r, r], [0.015, r + 0.0012, r + 0.0012], [0, r, r]], high, { front: 'oats_front', rear: 'oats_rear' }, { gloss: 0.12 });
  const lid: Uv = (p) => onStore('oats_top', 0.5 + p.x / r / 2.1, 0.5 + p.z / r / 2.1);
  const from = b.corners;
  b.lathe([[r, high / 2], [r - 0.002, high / 2 - 0.003], [0, high / 2 - 0.003]], [0, 0, 0], { sides: 18, gloss: 0.3 });
  b.lathe([[0, -high / 2 + 0.002], [r - 0.002, -high / 2 + 0.002], [r, -high / 2]], [0, 0, 0], { sides: 18, gloss: 0.3 });
  return b.project(lid, from);
}

export const WINE = { r: 0.0395, high: 0.3 };
export function drawWine() {
  const { r, high } = WINE;
  return vessel(([[1, 0.6], [0.995, 0.93], [0.98, 1], [0.44, 1], [0.39, 0.97], [0.34, 0.82], [0.29, 0.55], [0.24, 0.41], [0.1, 0.37], [0.085, 0.4], [0.01, 0.39], [0, 0.34], [0, 0.01]] as [number, number][]).map(([y, w]) => [y, w * r, w * r]), high, { front: 'wine_front', rear: 'wine_rear' }, { gloss: 0.5, sides: 8, ends: [0x1b2417, 0x5a1620] });
}

export const WHISKEY: [number, number, number] = [0.104, 0.22, 0.055];
export function drawWhiskey() {
  const [x, y, z] = [WHISKEY[0] / 2, WHISKEY[1], WHISKEY[2] / 2];
  return vessel(([[1, 0.9, 0.85], [0.985, 0.97, 0.97], [0.4, 1, 1], [0.33, 0.95, 0.96], [0.27, 0.72, 0.86], [0.23, 0.42, 0.66], [0.19, 0.3, 0.54], [0.11, 0.27, 0.5], [0.105, 0.31, 0.57], [0.01, 0.31, 0.57], [0, 0.28, 0.5], [0, 0.01, 0.01]] as [number, number, number][]).map(([v, a, b]) => [v, a * x, b * z]), y, { front: 'whiskey_front', rear: 'whiskey_rear', side: 'whiskey_side' }, { gloss: 0.5, square: 2.8, sides: 10, ends: [0x7a3f12, 0x1c1614] });
}

// ---- The front desk ----

/** The cash register. Its middle is at 0. */
export const TILL: [number, number, number] = [0.36, 0.465, 0.41];
export function drawTill() {
  const [wide, high, deep] = TILL;
  const b = newStore();
  /** Heights on the pictures from the top (0 to 1), and how far forward the front of it is there, from the back (0) to the front (1). */
  const front: [number, number][] = [[0.97, 0.985], [0.955, 0.995], [0.79, 0.99], [0.765, 0.975], [0.762, 0.74], [0.6, 0.735], [0.5, 0.715], [0.41, 0.655], [0.34, 0.56], [0.29, 0.45], [0.268, 0.335], [0.09, 0.33], [0.045, 0.315], [0.022, 0.28]];
  const y = (v: number) => ((0.97 - v) / 0.948 - 0.5) * high;
  const z = (f: number) => (f - 0.5) * deep;
  const half = (v: number) => (v > 0.765 ? 0.5 : v > 0.762 ? 0.49 : 0.462) * wide;
  const back = (v: number) => (v > 0.7625 ? 0.01 : 0.045);
  const rows = front.map(([v]) => v);
  // The skin of the front, piece by piece, with an edge between the pieces.
  for (let i = 1; i < front.length; i++) {
    const [[v0, f0], [v1, f1]] = [front[i - 1], front[i]];
    const level = Math.abs(v0 - v1) < 0.01;
    b.surface(level ? 2 : 6, 1, (u, t) => { const v = v0 + (v1 - v0) * t; return [(u * 2 - 1) * (level ? half(0.8) : half((v0 + v1) / 2)), y(v), z(f0 + (f1 - f0) * t)]; }, {
      gloss: 0.3, uvAt: (u, t) => (level ? onStore('till_top', 0.02 + 0.96 * u, 0.985 - 0.21 * t) : onStore('till_front', 0.03 + 0.94 * u, v0 + (v1 - v0) * t)),
    });
  }
  // Both sides, the back and the top.
  for (const s of [-1, 1]) {
    const view = s < 0 ? 'till_left' : 'till_right';
    for (let i = 1; i < rows.length; i++) {
      const [v0, v1] = [rows[i - 1], rows[i]];
      if (Math.abs(v0 - v1) < 0.01) continue;
      const x = s * half((v0 + v1) / 2);
      const reach = (u: number, t: number) => { const [a, c] = [back((v0 + v1) / 2), front[i - 1][1] + (front[i][1] - front[i - 1][1]) * t]; return a + (c - a) * (s > 0 ? 1 - u : u); };
      b.surface(1, 1, (u, t) => [x, y(v0 + (v1 - v0) * t), z(reach(u, t))], { gloss: 0.3, uvAt: (u, t) => { const f = 0.02 + reach(u, t) * 0.96; return onStore(view, s < 0 ? f : 1 - f, v0 + (v1 - v0) * t); } });
    }
    // The ledge of the lower part beside the upper one.
    const ledge = (a: number, c: number): [number, number, number] => [s * a * wide, y(0.7625), z(c)];
    b.quad(s > 0 ? [ledge(0.46, 0.99), ledge(0.5, 0.99), ledge(0.5, 0.01), ledge(0.46, 0.01)] : [ledge(0.5, 0.99), ledge(0.46, 0.99), ledge(0.46, 0.01), ledge(0.5, 0.01)], { color: 0x9c2620, gloss: 0.3 });
  }
  for (const [v0, v1] of [[0.97, 0.7626], [0.7624, 0.022]]) {
    const [h, f] = [half((v0 + v1) / 2), back((v0 + v1) / 2)];
    b.quad([[h, y(v0), z(f)], [-h, y(v0), z(f)], [-h, y(v1), z(f)], [h, y(v1), z(f)]], { gloss: 0.3, uvAt: (u, t) => onStore('till_rear', 0.03 + 0.94 * u, v0 + (v1 - v0) * t) });
  }
  const top = y(0.022);
  b.quad([[-half(0.1), top, z(0.28)], [half(0.1), top, z(0.28)], [half(0.1), top, z(0.045)], [-half(0.1), top, z(0.045)]], { gloss: 0.3, uvAt: (u, t) => onStore('till_top', 0.04 + 0.92 * u, 0.17 - 0.13 * t) });
  b.quad([[half(0.9), y(0.97), z(0.985)], [-half(0.9), y(0.97), z(0.985)], [-half(0.9), y(0.97), z(0.01)], [half(0.9), y(0.97), z(0.01)]].reverse() as never, { color: 0x2a1512 });
  return b;
}
/** Places on the cash register: heights on its pictures from the top, metres forward from the back (0 to 1), and how far across. */
export const onTill = {
  y: (v: number) => ((0.97 - v) / 0.948 - 0.5) * TILL[1],
  z: (f: number) => (f - 0.5) * TILL[2],
  x: (u: number) => (u - 0.5) * TILL[0] * 0.94,
};

/** The map of the campground, folded out: a sheet with three folds. It lies on its back, north is at -z. */
export const MAP: [number, number, number] = [0.21, 0.006, 0.164];
export function drawMap() {
  const [w, , d] = MAP;
  const b = newStore();
  const y = (u: number) => -0.0022 + 0.003 * Math.abs(((u * 2 + 0.5) % 1) * 2 - 1);
  b.surface(4, 1, (u, v) => [(u - 0.5) * w, y(u) + 0.0004, (0.5 - v) * d], { uvAt: (u, v) => onStore('camp_map', u, 1 - v), gloss: 0.08 });
  b.surface(4, 1, (u, v) => [(0.5 - u) * w, y(1 - u) - 0.0004, (0.5 - v) * d], { color: 0xe4dfd0 });
  return b;
}

/** The desk bell of the camp, 10.5 cm wide, standing on 0. Its button is a piece of its own, and so is what rings. */
export const BELL = { wide: 0.105, high: 0.102 };
const bellPiece = (rows: [number, number][], above = false, b = newStore()) => {
  const { wide, high } = BELL;
  for (const way of [1, -1]) {
    b.surface(12, rows.length - 1, (u, t) => {
      const at = t * (rows.length - 1);
      const i = Math.min(rows.length - 2, Math.floor(at + 1e-6));
      const [v, r] = [0, 1].map((k) => rows[i][k] + (rows[i + 1][k] - rows[i][k]) * (at - i));
      const a = (u - 0.5) * Math.PI;
      return [Math.sin(a) * r * wide * way, (1 - v) * high, Math.cos(a) * r * wide * way];
    }, {
      gloss: 0.4, uv: (p) => (above ? onStore('bell_top', 0.5 + p.x / wide / 1.03, 0.5 + p.z / wide / 1.03) : onStore(way > 0 ? 'bell_front' : 'bell_rear', 0.5 + (p.x / wide) * way * 0.97, 1 - p.y / high)),
    });
  }
  return b;
};
export const drawBellFoot = () => bellPiece([[1, 0.49], [0.93, 0.497], [0.9, 0.48], [0.84, 0.43], [0.79, 0.41], [0.77, 0.4]], false, bellPiece([[0.77, 0.4], [0.77, 0.08], [0.6, 0.06]], true));
export const drawBellCap = () => bellPiece([[0.72, 0.38], [0.725, 0.425], [0.69, 0.43], [0.6, 0.42], [0.51, 0.385], [0.45, 0.33], [0.41, 0.25], [0.385, 0.2], [0.35, 0.16], [0.3, 0.075], [0.22, 0.072]], false, bellPiece([[0.22, 0.072], [0.2, 0.05], [0.2, 0.001]], true));
export const drawBellKnob = () => bellPiece([[0.24, 0.022], [0.12, 0.022], [0.11, 0.115], [0.085, 0.13], [0.07, 0.125]], false, bellPiece([[0.07, 0.125], [0.04, 0.1], [0.015, 0.06], [0, 0.001]], true));

// ---- Bins ----

/** A cart of 64 gallons for bottles, or the same in green for garbage. It stands on 0 and its front looks along z. */
export const CART: [number, number, number] = [0.62, 1.06, 0.7];
const CART_WIDTH = 0.665;
const CART_DEPTH = 0.716;
export const CART_LID: [number, number, number] = [0, CART[1] * 0.905, -0.45 * CART_DEPTH];
export function drawCart(kind: 'bin' | 'garbage', lid = true) {
  const b = newStore();
  const [wide, high, deep] = [CART_WIDTH, CART[1], CART_DEPTH];
  const y = (v: number) => (1 - v) * high;
  // Heights on the pictures, and there: half the width from the front, and from the side how far the front and the back are from the left edge of `right`.
  const rows: [number, number, number, number][] = [[0.985, 0.325, 0.16, 0.9], [0.55, 0.355, 0.125, 0.925], [0.5, 0.36, 0.12, 0.925], [0.44, 0.4, 0.1, 0.935], [0.155, 0.42, 0.085, 0.95], [0.15, 0.47, 0.03, 0.965], [0.095, 0.475, 0.02, 0.97]];
  const pick = (t: number, k: 0 | 1 | 2 | 3) => { const at = t * (rows.length - 1); const i = Math.min(rows.length - 2, Math.floor(at + 1e-6)); return rows[i][k] + (rows[i + 1][k] - rows[i][k]) * (at - i); };
  const z = (side: number) => (0.52 - side) * deep;
  const n = rows.length - 1;
  const look = { gloss: 0.22 };
  // The corners are cut off, so that they do not look like those of a box.
  const CUT = 0.045;
  for (const way of [1, -1]) {
    const view: View = `${kind}_${way > 0 ? 'front' : 'rear'}`;
    b.surface(4, n, (u, t) => [(u * 2 - 1) * (pick(t, 1) * wide - CUT) * way, y(pick(t, 0)), z(pick(t, way > 0 ? 2 : 3))], { ...look, uvAt: (u, t) => onStore(view, 0.5 + (u * 2 - 1) * (pick(t, 1) - CUT / wide), pick(t, 0)) });
    const side: View = `${kind}_${way > 0 ? 'right' : 'left'}`;
    b.surface(3, n, (u, t) => {
      const [f, k] = [z(pick(t, 2)) - CUT, z(pick(t, 3)) + CUT];
      return [way * pick(t, 1) * wide, y(pick(t, 0)), way > 0 ? f + (k - f) * u : k + (f - k) * u];
    }, { ...look, uvAt: (u, t) => { const s = pick(t, 2) + CUT / deep + (pick(t, 3) - pick(t, 2) - (2 * CUT) / deep) * (way > 0 ? u : 1 - u); return onStore(side, way > 0 ? s : 1 - s, pick(t, 0)); } });
    for (const end of [1, -1]) {
      // From the front to the side, or from the side to the back.
      const near = (t: number): [number, number, number] => [way * (pick(t, 1) * wide - CUT), y(pick(t, 0)), z(pick(t, end > 0 ? 2 : 3))];
      const far = (t: number): [number, number, number] => [way * pick(t, 1) * wide, y(pick(t, 0)), z(pick(t, end > 0 ? 2 : 3)) - end * CUT];
      const right = way * end > 0;
      b.surface(1, n, (u, t) => { const [p, q] = right ? [near(t), far(t)] : [far(t), near(t)]; return [p[0] + (q[0] - p[0]) * u, p[1], p[2] + (q[2] - p[2]) * u]; }, {
        ...look, uvAt: (u, t) => { const s = pick(t, end > 0 ? 2 : 3) + (end * CUT * (right ? u : 1 - u)) / deep; return onStore(side, way > 0 ? s : 1 - s, pick(t, 0)); },
      });
    }
  }
  const [back, reach] = [z(0.97), 0.475 * wide];
  if (lid) b.join(drawCartLid(kind));
  else {
    const front = z(0.02);
    const rim = kind === 'bin' ? 0x263e59 : 0x203b2b;
    for (const end of [front, back]) b.box([reach * 2, 0.028, 0.028], [0, CART_LID[1] - 0.014, end], { color: rim });
    for (const side of [-1, 1]) b.box([0.028, 0.028, front - back], [side * reach, CART_LID[1] - 0.014, (front + back) / 2], { color: rim });
    const [top, low] = [
      [[-reach, CART_LID[1] - 0.02, front], [reach, CART_LID[1] - 0.02, front],
        [reach, CART_LID[1] - 0.02, back], [-reach, CART_LID[1] - 0.02, back]],
      [[-0.19, 0.13, 0.22], [0.19, 0.13, 0.22], [0.19, 0.13, -0.23], [-0.19, 0.13, -0.23]],
    ] as [number, number, number][][];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      b.quad([top[i], top[j], low[j], low[i]], { color: rim, tintAt: (_, v) => 0.75 - v * 0.4 });
    }
    b.quad([low[0], low[1], low[2], low[3]], { color: 0x131715 });
  }
  // The bar behind it, wheels and their axle.
  b.rod(0.016, 0.44, [0, y(0.06), back - 0.035], { turn: [0, 0, 90], sides: 7, color: 0x26282b, gloss: 0.2 });
  for (const s of [-1, 1]) b.box([0.035, 0.035, 0.09], [s * 0.2, y(0.075), back], { uv: () => onStore(`${kind}_front`, 0.4, 0.62), ...look });
  const [r, wz] = [0.135, z(0.82)];
  b.rod(0.011, 0.6, [0, r, wz - 0.02], { turn: [0, 0, 90], sides: 5, color: 0x6e7174, gloss: 0.3 });
  for (const s of [-1, 1]) {
    b.rod(r, 0.055, [s * 0.297, r, wz], { turn: [0, 0, 90], sides: 14, color: 0x232427 });
    // The side of the wheel from the picture.
    const from = b.corners;
    b.add(newStore().rod(r * 0.99, 0.004, [0, 0, 0], { sides: 14 }).build(), { at: [s * 0.324, r, wz], turn: [0, 0, -s * 90] });
    b.project((p) => onStore(`${kind}_right`, 0.815 - ((p.z - wz) / r) * 0.19, 0.868 - ((p.y - r) / r) * 0.127), from);
  }
  b.box([0.4, 0.02, 0.4], [0, 0.03, 0.02], { color: 0x111316 });
  return b;
}

/** The lid in its closed position, at the same origin as the cart. */
export function drawCartLid(kind: 'bin' | 'garbage', inside = false) {
  const b = newStore();
  const [front, back, reach] = [0.5 * CART_DEPTH, CART_LID[2], 0.475 * CART_WIDTH];
  const top = (u: number, t: number): [number, number, number] => {
    const round = Math.min(1, 6 * Math.min(u, 1 - u)) ** 0.6 * Math.min(1, 5 * Math.min(t, 1 - t)) ** 0.6;
    return [(u * 2 - 1) * reach, CART_LID[1] + 0.062 * round + 0.018 * t * round, front + (back - front) * t];
  };
  b.surface(6, 6, top, { gloss: 0.22, uvAt: (u, t) => onStore(`${kind}_top`, 0.03 + 0.94 * u, 0.975 - 0.86 * t) });
  if (inside) b.surface(6, 6, (u, t) => {
    const [x, y, z] = top(1 - u, t);
    return [x, y - 0.003, z];
  }, { color: kind === 'bin' ? 0x294669 : 0x23452f, gloss: 0.16 });
  return b;
}
