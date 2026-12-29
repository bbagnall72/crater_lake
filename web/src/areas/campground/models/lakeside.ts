import { Builder } from '../../../engine/build';
import { onPrint } from './prints';
import { drawCart, newStore, onStore } from '../../../objects/store';
import { TorusGeometry } from 'three';
import type { V3 } from '../../../engine/shapes';
import { all, cloth, Gear, gear, mix, soft, spot, wrinkles } from './camping';
import type { Block, Model, Models } from './model';

/** The hookup of the RV pads, the dock, the boats and what stands at the beach, after Brian's pictures (docs/art_reference/03.*). */

const SIDES = [-1, 1];
const TURN = Math.PI * 2;

// --- The hookup -----------------------------------------------------------------------------------------------------

const TAP: V3 = [0.49, 0.745, 0.06];
/** Where the red handles of the two taps are, and how to turn a `tap_handle` so that it sits on its stem. */
export const TAPS: V3[] = SIDES.map((s) => [TAP[0] + s * 0.153, 0.82, TAP[2]]);
export const TAP_TURNS: V3[] = SIDES.map((s) => [-54, s * 90, 0]);

/** Power, water and drain for one RV: 5 mm for each point of the sheet. */
function hookup(): Model {
  const b = new Gear();
  const paint = { color: 0xa3a9ae, uv: all('metal', 0.9), gloss: 0.18 };
  const dark = { ...paint, color: 0x868c92 };
  // Three slabs of concrete, not quite level with the ground.
  const slabs: [V3, V3][] = [[[0.44, 0.1, 0.42], [0, 0.02, -0.03]], [[0.38, 0.09, 0.38], [TAP[0], 0.012, TAP[2]]], [[0.42, 0.09, 0.42], [-0.46, 0.01, 0.35]]];
  for (const [size, at] of slabs) b.box(size, at, { color: 0xc2bdb2, uv: all('rough', 0.6) });
  b.board([0.1, 1.018, 0.09], [0, 0.581, -0.132], { view: 'log', color: 0xd2c0aa });

  // The box, its lid, the door that stands out, and the sockets under it.
  b.box([0.34, 0.655, 0.165], [0, 0.842, 0], paint).box([0.372, 0.05, 0.205], [0, 1.166, 0.006], paint).box([0.12, 0.016, 0.07], [0, 1.197, 0.02], dark);
  const [back, front] = [[0.158, 0.768, 1.135, 0.0835], [0.128, 0.8, 1.105, 0.122]].map(([w, low, high, z]): V3[] => [[-w, low, z], [w, low, z], [w, high, z], [-w, high, z]]);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad([back[i], back[j], front[j], front[i]], { ...paint, color: 0xb0b6bb }); }
  b.quad(front as [V3, V3, V3, V3], { ...paint, color: 0xadb3b8 });
  b.quad([[-0.154, 0.526, 0.086], [0.154, 0.526, 0.086], [0.154, 0.754, 0.086], [-0.154, 0.754, 0.086]], { gloss: 0.12, uvAt: (u, v) => spot('sockets', u, 1 - v) });
  for (const y of [1.03, 0.64]) b.box([0.014, 0.085, 0.05], [-0.176, y, 0.04], dark);
  b.box([0.018, 0.07, 0.045], [0.178, 0.84, 0.05], dark);

  // The pipes for the wires, with their collars and the strap that holds them to the post.
  const zinc = { color: 0xb4babf, gloss: 0.3, sides: 6 };
  b.pipe([[-0.1, 0.513, 0], [-0.1, 0.17, 0], [-0.115, 0.1, 0.03], [-0.17, 0.06, 0.1], [-0.3, 0.045, 0.24]], 0.02, zinc);
  b.rod(0.024, 0.442, [0, 0.292, 0], zinc).rod(0.018, 0.442, [0.094, 0.292, 0], zinc);
  for (const [x, r] of [[-0.1, 0.027], [0, 0.031], [0.094, 0.025]]) b.rod(r, 0.035, [x, 0.495, 0], { ...dark, sides: 6 });
  b.box([0.262, 0.032, 0.054], [-0.003, 0.32, 0], dark);
  for (const y of [1.05, 0.63]) b.box([0.22, 0.045, 0.012], [0, y, -0.181], dark).box([0.13, 0.04, 0.1], [0, y, -0.13], dark);
  // The rod in the ground behind it, with its wire.
  b.rod(0.01, 0.3, [0, 0.12, -0.33], { color: 0xb0683c, sides: 6 }).box([0.03, 0.03, 0.03], [0, 0.235, -0.33], dark);
  b.pipe([[0, 0.24, -0.32], [0, 0.26, -0.23], [0, 0.34, -0.185], [0, 0.6, -0.182]], 0.005, { color: 0x3a3d40, sides: 4 });

  // The drain with its white cap.
  b.lathe([[0.075, 0], [0.092, 0.035], [0.092, 0.1], [0.108, 0.104], [0.108, 0.16], [0.1, 0.172], [0, 0.176]], [-0.46, 0.05, 0.35], { color: 0xf1f1ec, gloss: 0.2, sides: 10 });
  b.rod(0.045, 0.04, [-0.46, 0.243, 0.35], { color: 0xf4f4f0, sides: 6 });

  // The water: a zinc pipe with a brass cross on it, and a tap at each side.
  const brass = { color: 0xb8954e, gloss: 0.45, uv: all('metal', 0.3) };
  const [x, y, z] = TAP;
  b.rod(0.037, 0.61, [x, 0.364, z], { ...zinc, uv: all('metal', 0.5), sides: 10 });
  b.lathe([[0.048, 0], [0.048, 0.022], [0.04, 0.026], [0.04, 0.14], [0.046, 0.144], [0.044, 0.166], [0.02, 0.168]], [x, 0.664, z], { ...brass, sides: 9 });
  b.rod(0.028, 0.03, [x, 0.845, z], { ...dark, sides: 8 });
  for (const s of SIDES) {
    b.pipe([[x + s * 0.035, y, z], [x + s * 0.062, y, z]], 0.032, { ...brass, sides: 7 });
    b.pipe([[x + s * 0.05, y, z], [x + s * 0.105, y, z], [x + s * 0.145, y - 0.018, z], [x + s * 0.178, y - 0.062, z]], 0.024, { ...brass, sides: 7 });
    b.pipe([[x + s * 0.158, y - 0.036, z], [x + s * 0.182, y - 0.068, z]], 0.031, { ...brass, sides: 7 });
    b.pipe([[x + s * 0.105, y + 0.005, z], [x + s * 0.137, y + 0.052, z]], 0.018, { ...brass, sides: 6 }).pipe([[x + s * 0.13, y + 0.04, z], [x + s * 0.153, y + 0.075, z]], 0.007, { ...dark, sides: 5 });
  }
  return gear(b, [
    ...slabs.map(([box, at]) => ({ box, at })), { box: [0.34, 0.655, 0.16], at: [0, 0.842, 0] }, { box: [0.09, 1.04, 0.08], at: [0, 0.56, -0.132] },
    { box: [0.24, 0.45, 0.06], at: [0, 0.29, 0], unseen: true }, { box: [0.09, 0.84, 0.09], at: [x, 0.42, z], unseen: true }, { box: [0.04, 0.8, 0.04], at: [x, 0.42, z], shade: true },
    { box: [0.2, 0.26, 0.2], at: [-0.46, 0.13, 0.35], unseen: true }, { box: [0.1, 0.18, 0.1], at: [-0.46, 0.13, 0.35], shade: true },
  ]);
}

/** The red wheel of a tap. It turns about z. */
function tapHandle(): Model {
  const b = new Gear();
  b.loose = true;
  const red = { color: 0xb0352c, gloss: 0.25 };
  b.add(new TorusGeometry(0.031, 0.0065, 5, 12), red);
  for (const turn of [0, 60, 120]) b.box([0.06, 0.007, 0.006], [0, 0, 0], { ...red, turn: [0, 0, turn] });
  b.rod(0.009, 0.014, [0, 0, 0.002], { color: 0x8d9296, gloss: 0.3, sides: 6, turn: [90, 0, 0] });
  return gear(b, [{ box: [0.075, 0.075, 0.016], at: [0, 0, 0] }]);
}

/** A peeled log along z, for the edge of a gravel pad. */
function padLog(): Model {
  const b = new Gear();
  b.log([0, 0.065, 1.49], [0, 0.065, -1.49], 0.08, { color: 0xeadfcd, sides: 9, cells: 4 });
  return gear(b, [{ box: [0.14, 0.14, 2.98], at: [0, 0.07, 0], unseen: true }, { box: [0.08, 0.1, 2.9], at: [0, 0.06, 0], shade: true }]);
}

// --- The dock -------------------------------------------------------------------------------------------------------

export const DOCK = { wide: 1.9, long: 12, top: 0.42 };
const GREY_WOOD = 0xe4dccf;

/** From the shore at z 0 out to z 12. */
export const DOCK_HEIGHT = -0.25;
export const DOCK_BULB: V3 = [-1.045, 1.18, 11.5];

function dock(): Model {
  const b = new Gear();
  const { wide, long, top } = DOCK;
  // Five boards of the picnic table at a time, laid across.
  const COUNT = 16;
  const deep = long / COUNT;
  for (let i = 0; i < COUNT; i++) {
    const [flip, turned] = [i % 2 ? -1 : 1, i % 3 ? 1 : -1];
    b.box([wide, 0.045, deep - 0.008], [0, top - 0.0225, (i + 0.5) * deep], {
      color: [0xffffff, 0xeee6da, 0xf8f4ee, 0xe4dcd0][(i * 7) % 4],
      uv: (p, n) => spot('table', 0.5 + (p.x / wide) * flip, Math.abs(n.y) > 0.5 ? 0.505 + (p.z / deep) * turned * 0.97 : 0.1 + p.y),
    });
  }
  for (let i = 0; i < 4; i++) for (const s of SIDES) b.board([0.045, 0.17, 2.99], [s * 0.953, top - 0.13, 1.5 + i * 3], { color: GREY_WOOD });
  b.board([1.85, 0.17, 0.045], [0, top - 0.13, long + 0.012], { color: GREY_WOOD });
  // Piles, with a black cap against the rain.
  const piles = [0.7, 3.4, 6.1, 8.8, 11.5];
  for (const z of piles) {
    for (const s of SIDES) {
      const high = top + 0.62 + 0.05 * Math.sin(z * 3 + s);
      b.log([s * 1.045, -1.5, z], [s * 1.045, high, z], 0.066, { color: 0xe0d4c2, view: 'wood', sides: 7, cells: 2, ends: false, dug: 1.52 });
      b.disc(7, (u) => [s * 1.045 + Math.sin(u * TURN) * 0.076, high - 0.004, z + Math.cos(u * TURN) * 0.076], { color: 0x2b2d2f, rise: 0.045 });
    }
    b.board([2.0, 0.13, 0.07], [0, top - 0.3, z + 0.1], { color: 0xe0d4c2 });
  }
  const [lx, ly, lz] = DOCK_BULB;
  b.rod(0.055, 0.22, [lx, ly - 0.085, lz], { sides: 8, color: 0x38413b });
  b.rod(0.048, 0.082, DOCK_BULB, { sides: 8, color: 0xffddb1 });
  b.rod(0.073, 0.025, [lx, ly + 0.045, lz], { sides: 8, color: 0x38413b });
  for (const [x, z] of [[0.82, 4.8], [-0.82, 4.8], [0.82, 10.2], [-0.82, 10.2]]) cleat(b, [x, top, z]);
  // A rope, coiled up next to a cleat.
  b.pipe(Array.from({ length: 13 }, (_, i) => { const a = i * 0.8; const r = 0.15 - i * 0.005; return [0.6 + Math.cos(a) * r, top + 0.014 + 0.012 * (i / 12), 10.35 + Math.sin(a) * r]; }), 0.012, { sides: 3, color: 0xd8cba8 });
  return gear(b, [
    { box: [wide, 0.21, long], at: [0, top - 0.105, long / 2] },
    ...piles.flatMap((z) => SIDES.map((s): Block => ({ box: [0.12, 1.3, 0.12], at: [s * 1.05, top, z], unseen: true }))),
  ]);
}

/** For the ropes of the boats. It points along z. */
function cleat(b: Gear, [x, y, z]: V3) {
  const zinc = { color: 0xaab0b4, gloss: 0.4 };
  b.box([0.05, 0.05, 0.08], [x, y + 0.025, z], zinc).pipe([[x, y + 0.062, z + 0.12], [x, y + 0.055, z], [x, y + 0.062, z - 0.12]], 0.014, { ...zinc, sides: 4 });
}

// --- Boats ----------------------------------------------------------------------------------------------------------

/** The shape of a hull at a place between the stern (0) and the bow (1): half as wide, and the height of its keel and its edge. */
type Section = (s: number) => [half: number, keel: number, edge: number];

/**
 * A hull from z `from` (the stern) to z `to`. `boxy` below 1 gives it a flat bottom, above 1 a sharp keel. With `inside` it is
 * open at the top. Returns the place on it for -1 (left edge) to 1 (right edge) and 0 (stern) to 1 (bow).
 */
function hull(b: Gear, [from, to]: [number, number], section: Section, { boxy, color, inside, cells = [8, 9], gloss = 0.25, stripe, plain }: { boxy: number; color: number; inside?: number; cells?: [number, number]; gloss?: number; stripe?: number; plain?: boolean }) {
  const point = (t: number, s: number, inset = 0): V3 => {
    const [half, keel, edge] = section(s);
    const a = (t * Math.PI) / 2;
    return [Math.max(0, half - inset) * Math.sign(t) * Math.abs(Math.sin(a)) ** Math.max(1, boxy), edge - Math.max(0, edge - keel - inset) * Math.cos(a) ** Math.min(1, boxy), mix(from, to, s)];
  };
  const metal = (u: number, v: number) => (plain ? spot('white', 0.5, 0.5) : spot('metal', v, u));
  b.surface(cells[0], cells[1], (u, v) => point(u * 2 - 1, v), { color, gloss, uvAt: metal });
  if (stripe !== undefined) for (const s of SIDES) b.surface(cells[1], 1, (u, v) => {
    const along = s > 0 ? 1 - u : u;
    const [half, keel, edge] = section(along);
    const y = mix(edge - 0.16, edge - 0.05, v);
    // As far out as the hull is at this height.
    const a = Math.acos(Math.min(1, (edge - y) / (edge - keel)) ** (1 / Math.min(1, boxy)));
    return [s * (half * Math.sin(a) ** Math.max(1, boxy) + 0.006), y, mix(from, to, along)];
  }, { color: stripe, gloss });
  // The flat stern, where it has one.
  if (section(0)[0] > 0.1) for (const way of inside === undefined ? [1] : [1, -1]) b.surface(cells[0], 1, (u, v) => {
    const [x, y, z] = point((1 - u * 2) * way, 0);
    return [x, mix(y, section(0)[2], v), z + (way < 0 ? 0.03 : 0)];
  }, { color: way > 0 ? color : inside, gloss, uvAt: metal });
  if (inside !== undefined) b.surface(cells[0], cells[1], (u, v) => point(1 - u * 2, v, 0.02), { color: inside, uvAt: metal });
  return point;
}
/** The rubber or wood along the edge of an open boat. */
function rim(b: Gear, point: (t: number, s: number) => V3, radius: number, color: number, steps = 9) {
  for (const s of SIDES) b.pipe(Array.from({ length: steps + 1 }, (_, i) => point(s, i / steps)), radius, { sides: 4, color, gloss: 0.2 });
}
/** An outboard motor that hangs behind z 0. */
function outboard(b: Gear, [x, y, z]: V3, way = -1) {
  soft(b, [0.3, 0.36, 0.46], [x, y + 0.3, z + way * 0.24], 0x26292c, { view: 'metal', gloss: 0.4 });
  b.box([0.302, 0.03, 0.36], [x, y + 0.24, z + way * 0.24], { color: 0xc9cdd0 });
  b.box([0.11, 0.62, 0.17], [x, y - 0.18, z + way * 0.23], { color: 0x303437, gloss: 0.2 }).box([0.16, 0.022, 0.3], [x, y - 0.4, z + way * 0.27], { color: 0x303437 });
  b.pipe([[x, y - 0.5, z + way * 0.12], [x, y - 0.5, z + way * 0.36]], 0.04, { sides: 6, color: 0x303437 });
  b.box([0.14, 0.2, 0.12], [x, y + 0.02, z + way * 0.08], { color: 0x3a3f43 });
}
const seat = (b: Gear, at: V3, color: number, way = 1) => {
  const cushion = { color, uv: all('cloth', 0.7) };
  b.box([0.44, 0.1, 0.4], at, cushion).box([0.42, 0.42, 0.08], [at[0], at[1] + 0.26, at[2] - way * 0.21], { ...cushion, turn: [-way * 8, 0, 0] });
};

const bowed = (s: number, from: number, power: number) => 1 - Math.max(0, (s - from) / (1 - from)) ** power;

/** An aluminium fishing boat. The water comes to y 0, and its bow points along z. */
function motorboat(): Model {
  const b = new Gear();
  const section: Section = (s) => [0.82 * bowed(s, 0.4, 2.3) * (0.93 + 0.07 * Math.min(1, s * 3)), mix(-0.2, 0.5, Math.max(0, (s - 0.62) / 0.38) ** 2.2), 0.42 + 0.2 * s * s];
  const point = hull(b, [-1.95, 2.4], section, { boxy: 0.75, color: 0xc9ced1, inside: 0x9da3a6, cells: [8, 7], gloss: 0.4, stripe: 0x2b3f66 });
  rim(b, point, 0.022, 0x3a3e42, 7);
  b.quad([[-0.62, 0.02, 1.2], [0.62, 0.02, 1.2], [0.62, 0.02, -1.9], [-0.62, 0.02, -1.9]], { color: 0x6f7478, uvAt: (u, v) => spot('rough', u, v) });
  b.box([1.5, 0.05, 0.36], [0, 0.29, -1.35], { color: 0xb9bec2, uv: all('metal', 1.6) });
  // The deck in the bow.
  b.surface(4, 4, (u, v) => { const s = mix(0.72, 0.985, v); const [, y, z] = point(u * 2 - 1, s); return [(1 - u * 2) * Math.abs(section(s)[0] - 0.01), Math.max(y, section(s)[2] - 0.05), z]; }, { color: 0xb3b8bb, uvAt: (u, v) => spot('metal', u, 1 - v) });
  seat(b, [0.32, 0.3, -0.35], 0x3c4c68);
  seat(b, [-0.32, 0.3, -0.35], 0x3c4c68);
  // The dashboard, the wheel and the tinted windshield.
  b.box([1.36, 0.32, 0.22], [0, 0.32, 0.5], { color: 0x4a5056, uv: all('metal', 1.4) });
  b.add(new TorusGeometry(0.15, 0.014, 3, 10), { at: [0.32, 0.5, 0.33], turn: [-25, 0, 0], color: 0x1f2123 }).box([0.28, 0.02, 0.015], [0.32, 0.5, 0.33], { turn: [-25, 0, 0], color: 0x1f2123 });
  const pane: V3[] = [[-0.68, 0.48, 0.45], [-0.5, 0.48, 0.66], [0.5, 0.48, 0.66], [0.68, 0.48, 0.45]];
  const high = pane.map(([x, , z]): V3 => [x * 0.92, 0.76, z - 0.16]);
  for (let i = 0; i < 3; i++) {
    b.quad([pane[i], pane[i + 1], high[i + 1], high[i]], { color: 0x6f8790, gloss: 0.6 }).quad([pane[i + 1], pane[i], high[i], high[i + 1]], { color: 0x6f8790, gloss: 0.6 });
  }
  b.pipe(high, 0.011, { sides: 4, color: 0xc6cbce, gloss: 0.4 });
  outboard(b, [0, 0.4, -1.95]);
  return gear(b, [
    { box: [1.55, 0.6, 3.2], at: [0, 0.12, -0.35], unseen: true }, { box: [0.9, 0.55, 1.1], at: [0, 0.3, 1.7], unseen: true }, { box: [1.36, 0.3, 0.2], at: [0, 0.6, 0.52], unseen: true },
    { box: [0.32, 0.6, 0.45], at: [0, 0.6, -2.2], unseen: true },
  ]);
}

/** One float of the raft: along z, and how thick it is there. */
const FLOAT = [[-2.45, 0], [-2.44, 0.27], [0, 0.27], [1.9, 0.27], [2.3, 0.17], [2.5, 0.02]];
/** A raft on two floats, 5 m long, with a sun roof. */
function pontoon(): Model {
  const b = new Gear();
  const DECK = 0.42;
  for (const s of SIDES) {
    // Floats with a nose that comes up.
    b.surface(7, 5, (u, v) => {
      const i = Math.min(4, Math.floor(v * 5));
      const [z, r] = [0, 1].map((k) => mix(FLOAT[i][k], FLOAT[i + 1][k], v * 5 - i));
      return [s * 0.82 + Math.sin(u * TURN) * r, 0.08 + Math.max(0, z - 1.9) * 0.3 - Math.cos(u * TURN) * r, z];
    }, { color: 0xc4c9cc, gloss: 0.4, uvAt: (u, v) => spot('metal', v, u) });
  }
  b.box([2.2, 0.08, 4.7], [0, DECK - 0.04, 0], { color: 0xb8b0a2, uv: (p) => spot('rough', 0.5 + p.x / 2.4, 0.5 + p.z / 5) });
  // The fence, with a way in at the front.
  const panel = (size: V3, at: V3) => b.box(size, at, { color: 0xe9e7e0 });
  for (const s of SIDES) {
    panel([0.03, 0.46, 4.3], [s * 1.05, DECK + 0.33, -0.1]);
    b.box([0.034, 0.12, 4.3], [s * 1.05, DECK + 0.38, -0.1], { color: 0x2f5276 });
    panel([0.68, 0.46, 0.03], [s * 0.7, DECK + 0.33, 2.06]);
    panel([0.68, 0.46, 0.03], [s * 0.7, DECK + 0.33, -2.24]);
    b.pipe([[s * 0.36, DECK, 2.08], [s * 0.36, DECK + 0.62, 2.08], [s * 1.06, DECK + 0.62, 2.08], [s * 1.06, DECK + 0.62, -2.26], [s * 0.36, DECK + 0.62, -2.26], [s * 0.36, DECK, -2.26]], 0.018, { sides: 4, color: 0xc4c9cc, gloss: 0.4 });
    b.box([0.46, 0.4, 1.5], [s * 0.78, DECK + 0.2, 1.1], { color: 0xd9d2c2 }).box([0.48, 0.1, 1.52], [s * 0.78, DECK + 0.45, 1.1], { color: 0x4f6f93, uv: all('cloth', 1.6) });
    for (const z of [-1.7, 0.1]) b.pipe([[s * 1.04, DECK + 0.6, z], [s * 0.96, 2.3, z]], 0.016, { sides: 4, color: 0xc4c9cc, gloss: 0.4 });
  }
  cloth(b, 4, 3, (u, v) => [(u * 2 - 1) * 1.05, 2.42 - 0.13 * (u * 2 - 1) ** 2 - 0.03 * Math.cos(v * TURN), mix(0.35, -1.95, v)], { color: 0x2f5276, uvAt: wrinkles() });
  b.box([0.5, 0.6, 0.4], [0.5, DECK + 0.3, -0.6], { color: 0xe9e7e0 });
  b.add(new TorusGeometry(0.15, 0.013, 3, 10), { at: [0.5, DECK + 0.62, -0.84], turn: [-30, 0, 0], color: 0x1f2123 });
  seat(b, [0.5, DECK + 0.34, -1.35], 0x4f6f93);
  b.rod(0.05, 0.3, [0.5, DECK + 0.15, -1.35], { sides: 6, color: 0xaeb4b8 });
  outboard(b, [0, 0.38, -2.35]);
  return gear(b, [
    { box: [2.2, 0.3, 4.7], at: [0, DECK - 0.15, 0], unseen: true }, { box: [2.16, 0.02, 4.6], at: [0, DECK - 0.05, 0], shade: true },
    ...SIDES.map((s): Block => ({ box: [0.05, 0.6, 4.3], at: [s * 1.05, DECK + 0.3, -0.1], unseen: true })),
    { box: [2, 0.02, 2.2], at: [0, 2.32, -0.8], shade: true },
  ]);
}

/** Lies upright on the sand. */
function canoe(): Model {
  const b = new Gear();
  const section: Section = (s) => { const e = Math.abs(s * 2 - 1); return [0.43 * (1 - e ** 2.6), 0.1 * e ** 6, 0.34 + 0.2 * e ** 4]; };
  const point = hull(b, [-2.28, 2.28], section, { boxy: 0.62, color: 0xe8dfc6, inside: 0xcabf9f, cells: [8, 12], gloss: 0.2, plain: true });
  rim(b, point, 0.016, 0x8a6236, 12);
  for (const [s, wide] of [[0.3, 0.2], [0.5, 0.06], [0.72, 0.2]]) {
    const [half, , edge] = section(s);
    b.board([half * 2 - 0.02, 0.022, wide], [0, edge - 0.03, mix(-2.28, 2.28, s)], { view: 'log', color: 0xd0b08a });
  }
  return gear(b, [{ box: [0.76, 0.34, 2.9], at: [0, 0.17, 0], unseen: true }, { box: [0.3, 0.34, 4.3], at: [0, 0.2, 0], unseen: true }, { box: [0.5, 0.01, 3.2], at: [0, 0.005, 0], shade: true }]);
}

/** 3.2 m long, with a round opening to sit in. */
function kayak(color: number): Model {
  const b = new Gear();
  const section: Section = (s) => { const e = Math.abs(s * 2 - 1); return [0.33 * (1 - e ** 2.2), 0.09 * e ** 4, 0.19 + 0.09 * e ** 3]; };
  hull(b, [-1.6, 1.6], section, { boxy: 0.7, color, cells: [6, 10], gloss: 0.35, plain: true });
  const top = (x: number, s: number) => { const [half, , edge] = section(s); return edge + 0.11 * (1 - (x / Math.max(half, 0.01)) ** 2) * (1 - Math.abs(s * 2 - 1) ** 3); };
  b.surface(4, 10, (u, v) => { const x = (u * 2 - 1) * section(1 - v)[0]; return [x, top(x, 1 - v), mix(-1.6, 1.6, 1 - v)]; }, { color, gloss: 0.35 });
  const hole = (a: number, r: number): V3 => { const [x, z] = [Math.sin(a) * 0.2 * r, Math.cos(a) * 0.38 * r - 0.12]; return [x, top(x, 0.5 + z / 3.2) + 0.012, z]; };
  b.disc(12, (u) => hole(u * TURN, 1), { color: 0x17181a, rise: 0.012 });
  b.pipe(Array.from({ length: 13 }, (_, i) => hole((i / 12) * TURN, 1.02)), 0.014, { sides: 4, color: 0x26282b });
  soft(b, [0.3, 0.2, 0.06], [0, 0.36, -0.44], 0x26282b);
  for (const [z, s] of [[0.62, 0.69], [0.8, 0.75]]) b.pipe([-3, -2, -1, 0, 1, 2, 3].map((i) => { const t = i / 3; const x = t * section(s)[0] * 0.9; return [x, top(x, s) + 0.006, z] as V3; }), 0.005, { sides: 3, color: 0x26282b });
  return gear(b, [{ box: [0.6, 0.3, 1.9], at: [0, 0.15, 0], unseen: true }, { box: [0.3, 0.28, 3], at: [0, 0.16, 0], unseen: true }, { box: [0.36, 0.04, 2.2], at: [0, 0.03, 0], shade: true }]);
}

/** A boat on its trailer. The tongue that goes to the car points along -z. */
function boatTrailer(): Model {
  const b = new Gear();
  const zinc = { color: 0xaeb4b8, uv: all('metal', 0.9), gloss: 0.3 };
  for (const s of SIDES) {
    b.pipe([[s * 0.55, 0.42, 1.75], [s * 0.55, 0.42, -0.7], [0, 0.42, -2.0]], 0.04, { ...zinc, sides: 4 });
    // Wheels under their guards.
    b.lathe([[0.16, -0.08], [0.27, -0.09], [0.305, -0.06], [0.305, 0.06], [0.27, 0.09], [0.16, 0.08]], [s * 0.95, 0.305, 0.45], { sides: 11, turn: [0, 0, 90], color: 0x2a2b2d });
    b.rod(0.165, 0.012, [s * 1.005, 0.305, 0.45], { sides: 10, turn: [0, 0, 90], color: 0xd4d8da, gloss: 0.35 });
    cloth(b, 6, 1, (u, v) => { const a = u * Math.PI; return [s * 0.95 + (v - 0.5) * 0.24, 0.33 + Math.sin(a) * 0.38, 0.45 + Math.cos(a) * 0.4]; }, { color: 0xe4e4de });
    b.box([0.16, 0.08, 0.05], [s * 0.84, 0.46, 1.8], { color: 0xb02a22 });
    b.board([0.09, 0.05, 2.5], [s * 0.42, 0.55, 0.5], { color: 0x5c6066 });
  }
  for (const z of [1.72, 0.45, -0.6]) b.box([z === 0.45 ? 1.8 : 1.15, 0.06, 0.06], [0, z === 0.45 ? 0.305 : 0.41, z], zinc);
  b.box([1.75, 0.06, 0.04], [0, 0.46, 1.8], zinc);
  b.box([0.08, 0.08, 0.95], [0, 0.42, -2.2], zinc).box([0.1, 0.1, 0.16], [0, 0.44, -2.63], { color: 0x3a3d40 });
  // The winch post at the bow, and the wheel that carries the tongue.
  b.box([0.07, 0.62, 0.07], [0, 0.73, -1.95], zinc).box([0.14, 0.12, 0.14], [0, 1.02, -1.92], { color: 0x3a3d40 });
  b.rod(0.025, 0.42, [0.1, 0.34, -2.3], { ...zinc, sides: 6 }).rod(0.1, 0.05, [0.1, 0.1, -2.3], { sides: 9, turn: [0, 0, 90], color: 0x2a2b2d });

  const section: Section = (s) => [0.86 * bowed(s, 0.42, 2.4) * (0.92 + 0.08 * Math.min(1, s * 3)), 0.56 + 0.62 * Math.max(0, (s - 0.62) / 0.38) ** 2.2, 1.16 + 0.17 * s * s];
  const boat = new Gear();
  const point = hull(boat, [-1.95, 1.9], section, { boxy: 0.8, color: 0xe6e0d0, cells: [6, 7], gloss: 0.35, stripe: 0x6d3a32 });
  rim(boat, point, 0.022, 0x3a3e42, 7);
  // A cover is laced over it, up to the motor.
  boat.surface(6, 8, (u, v) => {
    const s = mix(0, 0.99, v);
    const [half, , edge] = section(s);
    const t = 1 - u * 2;
    return [t * half * 1.012, edge + 0.012 + (1 - t * t) * (0.1 + 0.2 * Math.exp(-(((s - 0.5) / 0.16) ** 2))) * Math.min(1, (1 - s) * 5, s * 6), mix(-1.95, 1.9, s)];
  }, { color: 0x5f7690, uvAt: wrinkles() });
  outboard(boat, [0, 1.12, -1.95]);
  b.join(boat, [0, 0, 0], [0, 180, 0]);
  return gear(b, [
    { box: [1.7, 0.7, 3.0], at: [0, 0.95, 0.45], unseen: true }, { box: [0.9, 0.6, 1.1], at: [0, 1.05, -1.5], unseen: true }, { box: [2.15, 0.6, 0.75], at: [0, 0.3, 0.45], unseen: true },
    { box: [1.1, 0.12, 2.6], at: [0, 0.42, 0.5], unseen: true }, { box: [0.12, 0.4, 1.6], at: [0, 0.4, -1.9], unseen: true }, { box: [0.32, 0.6, 0.45], at: [0, 1.25, 2.2], unseen: true },
    { box: [1.3, 0.04, 2.6], at: [0, 0.5, 0.5], shade: true }, { box: [0.7, 0.04, 1.0], at: [0, 0.6, -1.1], shade: true },
  ]);
}

// --- The beach ------------------------------------------------------------------------------------------------------

/** A wooden garden chair with a fan of boards at its back. */
function beachChair(): Model {
  const b = new Gear();
  const color = 0xe8dac6;
  const look = { view: 'log' as const, color };
  for (const s of SIDES) {
    b.board([0.035, 0.1, 0.92], [s * 0.26, 0.23, -0.04], { ...look, turn: [-14, 0, 0] });
    b.board([0.09, 0.56, 0.03], [s * 0.3, 0.28, 0.36], look);
    b.board([0.13, 0.024, 0.76], [s * 0.34, 0.572, 0.06], look);
    b.board([0.03, 0.6, 0.07], [s * 0.3, 0.29, -0.3], look);
  }
  for (let i = 0; i < 5; i++) b.board([0.5, 0.02, 0.092], [0, 0.372 - i * 0.025, 0.35 - i * 0.1], { ...look, turn: [-14, 0, 0] });
  for (let i = -2; i <= 2; i++) b.board([0.092, 0.8 - Math.abs(i) * 0.06, 0.02], [i * 0.115, 0.61 - Math.abs(i) * 0.028, -0.29], { ...look, turn: [-22, 0, 0] });
  b.board([0.58, 0.06, 0.025], [0, 0.59, -0.315], look);
  return gear(b, [
    { box: [0.68, 0.4, 0.8], at: [0, 0.2, 0], unseen: true }, { box: [0.6, 0.6, 0.1], at: [0, 0.65, -0.33], unseen: true },
    { box: [0.5, 0.01, 0.46], at: [0, 0.285, 0.15], turn: [-14, 0, 0], shade: true }, { box: [0.52, 0.66, 0.006], at: [0, 0.62, -0.315], turn: [-22, 0, 0], shade: true },
  ]);
}

function lifeRingPost(): Model {
  const b = new Gear();
  b.post(0.1, 1.5, 0, 0, { view: 'log', color: 0xd8c4a4 }).board([0.5, 0.5, 0.025], [0, 1.24, 0.064], { color: 0xf2f0e8 });
  const RED = Math.PI / 7;
  for (let i = 0; i < 4; i++) for (const red of [true, false]) {
    const ring = new TorusGeometry(0.27, 0.052, 6, red ? 2 : 3, red ? RED : Math.PI / 2 - RED);
    b.add(ring, { at: [0, 1.24, 0.13], turn: [0, 0, i * 90 + (red ? 0 : (RED * 180) / Math.PI)], color: red ? 0xc8382e : 0xf3f1ea, gloss: 0.2 });
  }
  b.pipe(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * TURN; const r = 0.335 + 0.02 * Math.cos(a * 4); return [Math.cos(a) * r, 1.24 + Math.sin(a) * r, 0.13]; }), 0.007, { sides: 3, color: 0xd9cfae });
  return gear(b, [{ box: [0.1, 1.5, 0.1], at: [0, 0.75, 0] }, { box: [0.6, 0.6, 0.12], at: [0, 1.24, 0.12], unseen: true }]);
}

/** The post at x 0 and the rails to the next one at x 3. A `fence_post` closes the row. */
function splitFence(): Model {
  const b = new Gear();
  fencePost(b);
  const rails: Block[] = [];
  for (const [i, y] of [0.3, 0.58, 0.86].entries()) {
    const [from, to]: V3[] = [[0.01, y + 0.02 * Math.sin(i * 4), 0.012 * (i - 1)], [2.99, y - 0.02 * Math.cos(i * 5), -0.012 * (i - 1)]];
    b.log(from, to, 0.055, { view: 'wood', color: 0xc9bda9, sides: 5, cells: 4, top: 0.048, ends: false });
    rails.push({ box: [2.9, 0.03, 0.03], at: [1.5, y, 0], shade: true });
  }
  return gear(b, [...POST, { box: [2.9, 0.95, 0.09], at: [1.5, 0.48, 0], unseen: true }, ...rails]);
}
const POST: Block[] = [{ box: [0.13, 1.05, 0.13], at: [0, 0.52, 0] }];
const fencePost = (b: Gear) => b.post(0.13, 1.05, 0, 0, { color: 0xc4b7a2 }).rod(0.092, 0.04, [0, 1.07, 0], { sides: 4, top: 0.05, turn: [0, 45, 0], color: 0xc4b7a2, uv: all('wood', 0.5) });

/** Concrete with ridges for the tyres, from the shore at z 0 down into the water. */
function boatRamp(): Model {
  const b = new Gear();
  const [WIDE, STEPS] = [4, 14];
  const y = (z: number) => 0.02 - (0.72 * z) / 5;
  const color = 0xcfc8ba;
  for (let i = 0; i < STEPS; i++) {
    const [near, far] = [(i / STEPS) * 5, ((i + 1) / STEPS) * 5];
    // Each piece rises a little toward its far end and then drops, so that a ridge stays.
    b.quad([[-WIDE / 2, y(far) + 0.022, far], [WIDE / 2, y(far) + 0.022, far], [WIDE / 2, y(near), near], [-WIDE / 2, y(near), near]], { color, uvAt: (u, v) => spot('rough', u, (i + 1 - v) / STEPS), cells: [3, 1], tintAt: (_, v) => 1 - 0.14 * v });
    b.quad([[-WIDE / 2, y(far), far], [WIDE / 2, y(far), far], [WIDE / 2, y(far) + 0.022, far], [-WIDE / 2, y(far) + 0.022, far]], { color: 0x8f897d });
  }
  for (const s of SIDES) {
    const side: V3[] = [[s * 2, y(5) - 0.25, 5], [s * 2, y(0) - 0.25, 0], [s * 2, y(0), 0], [s * 2, y(5), 5]];
    b.quad((s > 0 ? side : [side[1], side[0], side[3], side[2]]) as [V3, V3, V3, V3], { color, uvAt: (u, v) => spot('rough', u, v * 0.05), cells: [4, 1] });
  }
  return gear(b, [{ box: [WIDE, 0.2, 5.05], at: [0, y(2.5) - 0.1, 2.5], turn: [8.2, 0, 0], unseen: true }]);
}

/** One for garbage and one for bottles, side by side, with their fronts to z. */
function trashBins(): Model {
  const b = newStore();
  b.join(drawCart('garbage'), [-0.38, 0, 0], [0, 4, 0]).join(drawCart('bin'), [0.38, 0, 0], [0, -3, 0]);
  return { looks: { store: b }, blocks: SIDES.flatMap((s): Block[] => [{ box: [0.62, 1.05, 0.7], at: [s * 0.38, 0.525, 0], unseen: true }, { box: [0.4, 0.85, 0.44], at: [s * 0.38, 0.48, 0], shade: true }]) };
}

/** 1.5 m wide, with a little roof. */
function noticeBoard(): Model {
  const b = new Gear();
  for (const s of SIDES) b.log([s * 0.78, -0.05, 0], [s * 0.78, 2.08, 0], 0.065, { cells: 3, ends: false, dug: 0.055 });
  b.board([1.46, 0.95, 0.04], [0, 1.4, 0], { view: 'log', color: 0xb98d5c });
  b.quad([[-0.66, 0.99, 0.026], [0.66, 0.99, 0.026], [0.66, 1.81, 0.026], [-0.66, 1.81, 0.026]], { uvAt: (u, v) => spot('papers', u, 1 - v) });
  for (const y of [0.955, 1.845]) b.board([1.46, 0.07, 0.07], [0, y, 0.012], { view: 'log', color: 0xc4a27c });
  for (const s of SIDES) b.board([0.07, 0.82, 0.068], [s * 0.695, 1.4, 0.012], { view: 'log', color: 0xc4a27c });
  b.log([-0.95, 2.1, 0], [0.95, 2.1, 0], 0.05, { sides: 6 });
  for (const s of SIDES) for (const i of [0, 1, 2]) b.board([1.96, 0.024, 0.2], [0, 2.17 - i * 0.075, s * (0.08 + i * 0.165)], { color: 0xa9998a, turn: [s * 21, 0, 0] });
  return gear(b, [
    ...SIDES.map((s): Block => ({ box: [0.11, 2, 0.11], at: [s * 0.78, 1, 0], unseen: true })), ...SIDES.map((s): Block => ({ box: [0.05, 2, 0.05], at: [s * 0.78, 1, 0], shade: true })),
    { box: [1.44, 0.95, 0.036], at: [0, 1.4, 0] }, { box: [1.9, 0.02, 0.85], at: [0, 2.02, 0], shade: true },
  ]);
}

/** Brian's map on the board by the washrooms. */
export const mapBoardPrint = () => new Builder().quad([[-0.94, 0.9, 0.0305], [0.94, 0.9, 0.0305], [0.94, 2.34, 0.0305], [-0.94, 2.34, 0.0305]], { uvAt: onPrint('map'), color: 0xe4e4e0 });

/** The map of the whole campground on a big board between two thick posts. Its front looks along z. */
export const MAP_BULB: V3 = [0, 2.43, 0.29];

function mapBoard(): Model {
  const b = new Gear();
  const [wide, high, middle] = [2.0, 1.56, 1.62];
  for (const s of SIDES) b.log([s * 1.13, -0.05, 0], [s * 1.13, 2.62, 0], 0.095, { cells: 4, dug: 0.06 });
  // Boards one above the other, and a frame around the map.
  const BOARDS = 6;
  for (let i = 0; i < BOARDS; i++) b.board([wide + 0.14, (high + 0.16) / BOARDS - 0.008, 0.05], [0, middle + (high + 0.16) * ((i + 0.5) / BOARDS - 0.5), 0], { view: 'log', color: i % 2 ? 0xb58a5a : 0xc0966a });
  for (const y of [-1, 1]) b.board([wide + 0.02, 0.075, 0.05], [0, middle + y * (high / 2 - 0.02), 0.03], { view: 'log', color: 0x8d6440 });
  for (const s of SIDES) b.board([0.075, high - 0.115, 0.05], [s * (wide / 2 - 0.028), middle, 0.03], { view: 'log', color: 0x8d6440 });
  // A small roof keeps the rain off.
  b.log([-1.32, 2.64, 0], [1.32, 2.64, 0], 0.06, { sides: 6 });
  for (const s of SIDES) for (const i of [0, 1, 2]) b.board([2.7, 0.026, 0.2], [0, 2.71 - i * 0.075, s * (0.08 + i * 0.165)], { color: 0xa9998a, turn: [s * 21, 0, 0] });
  const [x, y, bulbZ] = MAP_BULB;
  b.rod(0.025, 0.19, [x, y + 0.1, bulbZ], { sides: 8, color: 0x8f8370 });
  b.rod(0.088, 0.031, [x, y + 0.035, bulbZ], { sides: 10, color: 0x4c6457 });
  b.ball(0.032, MAP_BULB, { sides: 8, color: 0xffdfb0 });
  const map = newStore();
  const [w, h, z] = [wide / 2 - 0.06, high / 2 - 0.055, 0.0275];
  map.quad([[-w, middle - h, z], [w, middle - h, z], [w, middle + h, z], [-w, middle + h, z]], { gloss: 0.1, color: 0x6b4a30, uvAt: () => onStore('white', 0.5, 0.5) });
  const model = gear(b, [
    ...SIDES.map((s): Block => ({ box: [0.17, 2.6, 0.17], at: [s * 1.13, 1.3, 0] })), { box: [wide + 0.14, high + 0.16, 0.05], at: [0, middle, 0] }, { box: [2.6, 0.02, 0.85], at: [0, 2.6, 0], shade: true },
  ]);
  return { ...model, looks: { ...model.looks, store: map } };
}

/** One post with a blank board of 0.9 x 0.35 m. Its front is at z 0.08. */
export const WOOD_SIGN = { wide: 0.9, high: 0.35, y: 1.5, front: 0.08 };
function woodSign(): Model {
  const b = new Gear();
  const { wide, high, y, front } = WOOD_SIGN;
  b.log([0, -0.05, 0], [0, 1.78, 0], 0.06, { cells: 3, color: 0xe0c8a4, dug: 0.055 });
  b.board([wide, high, 0.035], [0, y, front - 0.0175], { view: 'log', color: 0xf6dcb8 });
  // The groove that was cut around it.
  for (const s of SIDES) b.box([wide - 0.05, 0.008, 0.003], [0, y + s * (high / 2 - 0.029), front + 0.0005], { color: 0x4a2f1c }).box([0.008, high - 0.066, 0.003], [s * (wide / 2 - 0.029), y, front + 0.0005], { color: 0x4a2f1c });
  return gear(b, [{ box: [0.1, 1.76, 0.1], at: [0, 0.88, 0], unseen: true }, { box: [0.05, 1.76, 0.05], at: [0, 0.88, 0], shade: true }, { box: [wide, high, 0.03], at: [0, y, front - 0.0175] }]);
}

export const MODELS: Models = {
  hookup,
  tap_handle: tapHandle,
  pad_log: padLog,
  dock,
  motorboat,
  pontoon,
  canoe,
  kayak_orange: () => kayak(0xe07a28),
  kayak_yellow: () => kayak(0xe8bc34),
  chair_beach: beachChair,
  boat_trailer: boatTrailer,
  life_ring_post: lifeRingPost,
  split_fence: splitFence,
  fence_post: () => { const b = new Gear(); fencePost(b); return gear(b, POST); },
  boat_ramp: boatRamp,
  trash_bins: trashBins,
  notice_board: noticeBoard,
  map_board: mapBoard,
  wood_sign: woodSign,
};
