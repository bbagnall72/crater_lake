import { along, arch, ARCH, ease, FACE, facing, FENDER, fenderTop, find, footAt, FRONT_WHEEL, GLOSS, hoodEdge, nose, noseAt, PAINT, sideAt, SPLIT, steps, topAt, WHEEL } from './shape';
import { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { onSheet, PLAIN } from '../objects/truckSheet';
import { TorusGeometry } from 'three';

/** The headlamp: a tall part that goes round the corner to a slanted end, and a tab under it beside the grille. */
export const LAMP = {
  foot: 0.728, low: 0.805, high: 1.015, deep: 0.072, inner: 0.02, hood: find(0, SPLIT),
  ends: [find(2, -2.325), find(2, -2.205)], ambers: [find(2, -2.385), find(2, -2.335)], tab: [find(0, 0.675), find(0, 0.7)],
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
/** Its slanted end, where the amber glass begins, and the slanted side of the tab. */
const lampEnd = (y: number) => lerp(LAMP.ends[0], LAMP.ends[1], (y - LAMP.low) / 0.15);
const lampAmber = (y: number) => lerp(LAMP.ambers[0], LAMP.ambers[1], (y - LAMP.low) / 0.21);
const lampTab = (y: number) => lerp(LAMP.tab[0], LAMP.tab[1], (y - LAMP.foot) / (LAMP.low - LAMP.foot));
const HEIGHTS = [LAMP.low, LAMP.low + 0.007, 0.855, 0.905, 0.955, 0.985, LAMP.high - 0.007, LAMP.high];

/** The frame of the grille: its lower and upper edge, half its width, and how round its corners are. */
const GRILLE = { low: 0.7, top: 1.085, wide: 0.597, round: 0.078 };

/** The paint of the front corner: all round the lamp, and over the top to the hood. */
export function frontCorner(b: Builder) {
  const look = { color: PAINT, gloss: GLOSS };
  const { foot, low, high, hood } = LAMP;
  const shoulder = (s: number) => lerp(hoodEdge(nose(hood)[2]), topAt(FENDER), (s - hood) / (1 - hood));
  const band = (across: number, up: number, from: (y: number) => number, bottom: (s: number) => number, top: (s: number) => number) => b.surface(across, up, (u, v) => {
    // The ends may slant, so the height is worked out first.
    const y0 = bottom(1 - u) + (top(1 - u) - bottom(1 - u)) * v;
    const s = 1 - (1 - from(y0)) * u;
    return nose(s, bottom(s) + (top(s) - bottom(s)) * v);
  }, look);
  const edge = (s: number) => { const z = nose(s)[2]; return Math.max(footAt(z), arch(z)); };
  band(26, 4, () => 0, edge, () => foot);
  band(12, 3, lampTab, () => foot, () => low);
  const rows = along(HEIGHTS);
  b.surface(4, HEIGHTS.length - 1, (u, v) => { const y = rows(v); return nose(1 - (1 - lampEnd(y)) * u, y); }, look);
  b.surface(16, 4, (u, v) => { const s = 1 - (1 - hood) * u; return nose(s, high + (shoulder(s) - high) * v); }, look);
  b.surface(5, 2, (u, v) => nose(hood * (1 - u), high + 0.012 * v), look);
  b.surface(1, 4, (u, v) => nose(LAMP.inner - (LAMP.inner + 0.03) * u, foot - 0.03 + (high + 0.03 - foot) * v), look); // between the glass and the grille
  // What is seen of all this with the hood open: a black cover from the grille back to the radiator and over the lamps,
  // and the backs of the frame of the grille, of the lamps, and of the paint under them.
  const black = { color: 0x1a1b1c };
  const back = LAMP.deep + 0.008;
  b.surface(22, 1, (u, v) => { const s = 1 - u; return nose(s, high + 0.0115, back * v); }, black);
  const { round, wide, top } = GRILLE;
  const cover = (s: number) => nose(s, undefined, lerp(-0.01, 0.014, (s + 0.08) / 0.06));
  for (const turned of [false, true]) {
    b.surface(8, 1, (u, v) => { const [x, , z] = cover(turned ? u - 1 : -u); return [x, high - 0.002, z + (-2.43 - z) * v]; }, black);
    b.surface(14, 1, (u, v) => {
      const [x, , z] = cover(turned ? -(u ** 2) : -((1 - u) ** 2));
      const edge = top - round + Math.sqrt(Math.max(0, round ** 2 - Math.max(0, x - wide + round) ** 2)) - 0.006;
      return [x, high - 0.002 + (Math.max(edge, high) - high) * v, z];
    }, black);
  }
  b.surface(1, 1, (u, v) => [0.48 + u * 0.12, 0.6 + v * (high - 0.602), -2.434], black);
  const well = (z: number) => { const d = z - FRONT_WHEEL; return WHEEL + Math.sqrt(Math.max(0, (ARCH + 0.03) ** 2 - d * d)); };
  b.surface(22, 3, (u, v) => { const low = Math.max(0.6, well(nose(u, undefined, back)[2])); return nose(u, low + (high + 0.0115 - low) * v, back); }, black);
  b.surface(4, 1, (u, v) => { const [x, y, z] = nose(0.25 * (1 - u), high - 0.002, back); return [x, y, z + (-2.36 - z) * v]; }, black);
  b.surface(16, 5, (u, v) => {
    const s = 1 - (1 - hood) * u;
    const [x, y, z] = nose(s, shoulder(s));
    return fenderTop(z, v, x, y);
  }, look);
  // Behind the seam where the corner meets the side.
  b.surface(1, 6, (u, v) => { const y = 0.745 + v * 0.395; const z = FENDER + 0.03 - u * 0.06; return [sideAt(y, z) - 0.006, y, z]; }, look);
  // The pieces have their corners in different places. A second layer just under the seams between them lets nothing through.
  for (const [y, s] of [[foot, lampTab(foot)], [low, lampEnd(low)], [high, lampEnd(high)]]) b.surface(16, 1, (u, v) => nose(1 - (1 - s - 0.01) * u, y - 0.012 + 0.024 * v, 0.003), look);
  // A bright rim round the glass covers the edge of the paint.
  const rim: V3[] = [];
  const run = (count: number, place: (t: number) => [number, number]) => { for (let i = 0; i < count; i++) { const [s, y] = place(i / count); rim.push(nose(s, y, -0.003)); } };
  run(6, (t) => [LAMP.inner, foot + (high - foot) * t]);
  run(16, (t) => [lerp(LAMP.inner, lampEnd(high), t), high]);
  run(5, (t) => { const y = high - (high - low) * t; return [lampEnd(y), y]; });
  run(10, (t) => [lerp(lampEnd(low), lampTab(low), t), low]);
  run(2, (t) => { const y = low - (low - foot) * t; return [lampTab(y), y]; });
  run(3, (t) => [lerp(lampTab(foot), LAMP.inner, t), foot]);
  rim.push(rim[0]);
  b.pipe(rim, 0.0058, { sides: 5, color: 0xb4b7ba, gloss: 0.7 });
}

/** Height, and place round the corner, of the two amber bulbs: in the tab, and at the side. */
export const AMBERS: [number, number][] = [[0.768, 0.085], [0.93, (lampAmber(0.93) + lampEnd(0.93)) / 2]];
/** The big round reflector of the headlamp. */
const BOWL = { s: find(0, 0.712), y: 0.91, wide: 0.09 };

/** The inside of the headlamp: ridged silver, a round reflector with its bulb, and an amber bulb on either side. */
export function frontHousing(b: Builder) {
  const { foot, low, high, deep, inner } = LAMP;
  const silver = { color: 0xb4b7ba, gloss: 0.6 };
  const ridge = (u: number, count: number) => Math.round(u * count) % 2;
  const floor = (count: number, y0: number, y1: number, end: (y: number) => number) => b.surface(count, 4, (u, v) => {
    const y = y0 + (y1 - y0) * v;
    return nose(end(y) + (inner - end(y)) * u, y, deep - 0.005 * ridge(u, count));
  }, { ...silver, tintAt: (u, v) => 0.5 + 0.22 * ridge(u, count) + 0.1 * v });
  floor(44, low, high, lampEnd);
  floor(12, foot, low, lampTab);
  // The walls: over it, under it, at the slanted ends, and beside the grille.
  const across = (y: number, from: number, to: number, count: number, up: boolean, color: number) => b.surface(count, 1, (u, v) => nose(to + (from - to) * u, y, deep * (up ? v : 1 - v)), { ...silver, color });
  across(low, lampTab(low), lampEnd(low), 14, true, 0x8e9194);
  across(foot, inner, lampTab(foot), 4, true, 0x8e9194);
  across(high, inner, lampEnd(high), 18, false, 0x6e7174);
  const upright = (y0: number, y1: number, at: (y: number) => number, toGrille: boolean, color = 0x808386, from = 0) => b.surface(1, 4, (u, v) => {
    const y = y0 + (y1 - y0) * v;
    return nose(at(y), y, from + (deep - from) * (toGrille ? 1 - u : u));
  }, { ...silver, color });
  upright(low, high, lampEnd, false);
  upright(foot, low, lampTab, false);
  upright(foot, high, () => inner, true);
  // Between the clear and the amber part.
  for (const s of [0.004, -0.004]) upright(low, high, (y) => lampAmber(y) + s, s > 0, 0xb9bcbf, 0.006);
  b.surface(1, 4, (u, v) => { const y = low + (high - low) * v; return nose(lampAmber(y) + 0.004 - 0.008 * u, y, 0.006); }, { ...silver, color: 0xd0d3d5 });
  b.surface(6, 1, (u, v) => nose(lerp(lampTab(low), inner, u), low - 0.003 + 0.006 * v), { ...silver, color: 0xd0d3d5 });
  for (const up of [true, false]) across(low + (up ? 0.003 : -0.003), inner, lampTab(low), 6, up, 0x9a9da0);
  // The reflector is a round dish of many flat pieces, with a bulb behind a small cap.
  const dish = new Builder(onSheet(PLAIN));
  const { wide } = BOWL;
  dish.surface(24, 4, (u, v) => {
    const [a, r] = [u * Math.PI * 2, 0.012 + (wide - 0.012) * (1 - v)];
    return [Math.cos(a) * r, -Math.sin(a) * r, 0.034 - 0.05 * (r / wide) ** 2];
  }, { color: 0xd3d6d8, gloss: 0.75, tintAt: (u, v) => 0.62 + 0.3 * ((Math.round(u * 24) + Math.round(v * 4)) % 2) + 0.08 * v });
  dish.surface(18, 2, (u, v) => { // its back, seen from the side
    const [a, r] = [-u * Math.PI * 2, 0.03 + (wide - 0.03) * (1 - v)];
    return [Math.cos(a) * r, -Math.sin(a) * r, 0.043 - 0.05 * (r / wide) ** 2];
  }, { color: 0x8e9194, gloss: 0.4 });
  dish.add(new TorusGeometry(wide, 0.0045, 5, 26), { at: [0, 0, -0.016], color: 0xd8dbdd, gloss: 0.8 });
  dish.ball(0.017, [0, 0, 0.012], { sides: 12, color: 0xf2f4f2, gloss: 0.7 }).ball(0.0135, [0, 0, -0.004], { sides: 10, scale: [1, 1, 0.7], color: 0x777b7e, gloss: 0.8 });
  b.join(dish, nose(BOWL.s, BOWL.y, 0.034), [0, facing(BOWL.s), 0]);
  for (const [y, s] of AMBERS) b.ball(0.017, nose(s, y, 0.04), { sides: 10, color: 0xe8a860, gloss: 0.6 }).ball(0.011, nose(s, y, 0.058), { sides: 8, color: 0x5c5f62, gloss: 0.5 });
}

/** A piece of the glass of the headlamp, a little proud of the paint and rounded over toward the rim. */
export function lampGlass(b: Builder, part: 'clear' | 'side' | 'tab', look: { color: number; tintAt?: (y: number, s: number) => number }, out = 0.006) {
  const heights = part === 'tab' ? [LAMP.foot, LAMP.foot + 0.006, 0.768, LAMP.low] : HEIGHTS;
  const rows = along(heights);
  const [from, to] = { clear: [() => LAMP.inner, lampAmber], side: [lampAmber, lampEnd], tab: [() => LAMP.inner, lampTab] }[part];
  const cols = along(part === 'clear' ? [0, 0.02, ...steps(0.02, 1, 10), 1] : [0, 0.15, 0.4, 0.65, 0.88, 1]);
  const place = (u: number, v: number): [number, number] => { const y = rows(v); return [y, to(y) + (from(y) - to(y)) * cols(u)]; };
  b.surface(part === 'clear' ? 12 : 5, heights.length - 1, (u, v) => {
    const [y, s] = place(u, v);
    const end = part === 'tab' ? lampTab(y) : lampEnd(y);
    const top = part === 'tab' ? 1 : (LAMP.high - y) / 0.007;
    const bottom = part === 'tab' ? (y - LAMP.foot) / 0.006 : s < lampTab(LAMP.low) ? 1 : (y - LAMP.low) / 0.007;
    return nose(s, y, -out * Math.min(1, Math.max(0, Math.min(top, bottom, (s - LAMP.inner) / 0.012, (end - s) / 0.02))));
  }, { color: look.color, tintAt: look.tintAt && ((u, v) => look.tintAt!(...place(u, v))) });
}

export function frontCover(b: Builder) {
  // Clear glass takes a little of the light, except where the sky shines in it.
  lampGlass(b, 'clear', { color: 0xf3f7f9, tintAt: (y, s) => 0.84 + 0.16 * Math.exp(-(((s + (y - 0.9) * 0.9 - 0.42) / 0.05) ** 2)) });
  lampGlass(b, 'side', { color: 0xff9a34 });
  lampGlass(b, 'tab', { color: 0xff9a34 });
}

/** A strip along the front, from `from` to `to` on the curve: `shape` gives how far out it is, and how high, from its lower edge up. */
function strip(b: Builder, [from, to, across]: [number, number, number], up: number, shape: (v: number, s: number) => [number, number], look: { color: number; gloss?: number }) {
  b.surface(across, up, (u, v) => {
    const s = to + (from - to) * u;
    const [out, y] = shape(v, s);
    const [x, , z] = nose(s, undefined, -out);
    return [x, y, z];
  }, look);
}

/** The grille: a thick bright frame, three bars with a plain badge between two uprights, and black mesh. */
export function front(b: Builder) {
  const at = (x: number, y: number, out: number): V3 => { const [px, , pz] = nose(x / FACE - 1, undefined, -out); return [px, y, pz]; };
  const chrome = { color: 0xb2b5b8, gloss: 0.92 };
  const { low, top: high, wide, round } = GRILLE;
  // The paint under it, and the dark behind it.
  b.surface(10, 3, (u, v) => nose(-u, 0.62 + v * (low + 0.02 - 0.62)), { color: PAINT, gloss: GLOSS });
  b.surface(8, 1, (u, v) => at(0.56 * (1 - u), low + 0.01 + v * 0.3, -0.055), { color: 0x0b0c0d });
  // The frame, drawn once round its right-hand half from the middle of the bottom to the middle of the top.
  const ring: [number, number, number, number][] = []; // the middle of the bend, and which way is out
  const [cx, bottom, top] = [wide - round, low + round, high - round];
  for (let i = 0; i <= 7; i++) ring.push([(cx * i) / 7, bottom, 0, -1]);
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); ring.push([cx, bottom, Math.sin(a), -Math.cos(a)]); }
  for (let i = 1; i <= 3; i++) ring.push([cx, bottom + ((top - bottom) * i) / 3, 1, 0]);
  for (let i = 1; i <= 5; i++) { const a = (i / 5) * (Math.PI / 2); ring.push([cx, top, Math.cos(a), Math.sin(a)]); }
  for (let i = 1; i <= 7; i++) ring.push([cx * (1 - i / 7), top, 0, 1]);
  const way = [0, 1, 2, 3].map((k) => along(ring.map((r) => r[k])));
  b.surface(ring.length - 1, 10, (u, v) => {
    const [mx, my, dx, dy] = way.map((f) => f(u));
    const broad = 0.05 + (dy > 0 ? 0.015 : 0.014) * dy;
    const r = round - broad * (1 - v);
    const bulge = Math.sin(v * Math.PI) ** 0.5;
    // Its outer edge goes into the paint, but stays in front of the hood, which has to pass.
    const edge = v < 0.5 ? -0.056 : lerp(-0.014, 0.012, (dy - 0.3) / 0.6);
    return at(Math.max(0, mx + dx * r), my + dy * r, edge * (1 - bulge) + bulge * (0.05 + 0.012 * v * Math.max(0, dy)));
  }, chrome);
  const bar = (y: number, tall: number, out: number) => b.surface(7, 6, (u, v) => {
    const a = (v - 0.5) * Math.PI;
    return at(0.408 * (1 - u), y + (Math.sin(a) * tall) / 2, -0.03 + out * Math.cos(a) ** 0.6);
  }, chrome);
  for (const y of [0.795, 0.888, 0.98]) bar(y, 0.05, 0.058);
  b.surface(6, 4, (u, v) => { const a = (u - 0.5) * Math.PI; return at(0.42 - Math.sin(a) * 0.019, 0.726 + v * 0.284, -0.04 + 0.078 * Math.cos(a) ** 0.6); }, chrome);
  b.box([0.036, 0.003, 0.07], at(0.42, 1.0095, -0.002), { ...chrome, turn: [0, facing(-0.3), 0] }); // closes its upper end
  // Black mesh beside the uprights, and ribs behind the bars.
  for (let i = 0; i < 10; i++) b.box([0.115, 0.006, 0.012], at(0.493, 0.752 + i * 0.027, -0.02), { color: 0x26282a, gloss: 0.2, turn: [0, facing(-0.18), 0] });
  for (let i = 0; i < 4; i++) b.box([0.006, 0.26, 0.012], at(0.454 + i * 0.026, 0.875, -0.022), { color: 0x222426, gloss: 0.2, turn: [0, facing(-0.18), 0] });
  for (const x of [0.07, 0.17, 0.27, 0.36]) b.box([0.008, 0.26, 0.02], at(x, 0.875, -0.032), { color: 0x1d1f21 });
  for (const y of [0.748, 0.842, 0.934, 1.003]) b.surface(6, 1, (u, v) => at(0.42 * (1 - u), y - 0.004 + v * 0.008, -0.03), { color: 0x2a2c2e });
  // Half of the badge; the other half is its mirror image.
  const oval = (size: number, out: number, thick: number, color: number, gloss: number) => b.surface(14, 4, (u, v) => {
    const [a, r] = [-Math.PI / 2 + u * Math.PI, Math.cos((v * Math.PI) / 2) ** 0.35];
    return [Math.cos(a) * 0.125 * size * r, 0.888 - Math.sin(a) * 0.058 * size * r, noseAt(0) - out - thick * Math.sin((v * Math.PI) / 2)];
  }, { color, gloss });
  oval(1, 0.024, 0.026, 0xb9bcbf, 0.85);
  oval(0.84, 0.044, 0.01, 0x223049, 0.55);
}

/** Bumper with pads and fog lamps, and the black parts under it. */
export function bumper(b: Builder) {
  const end = find(2, -2.29);
  const pads = 0.585 / FACE - 1;
  const chrome = { color: 0x94979a, gloss: 0.93 };
  const [middle, tall] = [0.53, 0.105];
  // Its section: flat in front, and rounded over into the body above and below. Thinner toward the wheel.
  const section = (a: number, s: number): [number, number] => {
    const out = 0.108 * Math.cos(a) ** 0.4 * (1 - 0.3 * ease(0.62, end, s));
    return [-0.034 + out, middle + tall * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.62];
  };
  strip(b, [pads, end, 22], 14, (v, s) => section((v - 0.5) * Math.PI, s), chrome);
  // Closed at both ends, so that nobody looks into it.
  for (const [s, outward] of [[end, true], [pads, false]] as const) b.surface(1, 10, (u, v) => {
    const [out, y] = section((v - 0.5) * Math.PI, s);
    const [x, , z] = nose(s, undefined, -(-0.05 + (out + 0.05) * (outward ? u : 1 - u)));
    return [x, y, z];
  }, { color: 0x5c5f62, gloss: 0.5 });
  // Between the lamps only its upper edge is bright.
  const lip = 0.52;
  strip(b, [-1, pads, 8], 8, (v, s) => (v < 0.12 ? [-0.03 + (section(lip, s)[0] + 0.03) * (v / 0.12), section(lip, s)[1]] : section(lip + (Math.PI / 2 - lip) * ((v - 0.12) / 0.88), s)), chrome);
  strip(b, [pads - 0.03, pads + 0.03, 2], 8, (v, s) => { const [out, y] = section(lip + (Math.PI / 2 - lip) * v, s); return [out - 0.003, y]; }, chrome); // under the seam
  // Dark behind the opening, with three slats, and a pad on either side of it.
  strip(b, [-1, end, 20], 1, (v) => [-0.03, 0.29 + v * 0.34], { color: 0x0a0b0c });
  strip(b, [end, -1, 20], 1, (v) => [-0.045, 0.29 + v * 0.42], { color: 0x0a0b0c }); // and from behind, past the wheel
  for (const y of [0.475, 0.51, 0.545]) strip(b, [-1, -0.56, 4], 4, (v) => { const a = (v - 0.5) * Math.PI; return [-0.03 + 0.05 * Math.cos(a) ** 0.5, y + 0.008 * Math.sin(a)]; }, { color: 0x1e2022, gloss: 0.15 });
  b.surface(10, 8, (u, v) => {
    const soft = (t: number) => Math.max(0, 1 - Math.abs(2 * t - 1) ** 8) ** 0.4;
    const [x, , z] = nose(-0.59 + (pads - 0.005 + 0.59) * (1 - u), undefined, 0.03 - 0.122 * soft(u) * soft(v));
    return [x, 0.438 + v * 0.155, z];
  }, { color: 0x232527, gloss: 0.22 });
  // The black part under it: a rolled upper edge, leaning back to the bottom, closed at the end.
  const under = (v: number, s: number): [number, number] => {
    const [t, thin] = [v / 0.85, 1 - 0.3 * ease(0.62, end, s)];
    if (v > 0.85) return [0.062 * thin - 0.09 * ((v - 0.85) / 0.15), 0.448];
    return [(0.062 - 0.05 * (1 - t) ** 1.5) * thin, 0.315 + 0.133 * t];
  };
  strip(b, [-1, end, 26], 8, under, { color: 0x1b1c1e, gloss: 0.12 });
  strip(b, [-1, end, 26], 1, (v) => [-0.08 + v * 0.092, 0.315], { color: 0x101112 });
  b.surface(1, 6, (u, v) => { const [out, y] = under(v * 0.85, end); const [x, , z] = nose(end, undefined, 0.05 - (out + 0.05) * u); return [x, y, z]; }, { color: 0x151617 });
  // The air dam, seen from both sides.
  for (const back of [false, true]) strip(b, back ? [-0.02, -1, 8] : [-1, -0.02, 8], 2, (v) => [-0.07 - 0.02 * (1 - v) - (back ? 0.012 : 0), 0.225 + v * 0.1], { color: 0x161718 });
  // A tow hook in a dark hollow.
  const hook = -0.27;
  const [hx, , hz] = nose(hook, undefined, -0.047);
  const tow = new Builder(onSheet(PLAIN));
  tow.surface(18, 2, (u, v) => { const a = u * Math.PI * 2; const r = 1 - v; return [Math.cos(a) * 0.07 * r, -Math.sin(a) * 0.027 * r, -0.004 - 0.004 * (1 - Math.abs(2 * v - 1))]; }, { color: 0x060607 });
  tow.pipe([[0.034, -0.004, 0.02], [0.034, -0.006, -0.02], [0.022, -0.007, -0.038], [-0.022, -0.007, -0.038], [-0.034, -0.006, -0.02], [-0.034, -0.004, 0.02]], 0.0085, { sides: 7, color: 0x8d9093, gloss: 0.55 });
  b.join(tow, [hx, 0.392, hz], [-14, facing(hook), 0]);
  // A fog lamp: a black cup on the bumper with a silver dish, a bulb and a clear glass.
  const fog = new Builder(onSheet(PLAIN));
  const spot = find(0, 0.7);
  fog.lathe([[0.071, -0.02], [0.071, 0.004], [0.067, 0.011], [0.061, 0.012], [0.056, 0.006], [0.053, -0.006], [0.052, -0.014]], [0, 0, 0], { sides: 26, turn: [-90, 0, 0], color: 0x1c1d1f, gloss: 0.35 });
  fog.surface(18, 3, (u, v) => {
    const [a, r] = [u * Math.PI * 2, 0.053 * (1 - v)];
    return [Math.cos(a) * r, -Math.sin(a) * r, -0.0015 - 0.006 * (r / 0.053) ** 2];
  }, { color: 0xc9ccce, gloss: 0.7, tintAt: (u, v) => 0.55 + 0.35 * ((Math.round(u * 18) + Math.round(v * 3)) % 2) });
  fog.ball(0.013, [0, 0, -0.005], { sides: 10, color: 0xeef1ef, gloss: 0.7 });
  const [fx, , fz] = nose(spot, undefined, -0.0745);
  b.join(fog, [fx, middle, fz], [0, facing(spot), 0]);
}
