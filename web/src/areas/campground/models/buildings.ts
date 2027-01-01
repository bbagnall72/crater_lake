import { CircleGeometry, Color, IcosahedronGeometry, Vector3, type ColorRepresentation } from 'three';
import { Builder, type Uv } from '../../../engine/build';
import type { V3 } from '../../../engine/shapes';
import type { Block, Model, Models } from './model';

// ---- The sheet, made by tools/art/camp_buildings.py: left, top, width and height in dots ----

const [WIDE, HIGH] = [2048, 1024];
const PARTS = {
  welcome: [8, 654, 384, 216], map: [408, 654, 352, 216], door: [776, 654, 104, 216], window: [896, 654, 144, 184], stock: [1056, 654, 320, 200],
  basket: [1392, 654, 200, 200], flowers: [1608, 654, 224, 200], caravan_door: [1848, 654, 92, 212], log_end: [1956, 654, 64, 64], mesh: [1956, 734, 64, 64],
  white: [1956, 814, 64, 48], office_big: [8, 886, 344, 116], arrows: [368, 886, 256, 104], speed: [640, 886, 224, 36], office_small: [640, 938, 144, 48],
  hours: [880, 886, 144, 96], man: [1040, 886, 84, 120], woman: [1140, 886, 84, 120], aircon: [1240, 886, 136, 100], caravan_window: [1392, 886, 152, 88],
  roller: [1560, 886, 176, 124], keys: [1752, 886, 136, 104], concrete: [1904, 886, 120, 120],
} as const;
export type Part = keyof typeof PARTS;
/** Strips that repeat sideways: top and height in dots, and how many metres they are long and high. */
const STRIPS = {
  logs: { top: 8, dots: 160, long: 9.2, tall: 0.72 },
  clap: { top: 184, dots: 96, long: 9.6, tall: 0.45 },
  tin: { top: 296, dots: 56, long: 8.2, tall: 1 },
  plank: { top: 368, dots: 112, long: 10.24, tall: 0.56 },
  shingle: { top: 496, dots: 96, long: 17, tall: 0.8 },
  timber: { top: 608, dots: 30, long: 9, tall: 0.2 },
} as const;
export type Strip = keyof typeof STRIPS;
/** The centre of the painted door knob at (96, 115) in the 104 × 216 door picture, measured from the lower left. */
export const DOOR_CIRCLE = [96 / 104, 1 - 115 / 216] as const;

/** Lays one thing of the sheet over a surface. `from` and `to` take only some of its height, counted from the top. */
export const part = (name: Part, from = 0, to = 1) => (u: number, v: number): [number, number] => {
  const [x, y, w, h] = PARTS[name];
  return [(x + u * w) / WIDE, (y + (from + (to - from) * (1 - v)) * h) / HIGH];
};
/** The place on a strip for metres along it, and 0 to 1 up it. */
export const onStrip = (name: Strip, along: number, up: number): [number, number] => {
  const { top, dots, long } = STRIPS[name];
  return [along / long, (top + dots * (1 - up)) / HIGH];
};
/** For whatever only has its own colour. */
const PLAIN: Uv = () => [(PARTS.white[0] + 32) / WIDE, (PARTS.white[1] + 24) / HIGH];
export const newSheet = () => new Builder(PLAIN);

/** Adds the light that floors and walls throw back, which the light of the place does not know about. */
export function bounced(b: Builder, change: (at: Vector3, normal: Vector3, light: Color) => Color) {
  const shade = b.shade.bind(b);
  b.shade = (light, from, to) => shade((at, normal) => change(at, normal, new Color().copy(light(at, normal) as Color)), from, to);
  return b;
}

// ---- Tools that office.ts uses too ----

/** One wall of a house: metres from its left end as seen from outside, metres up, and metres out of it. */
export interface Wall { at: (along: number, up: number, out: number) => V3; size: (along: number, up: number, out: number) => V3; long: number; turn: number }
/** The four walls of a house: 0 is the front (+z), 1 looks to +x, 2 is the back, 3 looks to -x. */
export function wallOf(side: number, half: [number, number], z = 0): Wall {
  const [hx, hz] = half;
  const across = side % 2 === 1;
  return {
    long: 2 * (across ? hz : hx),
    turn: side * 90,
    size: (a, y, o) => (across ? [o, y, a] : [a, y, o]),
    at: (a, y, o) => [[a - hx, y, z + hz + o], [hx + o, y, z + hz - a], [hx - a, y, z - hz - o], [-hx - o, y, z - hz + a]][side] as V3,
  };
}

/** A hole in a wall, in the metres of that wall. */
export interface Hole { from: number; to: number; low: number; high: number }
export interface Spread { color?: ColorRepresentation; cell?: number; holes?: Hole[]; from?: number; to?: number; gloss?: number; shift?: number; /** Where the wall begins and ends at a height. */ narrow?: (up: number) => [number, number] }

/** What is left of a line when the holes that touch this height are taken out. */
export function gaps(from: number, to: number, low: number, high: number, holes: Hole[]): [number, number][] {
  const out: [number, number][] = [];
  let start = from;
  for (const h of holes.filter((q) => q.low < high - 1e-4 && q.high > low + 1e-4).sort((p, q) => p.from - q.from)) {
    if (h.from > start + 1e-4) out.push([start, h.from]);
    start = Math.max(start, h.to);
  }
  if (to > start + 1e-4) out.push([start, to]);
  return out;
}

/** Covers a flat piece with a strip, row upon row. `place` gives the place for metres along and up. */
export function cover(b: Builder, strip: Strip, long: number, low: number, high: number, place: (along: number, up: number) => V3, look: Spread = {}) {
  const { color, cell = 0.9, holes = [], gloss, shift = 0, narrow = () => [look.from ?? 0, look.to ?? long] } = look;
  const { tall } = STRIPS[strip];
  const ys = [low, high, ...holes.flatMap((h) => [h.low, h.high])];
  for (let y = low + tall; y < high - 0.02; y += tall) ys.push(y);
  const rows = [...new Set(ys.map((y) => Math.round(y * 1e4) / 1e4))].filter((y) => y >= low - 1e-4 && y <= high + 1e-4).sort((p, q) => p - q);
  // With holes, every row is cut at the same places: corners that do not meet would let the sky glitter through.
  const edges = holes.flatMap((h) => [h.from, h.to]);
  const cuts = [...edges, ...Array.from({ length: Math.round(long / cell) - 1 }, (_, i) => ((i + 1) * long) / Math.round(long / cell)).filter((x) => edges.every((e) => Math.abs(e - x) > cell * 0.45))].sort((p, q) => p - q);
  const pieces = ([x0, x1]: [number, number]) => {
    if (!holes.length) return [[x0, x1]];
    const all = [x0, ...cuts.filter((x) => x > x0 + 1e-4 && x < x1 - 1e-4), x1];
    return all.slice(1).map((x, i) => [all[i], x]);
  };
  for (let i = 1; i < rows.length; i++) {
    const [y0, y1] = [rows[i - 1], rows[i]];
    const row = Math.floor((y0 - low + 1e-3) / tall);
    const up = (y: number) => (y - low) / tall - row;
    const [[l0, r0], [l1, r1]] = [narrow(y0), narrow(y1)];
    for (const [x0, x1] of gaps(l0, r0, y0, y1, holes).flatMap(pieces)) {
      const at = (u: number, v: number) => {
        const a = x0 + (x1 - x0) * u;
        const inTop = l1 + ((a - l0) / (r0 - l0)) * (r1 - l1);
        return a + (inTop - a) * v;
      };
      b.surface(Math.max(1, Math.round((x1 - x0) / cell)), 1, (u, v) => place(at(u, v), y0 + (y1 - y0) * v), {
        color, gloss, uvAt: (u, v) => onStrip(strip, at(u, v) + row * 2.7 + shift, up(y0 + (y1 - y0) * v)),
      });
    }
  }
}

/** A flat sheet from its lower left corner to its lower right and its upper left one, seen from outside: a roof, or what is under it. */
export function slope(b: Builder, strip: Strip, [left, right, top]: [V3, V3, V3], look: Spread = {}) {
  const [o, x, y] = [left, right, top].map((p) => new Vector3(...p));
  x.sub(o); y.sub(o);
  const [long, high] = [x.length(), y.length()];
  const place = (a: number, up: number) => o.clone().addScaledVector(x, a / long).addScaledVector(y, up / high).toArray();
  // Tin is drawn out over the whole height, because its picture only has lines that way.
  if (strip === 'tin') b.surface(Math.round(long / (look.cell ?? 0.9)), Math.max(1, Math.round(high / (look.cell ?? 0.9))), (u, v) => place(u * long, v * high), { ...look, uvAt: (u, v) => onStrip('tin', u * long, v) });
  else cover(b, strip, long, 0, high, place, look);
}

/** Two folded edges over the ridge of a roof. */
export function ridgeCap(b: Builder, axis: 'x' | 'z', half: number, [y, z]: [number, number], pitch: number, color: ColorRepresentation) {
  const w = 0.13;
  for (const s of [-1, 1]) {
    const [p, q] = axis === 'x' ? [-s * half, s * half] : [s * half, -s * half];
    const at = (along: number, out: number): V3 => (axis === 'x' ? [along, y + 0.022 - out * pitch, z + s * out] : [s * out, y + 0.022 - out * pitch, z + along]);
    b.quad([at(p, w), at(q, w), at(q, 0), at(p, 0)], { color, gloss: 0.15 });
  }
}

/** A sawn piece of wood with the grain along its longest side, or a painted one, which shows less of it. */
let next = 0;
export function beam(b: Builder, size: V3, at: V3, { color = 0xffffff, turn, painted }: { color?: ColorRepresentation; turn?: V3; painted?: boolean } = {}) {
  const long = size.indexOf(Math.max(...size));
  const from = (next = (next * 7 + 3) % 97) / 11;
  const row = (next % 5) / 5 * 0.6;
  return b.box(size, at, {
    color, turn,
    uv: (p, f) => {
      const [a, n] = [p.toArray(), f.toArray().map(Math.abs)];
      const facing = n.indexOf(Math.max(...n));
      const across = facing === long ? (long + 1) % 3 : 3 - facing - long;
      const along = facing === long ? 3 - facing - across : long;
      if (painted) return onStrip('clap', from + a[along], 0.36 + 0.24 * (a[across] / size[across] + 0.5));
      return onStrip('timber', from + a[along], row + 0.4 * (a[across] / size[across] + 0.5));
    },
  });
}

/** A round pole between two places, open at its ends. */
export function pole(b: Builder, from: V3, to: V3, radius: number, { color = 0xffffff, sides = 8, strip = 'timber' as Strip | null, gloss = 0, cells = 1 } = {}) {
  const [p, q] = [new Vector3(...from), new Vector3(...to)];
  const way = q.clone().sub(p);
  const long = way.length();
  way.normalize();
  const side = new Vector3(0, 1, 0).cross(way);
  if (side.lengthSq() < 0.01) side.set(1, 0, 0);
  side.normalize();
  const up = way.clone().cross(side);
  const shift = Math.abs(from[0] * 3.1 + from[1] * 1.7 + from[2] * 2.3);
  return b.surface(sides, cells, (u, v) => {
    const t = u * Math.PI * 2;
    return p.clone().lerp(q, v).addScaledVector(side, Math.cos(t) * radius).addScaledVector(up, Math.sin(t) * radius).toArray();
  }, { color, gloss, ...(strip && { uvAt: (u: number, v: number) => onStrip(strip, shift + v * long, 0.05 + 0.9 * Math.abs(2 * u - 1)) }) });
}

/** A round slice that looks along `turn` degrees about y (0 is +z), or straight up. */
export function disc(b: Builder, name: Part | null, radius: number, at: V3, turn: number | 'up', { color = 0xffffff as ColorRepresentation, sides = 8, gloss = 0 } = {}) {
  return b.add(new CircleGeometry(radius, sides), {
    at, turn: turn === 'up' ? [-90, 0, 0] : [0, turn, 0], color, gloss,
    ...(name && { uv: (p: Vector3) => part(name)(0.5 + (p.x / radius) * 0.48, 0.5 + (p.y / radius) * 0.48) }),
  });
}

/** Something of the sheet, flat on a wall. */
export function stick(b: Builder, wall: Wall, name: Part, [a0, a1]: [number, number], [y0, y1]: [number, number], out: number, piece: { color?: ColorRepresentation; gloss?: number; uvAt?: (u: number, v: number) => [number, number]; cells?: [number, number] } = {}) {
  return b.quad([wall.at(a0, y0, out), wall.at(a1, y0, out), wall.at(a1, y1, out), wall.at(a0, y1, out)], { uvAt: part(name), ...piece });
}
/** The same with a board behind it. */
export function plate(b: Builder, wall: Wall, name: Part, a: [number, number], y: [number, number], out: number, { deep = 0.04, back = 0x6b4a30, rim = 0, painted, ...piece }: { painted?: boolean; deep?: number; back?: ColorRepresentation; rim?: number; color?: ColorRepresentation; gloss?: number } = {}) {
  beam(b, wall.size(a[1] - a[0] + 2 * rim, y[1] - y[0] + 2 * rim, deep), wall.at((a[0] + a[1]) / 2, (y[0] + y[1]) / 2, out + deep / 2), { color: back, painted });
  return stick(b, wall, name, a, y, out + deep + 0.006, piece);
}

/** Plants cut out of the sheet, standing crosswise. They are lit like the ground, or they would be dark on one side. */
export function plants(b: Builder, name: 'basket' | 'flowers', [x, y, z]: V3, wide: number, high: number, turn = 20, cards = 2, color: ColorRepresentation = 0xffffff) {
  const first = b.corners;
  for (let i = 0; i < cards * 2; i++) {
    const t = ((turn + (i * 180) / cards) * Math.PI) / 180;
    const [c, s] = [(Math.cos(t) * wide) / 2, (Math.sin(t) * wide) / 2];
    b.quad([[x - c, y, z + s], [x + c, y, z - s], [x + c, y + high, z - s], [x - c, y + high, z + s]], { color, uvAt: part(name) });
  }
  for (let i = first; i < b.corners; i++) b.normals.splice(i * 3, 3, 0, 1, 0);
}

/** A field stone. */
export function stone(b: Builder, size: V3, at: V3, turn: number, color: ColorRepresentation) {
  const rock = new IcosahedronGeometry(0.5, 0);
  // Worn round: the light goes softly around it.
  rock.setAttribute('normal', rock.getAttribute('position').clone());
  return b.add(rock, { at, scale: size, turn: [turn * 0.3, turn, 0], color, uv: (p) => part('concrete')(0.5 + p.x * 0.8, 0.5 + p.y * 0.8 + p.z * 0.4) });
}

/** The block of a tilted roof between a lower and an upper edge that run along `axis`. */
export function roofBlock(axis: 'x' | 'z', long: number, middle: number, [low, lowY]: [number, number], [high, highY]: [number, number], thick = 0.05): Block {
  const [run, rise] = [high - low, highY - lowY];
  const tilt = (Math.atan(rise / run) * 180) / Math.PI;
  const wide = Math.hypot(run, rise);
  const [m, y] = [(low + high) / 2, (lowY + highY) / 2 - thick / 2 - 0.02];
  return axis === 'x' ? { box: [long, thick, wide], at: [middle, y, m], turn: [-tilt, 0, 0], shade: true } : { box: [wide, thick, long], at: [m, y, middle], turn: [0, 0, tilt], shade: true };
}

/** A strip of poured concrete along a wall, from the ground up. */
export function footing(b: Builder, wall: Wall, high: number, out = -0.02) {
  const n = Math.round(wall.long / 1.2);
  for (let i = 0; i < n; i++) stick(b, wall, 'concrete', [(i * wall.long) / n, ((i + 1) * wall.long) / n], [0, high], out, { color: 0xc9c6c0, uvAt: part('concrete', (i % 3) * 0.25, (i % 3) * 0.25 + 0.3) });
}

/** A railing of round or square sticks between two places on a floor. */
export function railing(b: Builder, from: V3, to: V3, count: number, { color = 0xffffff as number, thick = 0.045, high = 0.9, painted = false } = {}) {
  const [p, q] = [new Vector3(...from), new Vector3(...to)];
  const long = p.distanceTo(q);
  const x = Math.abs(to[0] - from[0]) > Math.abs(to[2] - from[2]);
  const middle = p.clone().lerp(q, 0.5);
  for (const [y, w, h] of [[high, 0.09, 0.05], [0.14, 0.06, 0.05]]) beam(b, x ? [long, h, w] : [w, h, long], [middle.x, middle.y + y, middle.z], { color, painted });
  for (let i = 0; i < count; i++) {
    const at = p.clone().lerp(q, (i + 0.5) / count);
    pole(b, [at.x, at.y + 0.16, at.z], [at.x, at.y + high - 0.02, at.z], thick / 1.7, { color: painted ? 0xd6d2c6 : color, sides: 4, strip: painted ? null : 'timber' });
  }
}

// ---- Cottages ----

const TRIM = 0xe9e6dc;
const DECK = 0xaba59c;

/** Its windows: the wall, metres from the left end of it, half the width, and the height of the foot. All are 1.08 m high. */
const COTTAGE = { half: [2.2, 1.85] as [number, number], z: -0.75, windows: [[0, 0.95, 0.42, 1.12], [0, 3.45, 0.42, 1.12], [1, 1.0, 0.38, 1.2], [1, 2.7, 0.38, 1.2], [3, 1.0, 0.38, 1.2], [3, 2.7, 0.38, 1.2], [2, 1.2, 0.42, 1.2], [2, 3.2, 0.42, 1.2]] as const };
/** A pane that light can come out of: its middle, half its width and height, and the way it looks, in degrees. */
export interface Pane { at: V3; half: [number, number]; turn: number; caravan: boolean }
/** The panes of a cottage or a trailer, inside the frames that are on the picture. */
export function panesOf(name: string): Pane[] {
  if (name.startsWith('cottage')) return COTTAGE.windows.map(([side, a, w, low]) => {
    const wall = wallOf(side, COTTAGE.half, COTTAGE.z);
    return { at: wall.at(a, low + 0.545, 0.05), half: [w * 0.835, 0.465], turn: wall.turn, caravan: false };
  });
  const { outline, windows } = TRAILERS[name as keyof typeof TRAILERS];
  const [, front, back] = outline[0];
  return windows.map(({ side, z, w, y }) => {
    const wall = side < 2 ? wallOf(side ? 3 : 1, [1.2, 0]) : wallOf(side === 2 ? 0 : 2, [1.2, side === 2 ? front : -back]);
    const a = side < 2 ? (side ? z : -z) : 1.2;
    return { at: wall.at(a, (y[0] + y[1]) / 2, 0.03), half: [w * 0.455, (y[1] - y[0]) * 0.42], turn: wall.turn, caravan: true };
  });
}

export const COTTAGE_BULB: V3 = [0.68, 2.05, 1.21];
export const COTTAGE_LEAF = { wide: 0.88, high: 1.98, deep: 0.042, at: [-0.44, 0.38, 1.1] as V3 };
export const COTTAGE_KNOBS: [V3, V3] = [-1, 1].map((side): V3 =>
  [COTTAGE_LEAF.wide * DOOR_CIRCLE[0], COTTAGE_LEAF.high * DOOR_CIRCLE[1], side * 0.067]) as [V3, V3];
export const COTTAGE_DOORS: Record<string, number> = { cottage_white: 0x4c6f8c, cottage_grey: 0xb04a3c };

export function cottageLeaf() {
  const { wide, high, deep } = COTTAGE_LEAF;
  const b = newSheet().box([wide - 0.01, high, deep], [wide / 2, high / 2, 0], { color: 0xc8c4b9 });
  const z = deep / 2 + 0.001;
  const uv = part('door');
  b.quad([[0, 0, z], [wide, 0, z], [wide, high, z], [0, high, z]], { uvAt: uv });
  b.quad([[wide, 0, -z], [0, 0, -z], [0, high, -z], [wide, high, -z]], { uvAt: (u, v) => uv(1 - u, v) });
  for (const [x, y, end] of COTTAGE_KNOBS) {
    pole(b, [x, y, Math.sign(end) * z], [x, y, end], 0.013, { color: 0xa69261, sides: 6, strip: null });
    b.ball(0.028, [x, y, end], { color: 0xc9b381, sides: 8 });
  }
  return b;
}

/** A summer cottage of painted boards. The roof goes on over the porch, as on the picture of the beach. */
export function cottage(color: ColorRepresentation, { roof = 0x7d7a78 }: { roof?: ColorRepresentation } = {}): Model {
  const b = newSheet();
  const [[hx, hz], z] = [COTTAGE.half, COTTAGE.z];
  const [foot, floor, eave, ridge] = [0.3, 0.36, 2.88, 4.05];
  const [front, end] = [z + hz, 2.6];
  const pitch = 0.6;
  const walls = [0, 1, 2, 3].map((i) => wallOf(i, [hx, hz], z));
  const entry = { from: hx - 0.45, to: hx + 0.45, low: COTTAGE_LEAF.at[1], high: COTTAGE_LEAF.at[1] + COTTAGE_LEAF.high };
  walls.forEach((w, i) => {
    cover(b, 'clap', w.long, foot, eave, (a, y) => w.at(a, y, 0), { holes: i === 0 ? [entry] : [], color, shift: i * 2.3, cell: i === 2 ? 1.1 : 0.75 });
    cover(b, 'plank', w.long, 0, foot, (a, y) => w.at(a, y, -0.03), { color: 0x7d766c, cell: 2.2 });
    if (i % 2) cover(b, 'clap', w.long, eave, ridge - 0.06, (a, y) => w.at(a, y, 0), { color, shift: i, narrow: (y) => { const half = Math.min(hz, (ridge - 0.05 - y) / pitch); return [hz - half, hz + half]; } });
  });
  for (const x of [-hx, hx]) for (const s of [-1, 1]) beam(b, [0.14, eave - foot - 0.02, 0.14], [x - Math.sign(x) * 0.05, (eave + foot) / 2, z + s * (hz - 0.05)], { color: TRIM, painted: true });

  // The roof: down to the back, and at the front on over the porch, less steep.
  const [out, back, tip] = [hx + 0.3, z - hz - 0.3, end + 0.2];
  const at = (d: number) => ridge - Math.abs(d - z) * pitch;
  const low = at(front) - (tip - front) * 0.3;
  slope(b, 'shingle', [[-out, at(front), front], [out, at(front), front], [-out, ridge, z]], { color: roof, cell: 1.3 });
  slope(b, 'shingle', [[-out, low, tip], [out, low, tip], [-out, at(front), front]], { color: roof, cell: 1.3, shift: 5 });
  slope(b, 'shingle', [[out, at(back), back], [-out, at(back), back], [out, ridge, z]], { color: roof, cell: 1.3, shift: 3 });
  ridgeCap(b, 'x', out, [ridge, z], pitch, 0x4a4846);
  const under = 0xa99c8a;
  slope(b, 'plank', [[-out, at(front) - 0.05, front], [out, at(front) - 0.05, front], [-out, low - 0.05, tip]], { color: under, cell: 1.6 });
  b.quad([[out, ridge - 0.05, z], [-out, ridge - 0.05, z], [-out, at(back) - 0.05, back], [out, at(back) - 0.05, back]], { color: 0x6e665c });
  b.quad([[-out, ridge - 0.05, z], [out, ridge - 0.05, z], [out, at(front) - 0.05, front], [-out, at(front) - 0.05, front]], { color: 0x6e665c });
  // White boards along the edges of the roof.
  for (const x of [-out, out]) {
    for (const [z0, y0, z1, y1] of [[back, at(back), z, ridge], [z, ridge, front, at(front)], [front, at(front), tip, low]]) {
      beam(b, [0.035, 0.15, Math.hypot(z1 - z0, y1 - y0) + 0.02], [x, (y0 + y1) / 2 - 0.065, (z0 + z1) / 2], { color: TRIM, painted: true, turn: [(-Math.atan((y1 - y0) / (z1 - z0)) * 180) / Math.PI, 0, 0] });
    }
  }
  for (const [y, d] of [[low, tip], [at(back), back]]) beam(b, [out * 2 - 0.036, 0.12, 0.03], [0, y - 0.058, d - Math.sign(d) * 0.012], { color: TRIM, painted: true });

  // The porch.
  cover(b, 'plank', hx * 2, 0, end - front, (a, up) => [a - hx, floor, end - up], { color: DECK, cell: 1.1 });
  beam(b, [hx * 2 + 0.04, 0.16, 0.04], [0, floor - 0.09, end - 0.005], { color: DECK });
  for (const s of [-1, 1]) {
    beam(b, [0.04, 0.16, end - front], [s * hx, floor - 0.09, (end + front) / 2 - 0.03], { color: DECK });
    b.quad(s > 0 ? [[hx - 0.08, 0, end], [hx - 0.08, 0, front], [hx - 0.08, floor, front], [hx - 0.08, floor, end]] : [[-hx + 0.08, 0, front], [-hx + 0.08, 0, end], [-hx + 0.08, floor, end], [-hx + 0.08, floor, front]], { color: 0x16130f });
    for (const x of [hx - 0.07, 0.62]) beam(b, [0.1, low - floor - 0.06, 0.1], [s * x, (low + floor) / 2 - 0.03, end - 0.09], { color: TRIM, painted: true });
    railing(b, [s * (hx - 0.12), floor, end - 0.09], [s * 0.67, floor, end - 0.09], 8, { color: TRIM, painted: true });
    railing(b, [s * (hx - 0.07), floor, front + 0.01], [s * (hx - 0.07), floor, end - 0.14], 7, { color: TRIM, painted: true });
  }
  b.quad([[-hx, 0, end - 0.08], [hx, 0, end - 0.08], [hx, floor - 0.02, end - 0.08], [-hx, floor - 0.02, end - 0.08]], { color: 0x16130f });
  beam(b, [hx * 2 + 0.1, 0.14, 0.09], [0, low - 0.045, end - 0.09], { color: TRIM, painted: true });
  for (const [y, d] of [[0.24, 0.15], [0.12, 0.45]]) beam(b, [1.2, 0.04, 0.32], [0, y - 0.02, end + d + 0.02], { color: DECK });
  for (const s of [-1, 1]) beam(b, [0.05, 0.1, 0.6], [s * 0.52, 0.05, end + 0.3], { color: 0x8d8375 });

  // Door, windows and a lamp.
  const glaze = (i: number, a: number, y: number, w: number) => plate(b, walls[i], 'window', [a - w, a + w], [y, y + 1.08], 0, { back: TRIM, painted: true, rim: 0.08, gloss: 0.3 });
  for (const x of [-0.485, 0.485]) beam(b, [0.078, 2.04, 0.105], [x, floor + 1.025, front - 0.011], { color: TRIM, painted: true });
  beam(b, [1.05, 0.078, 0.105], [0, entry.high + 0.039, front - 0.011], { color: TRIM, painted: true });
  beam(b, [0.9, 0.02, 0.15], [0, floor + 0.01, front - 0.025], { color: 0x9a8c75 });

  // The inside faces are simple painted boards, with the same opening as the porch.
  const interior = newSheet();
  for (const [i, w] of walls.entries()) {
    const inside = i === 0 ? { ...entry, from: w.long - entry.to, to: w.long - entry.from } : null;
    cover(interior, 'clap', w.long, floor, eave - 0.15, (a, y) => w.at(w.long - a, y, -0.13),
      { color: 0xbeb3a0, holes: inside ? [inside] : [], cell: 0.74 });
  }
  cover(interior, 'plank', hx * 2, 0, hz * 2, (a, d) => [a - hx, floor, front - d], { color: 0xa28b70, cell: 1.1 });
  b.box([hx * 2, 0.045, hz * 2], [0, eave - 0.128, z], { color: 0x9c9182 });
  for (const [i, a, w, low] of COTTAGE.windows) glaze(i, a, low, w);
  // The lamp beside the door: a plate on the wall, and a lantern with a cap. Its bulb is in LAYOUT.lamps.
  const lampAt = (y: number, out: number): V3 => [COTTAGE_BULB[0], y, front + out];
  const iron = { color: 0x2a2a28, gloss: 0.25 };
  b.box([0.09, 0.2, 0.02], lampAt(2.06, 0.01), iron).box([0.025, 0.025, 0.09], lampAt(2.15, 0.06), iron);
  b.box([0.1, 0.13, 0.1], COTTAGE_BULB, { color: 0xfff0cf, gloss: 0.3 });
  b.box([0.14, 0.022, 0.14], lampAt(2.126, 0.11), iron).box([0.07, 0.03, 0.07], lampAt(2.15, 0.11), iron).box([0.12, 0.018, 0.12], lampAt(1.977, 0.11), iron);
  for (const x of [-0.052, 0.052]) for (const z of [-0.052, 0.052]) { const [px, py, pz] = lampAt(2.05, 0.11 + z); b.box([0.012, 0.14, 0.012], [px + x, py, pz], iron); }
  pole(b, [1.3, at(z - 0.8) - 0.1, z - 0.8], [1.3, ridge + 0.35, z - 0.8], 0.07, { color: 0x9a9c9c, strip: null, gloss: 0.35, sides: 7 });
  disc(b, null, 0.11, [1.3, ridge + 0.36, z - 0.8], 'up', { color: 0x7c7e7e });

  for (const look of [b, interior]) bounced(look, (p, _, light) => (p.z > front - 0.02 && p.z < end && p.y < 2.9 ? light.add(new Color(0.16, 0.15, 0.13)) : light.add(new Color(0.04, 0.04, 0.035))));
  const rail = (s: number, along: boolean): Block => (along
    ? { box: [0.07, 0.9, 1.35], at: [s * (hx - 0.07), floor + 0.47, 1.83], unseen: true }
    : { box: [1.45, 0.9, 0.07], at: [s * 1.37, floor + 0.47, end - 0.09], unseen: true });
  return {
    looks: { buildings: b }, interior,
    blocks: [
      { box: [hx * 2, floor, hz * 2], at: [0, floor / 2, z] },
      { box: [hx * 2, 0.14, hz * 2], at: [0, eave - 0.09, z] },
      { box: [hx * 2, eave - floor, 0.13], at: [0, (eave + floor) / 2, z - hz + 0.065] },
      ...[-1, 1].flatMap((side): Block[] => [
        { box: [0.13, eave - floor, hz * 2], at: [side * (hx - 0.065), (eave + floor) / 2, z] },
        { box: [hx - 0.45, eave - floor, 0.13], at: [side * (hx + 0.45) / 2, (eave + floor) / 2, front - 0.065] },
      ]),
      { box: [0.9, eave - entry.high, 0.13], at: [0, (eave + entry.high) / 2, front - 0.065] },
      { box: [hx * 2, floor - 0.02, end - front], at: [0, floor / 2 - 0.01, (end + front) / 2 + 0.01] },
      { box: [1.2, 0.22, 0.3], at: [0, 0.11, end + 0.16] }, { box: [1.2, 0.1, 0.3], at: [0, 0.05, end + 0.47] },
      roofBlock('x', out * 2 - 0.02, 0, [front, at(front)], [z, ridge]), roofBlock('x', out * 2 - 0.02, 0, [tip, low], [front, at(front)]), roofBlock('x', out * 2 - 0.02, 0, [back, at(back)], [z, ridge]),
      ...[-1, 1].flatMap((s) => [rail(s, true), rail(s, false), { box: [0.07, 1.9, 0.07] as V3, at: [s * (hx - 0.07), floor + 0.97, end - 0.09] as V3 }]),
    ],
  };
}

// ---- Travel trailers: the drawbar points to +z, the door is on the +x side ----

type Outline = [height: number, front: number, back: number][];
interface Swoosh { color: number; from: number; to: number; y: (t: number) => number; high: (t: number) => number }
interface Trailer {
  outline: Outline; body: number; ribbed: boolean; swooshes: Swoosh[];
  /** Middle in z, width, and height of the foot and the top. */
  windows: { side: number; z: number; w: number; y: [number, number] }[];
  door: number; axles: number[]; awning?: { from: number; to: number; colors: [number, number] }; skirt?: number;
}

export const trailerBulb = (door: number): V3 => [1.23, 2.62, door + 0.42];
export const TRAILER_LAMP_A = trailerBulb(0.3);
export const TRAILER_LAMP_C = trailerBulb(2.1);

function trailer({ outline, body, ribbed, swooshes, windows, door, axles, awning, skirt }: Trailer, open = 0): Model {
  const b = newSheet();
  const hx = 1.2;
  const [low, front0, back0] = outline[0];
  const top = outline[outline.length - 1];
  const gloss = ribbed ? 0 : 0.18;
  const sides = [1, 3].map((i) => wallOf(i, [hx, 0]));
  /** Along a side: `a` of the wall is -z on the one and z on the other. */
  const along = (i: number, z: number) => (i ? z : -z);
  // The first windows, all on the door's side, can be cut out of the wall, for the rooms of widowRoom.ts.
  const openings = windows.slice(0, open).map(({ z, w, y }) => {
    const [half, tall] = [w * 0.455, (y[1] - y[0]) * 0.42];
    return { from: -z - half, to: -z + half, low: (y[0] + y[1]) / 2 - tall, high: (y[0] + y[1]) / 2 + tall };
  });
  sides.forEach((w, i) => {
    for (let k = 1; k < outline.length; k++) {
      const [p, q] = [outline[k - 1], outline[k]];
      const ends = (v: number) => [along(i, p[1] + (q[1] - p[1]) * v), along(i, p[2] + (q[2] - p[2]) * v)].sort((m, n) => m - n);
      const lean = (y: number) => (y > 2.8 ? -(y - 2.8) * 0.35 : 0);
      const band = (low: number, high: number, from = -Infinity, to = Infinity) => {
        if (high <= low) return;
        const sample = (u: number, v: number) => {
          const f = (low + (high - low) * v - p[0]) / (q[0] - p[0]);
          const [left, right] = ends(f);
          return Math.max(left, from) * (1 - u) + Math.min(right, to) * u;
        };
        b.surface(5, 1, (u, v) => {
          const y = low + (high - low) * v;
          return w.at(sample(u, v), y, lean(y));
        }, { color: body, gloss, ...(ribbed && { uvAt: (u: number, v: number) =>
          onStrip('clap', sample(u, v) + k * 1.3, (low + (high - low) * v - p[0]) / 0.45),
        }) });
      };
      const low = Math.max(p[0], openings[0]?.low ?? Infinity);
      const high = Math.min(q[0], openings[0]?.high ?? -Infinity);
      if (!i && low < high) {
        band(p[0], low);
        let from = -Infinity;
        for (const opening of openings) {
          band(low, high, from, opening.from);
          from = opening.to;
        }
        band(low, high, from);
        band(high, q[0]);
      } else band(p[0], q[0]);
    }
    for (const { color, from, to, y, high } of swooshes) {
      b.surface(swooshes.length > 2 ? 5 : 4, 1, (u, v) => {
        const a = along(i, from) + (along(i, to) - along(i, from)) * u;
        const [m, h] = [y(u), high(u)];
        // On the far side everything runs the other way, so that it still points to the drawbar.
        return along(i, to) > along(i, from) ? w.at(a, m + h * (v - 0.5), 0.012) : w.at(along(i, to) + (along(i, from) - along(i, to)) * u, y(1 - u) + high(1 - u) * (v - 0.5), 0.012);
      }, { color, gloss });
    }
  });
  // Front, roof and back in one go.
  const skin: [number, number][] = [...outline.map(([y, f]): [number, number] => [f, y]), ...[...outline].reverse().map(([y, , k]): [number, number] => [k, y])];
  for (let k = 1; k < skin.length; k++) {
    const [[z0, y0], [z1, y1]] = [skin[k - 1], skin[k]];
    const lean = (y: number) => hx - (y > 2.8 ? (y - 2.8) * 0.35 : 0);
    b.surface(2, Math.max(1, Math.round(Math.abs(z1 - z0) / 1.6)), (u, v) => { const y = y0 + (y1 - y0) * v; return [(2 * u - 1) * lean(y), y, z0 + (z1 - z0) * v]; }, { color: body, gloss });
  }
  // Rims along the upright corners and the foot.
  for (const s of [-1, 1]) b.box([0.05, 1.7, 0.05], [s * (hx - 0.012), low + 0.86, back0 + 0.012], { color: 0xb9bcbd, gloss: 0.35 });
  for (const s of [-1, 1]) b.box([0.04, 0.05, front0 - back0], [s * hx, low + 0.02, (front0 + back0) / 2], { color: 0x8f9293, gloss: 0.3 });

  const [near, far] = sides;
  for (const [index, { side, z, w, y }] of windows.entries()) {
    if (index < openings.length) continue;
    if (side < 2) stick(b, sides[side], 'caravan_window', [along(side, z) - w / 2, along(side, z) + w / 2], y, 0.022, { gloss: 0.35 });
    else stick(b, wallOf(side === 2 ? 0 : 2, [hx, side === 2 ? front0 : -back0]), 'caravan_window', [hx - w / 2, hx + w / 2], y, 0.02, { gloss: 0.35 });
  }
  stick(b, near, 'caravan_door', [-door - 0.36, -door + 0.36], [low + 0.1, low + 2.02], 0.024, { gloss: 0.15 });
  b.box([0.03, 0.34, 0.03], [hx + 0.05, 1.6, door - 0.44], { color: 0xc4c6c6, gloss: 0.4 });
  const [bx, by, bz] = trailerBulb(door);
  b.box([0.02, 0.13, 0.15], [bx - 0.025, by, bz], { color: 0x656563 });
  b.box([0.05, 0.1, 0.12], [bx, by, bz], { color: 0xf0d2a0 });
  b.box([0.075, 0.019, 0.15], [bx, by + 0.05, bz], { color: 0x706252 });
  // Fold-out steps.
  for (const [y, x] of [[0.42, 0.14], [0.2, 0.4]]) b.box([0.26, 0.03, 0.6], [hx + x, y, door], { color: 0x55585a, gloss: 0.2 });
  b.box([0.5, 0.03, 0.05], [hx + 0.24, 0.31, door], { color: 0x3a3c3d, turn: [0, 0, -40] });

  // Wheels in dark arches under a mudguard.
  const [first, last] = [Math.min(...axles), Math.max(...axles)];
  for (const s of [-1, 1]) {
    const w = s > 0 ? near : far;
    const a = [along(s > 0 ? 0 : 1, first - 0.42), along(s > 0 ? 0 : 1, last + 0.42)].sort((m, n) => m - n) as [number, number];
    stick(b, w, 'white', a, [low, 0.78], 0.011, { color: 0x121212 });
    b.box([0.1, 0.05, last - first + 0.92], [s * (hx + 0.04), 0.8, (first + last) / 2], { color: 0xd5d6d3, gloss: 0.2 });
    for (const z of axles) {
      pole(b, [s * 1.0, 0.34, z], [s * (hx + 0.06), 0.34, z], 0.34, { color: 0x232323, sides: 11, strip: null });
      disc(b, null, 0.34, [s * (hx + 0.06), 0.34, z], s * 90, { color: 0x2b2b2b, sides: 11 });
      disc(b, null, 0.2, [s * (hx + 0.072), 0.34, z], s * 90, { color: 0xc6c8c8, sides: 7, gloss: 0.4 });
    }
  }
  if (skirt) for (const s of [-1, 1]) for (const [z0, z1] of [[back0 + 0.05, first - 0.5], [last + 0.5, front0 - 0.05]]) b.box([0.03, low, z1 - z0], [s * (hx - 0.06), low / 2, (z0 + z1) / 2], { color: skirt });
  b.box([1.9, 0.16, front0 - back0 - 0.5], [0, low - 0.08, (front0 + back0) / 2], { color: 0x1d1d1d });

  // Drawbar, jack, gas bottles.
  for (const s of [-1, 1]) b.box([0.07, 0.1, 1.25], [s * 0.3, 0.44, front0 + 0.5], { color: 0x2c2d2e, turn: [0, -s * 28, 0] });
  b.box([0.12, 0.1, 0.34], [0, 0.46, front0 + 1.1], { color: 0x3a3b3c });
  pole(b, [0, 0.03, front0 + 0.95], [0, 0.85, front0 + 0.95], 0.035, { color: 0x8b8d8e, strip: null, sides: 6, gloss: 0.3 });
  b.box([0.22, 0.03, 0.22], [0, 0.02, front0 + 0.95], { color: 0x6e655a });
  for (const s of [-1, 1]) b.lathe([[0.15, 0], [0.15, 0.36], [0.07, 0.46], [0.06, 0.54], [0, 0.54]], [s * 0.17, 0.5, front0 + 0.3], { color: 0xe4e4de, sides: 7, gloss: 0.2 });
  b.box([0.7, 0.04, 0.34], [0, 0.48, front0 + 0.3], { color: 0x2c2d2e });
  // Bumper and lamps at the back, jacks, and things on the roof.
  b.box([2.2, 0.1, 0.1], [0, 0.46, back0 - 0.1], { color: 0x3a3b3c });
  for (const s of [-1, 1]) {
    b.box([0.1, 0.2, 0.03], [s * 1.02, 0.86, back0 - 0.018], { color: 0xb32a20, gloss: 0.3 });
    b.box([0.06, low, 0.06], [s * 0.95, low / 2, back0 + 0.3], { color: 0x3a3b3c });
  }
  const mid = (top[1] + top[2]) / 2;
  b.box([0.66, 0.24, 0.9], [0, top[0] + 0.12, mid - 0.2], { color: 0xdcdcd6 }).box([0.4, 0.1, 0.4], [0.2, top[0] + 0.05, mid + 1.6], { color: 0xcfd0cc });
  pole(b, [-0.6, top[0], mid - 1.4], [-0.6, top[0] + 0.2, mid - 1.4], 0.04, { color: 0xcfd0cc, strip: null, sides: 6 });

  // The slanted front must stay outside of the blocks, or it would be in their shade.
  const layer = (from: number, to: number): Block => {
    const inside = outline.filter(([y]) => y >= from - 0.5 && y <= to + 0.35);
    const [f, k] = [Math.min(...inside.map((o) => o[1])) - 0.02, Math.max(...inside.map((o) => o[2])) + 0.02];
    return { box: [hx * 2 - 0.03, to - from, f - k], at: [0, (from + to) / 2, (f + k) / 2] };
  };
  // Leave room under the rear overhang for a sack lying on its side.
  const recess = awning ? 0.38 : 0;
  const blocks: Block[] = [
    layer(low + 0.01, 1.85), layer(1.85, 2.7),
    { box: [2.1, low, front0 - back0 - 0.2 - recess], at: [0, low / 2, (front0 + back0 + recess) / 2] },
    { box: [0.6, 0.9, 1.1], at: [0, 0.45, front0 + 0.6], unseen: true }, { box: [0.5, 0.3, 0.6], at: [hx + 0.27, 0.15, door], unseen: true },
  ];
  if (awning) {
    const { from, to, colors } = awning;
    const n = 8;
    const reach = 2.1;
    for (let i = 0; i < n; i++) {
      const [z0, z1] = [i, i + 1].map((k) => from + ((to - from) * k) / n);
      const [p, q, r, s]: V3[] = [[hx + reach, 2.2, z1], [hx + reach, 2.2, z0], [hx + 0.03, 2.78, z0], [hx + 0.03, 2.78, z1]];
      b.quad([p, q, r, s], { color: colors[i % 2] });
      b.quad([[hx + reach + 0.02, 2.04, z1], [hx + reach + 0.02, 2.04, z0], [hx + reach + 0.02, 2.2, z0], [hx + reach + 0.02, 2.2, z1]], { color: colors[i % 2] });
    }
    b.quad([[hx + reach, 2.185, from], [hx + reach, 2.185, to], [hx + 0.03, 2.765, to], [hx + 0.03, 2.765, from]], { color: 0xa9b39c });
    pole(b, [hx + reach, 2.2, from - 0.04], [hx + reach, 2.2, to + 0.04], 0.035, { color: 0xc4c6c6, strip: null, sides: 6, gloss: 0.3 });
    for (const z of [from, to]) {
      pole(b, [hx + reach, 0, z], [hx + reach, 2.2, z], 0.022, { color: 0xc4c6c6, strip: null, sides: 5, gloss: 0.3 });
      pole(b, [hx + 0.03, 1.3, z], [hx + reach, 2.15, z], 0.016, { color: 0xc4c6c6, strip: null, sides: 4, gloss: 0.3 });
      blocks.push({ box: [0.05, 2.1, 0.05], at: [hx + reach, 1.05, z], unseen: true });
    }
    blocks.push(roofBlock('z', to - from, (from + to) / 2, [hx + reach, 2.2], [hx + 0.03, 2.78], 0.02));
  }
  bounced(b, (p, _, light) => light.add(p.x > hx ? new Color(0.1, 0.1, 0.09) : new Color(0.05, 0.05, 0.045)));
  return { looks: { buildings: b }, blocks };
}

const TRAILERS = {
  /** Cream fibreglass with brown waves, slanted front, awning. */
  trailer_a: {
    body: 0xf1ede2, ribbed: false, door: 0.3, axles: [-1.65, -0.9],
    outline: [[0.5, 3.2, -3.9], [1.1, 3.3, -3.9], [1.9, 3.2, -3.9], [2.5, 2.75, -3.9], [2.85, 2.3, -3.82], [3, 1.9, -3.6]],
    swooshes: [
      { color: 0x7a5c44, from: -3.85, to: 3.1, y: (t) => 1.08 + 0.5 * t * t, high: (t) => 0.3 * (1 - t) + 0.03 },
      { color: 0xb79c78, from: -3.85, to: 2.9, y: (t) => 0.86 + 0.42 * t * t, high: (t) => 0.1 * (1 - t) + 0.03 },
      { color: 0x4a4440, from: -3.4, to: 3.0, y: (t) => 1.34 + 0.44 * t * t, high: (t) => 0.05 },
    ],
    windows: [{ side: 0, z: 1.75, w: 1.2, y: [1.65, 2.35] }, { side: 0, z: -2.2, w: 1.1, y: [1.65, 2.35] }, { side: 1, z: 1.6, w: 1.2, y: [1.65, 2.35] }, { side: 1, z: -0.6, w: 0.7, y: [1.8, 2.3] }, { side: 1, z: -2.8, w: 1.1, y: [1.65, 2.35] }, { side: 3, z: 0, w: 1.3, y: [1.6, 2.3] }],
    awning: { from: -3.2, to: 1.1, colors: [0x5d7d5c, 0xe8e2d0] },
  },

  /** White ribbed aluminium with a red and a blue stripe, an older one that never moves. */
  trailer_b: {
    body: 0xf4f4ef, ribbed: true, door: 1.2, axles: [-0.6], skirt: 0xcfc9ba,
    outline: [[0.5, 2.85, -3.15], [0.95, 2.95, -3.15], [1.4, 3, -3.15], [1.85, 2.98, -3.15], [2.3, 2.85, -3.12], [2.72, 2.62, -2.98], [2.95, 2.3, -2.7]],
    swooshes: [
      { color: 0xa8342c, from: -3.13, to: 2.9, y: () => 1.18, high: () => 0.16 },
      { color: 0x2f4d74, from: -3.13, to: 2.88, y: () => 1.0, high: () => 0.07 },
    ],
    windows: [{ side: 0, z: 2.2, w: 0.85, y: [1.55, 2.2] }, { side: 0, z: -1.6, w: 1.4, y: [1.55, 2.2] }, { side: 1, z: 1.8, w: 1.3, y: [1.55, 2.2] }, { side: 1, z: -1.7, w: 1.3, y: [1.55, 2.2] }, { side: 3, z: 0, w: 1.4, y: [1.5, 2.2] }],
  },

  /** The big one: white with grey and blue sweeps, an upright front. */
  trailer_c: {
    body: 0xf7f7f5, ribbed: false, door: 2.1, axles: [-1.2, -0.35],
    outline: [[0.5, 3.3, -4], [1.2, 3.42, -4], [2.3, 3.4, -4], [2.7, 3.25, -4], [2.9, 3, -3.92], [3.02, 2.6, -3.7]],
    swooshes: [
      { color: 0x8c9297, from: -3.96, to: 3.3, y: (t) => 0.86 + 0.02 * t, high: () => 0.42 },
      { color: 0x2b5b84, from: -3.96, to: 3.1, y: (t) => 1.18 + 0.75 * Math.pow(1 - t, 3), high: (t) => 0.05 + 0.26 * (1 - t) },
      { color: 0x3a3f45, from: -3.96, to: 2.6, y: (t) => 1.62 + 0.85 * Math.pow(1 - t, 2.4), high: (t) => 0.03 + 0.08 * (1 - t) },
    ],
    windows: [{ side: 0, z: 0.3, w: 1.5, y: [1.72, 2.45] }, { side: 0, z: -2.2, w: 0.8, y: [1.72, 2.45] }, { side: 1, z: 2.0, w: 1.1, y: [1.72, 2.45] }, { side: 1, z: 0, w: 1.5, y: [1.72, 2.45] }, { side: 1, z: -2.4, w: 0.8, y: [1.72, 2.45] }, { side: 2, z: 0, w: 1.6, y: [1.6, 2.25] }],
  },
} satisfies Record<string, Trailer>;

// ---- Washroom and garage ----

export const LOG_TINT = 0xfdf2e6;
export const GREEN = 0x4a7f6a;

/** The garage of the owner: board walls, a green roof, a door that rolls up. Its gable looks to the front. */
function garage(): Model {
  const b = newSheet();
  const [hx, hz, eave, ridge, pitch] = [2.5, 2, 2.5, 3.85, 0.5];
  const color = 0xc9b697;
  const walls = [0, 1, 2, 3].map((i) => wallOf(i, [hx, hz]));
  walls.forEach((w, i) => {
    cover(b, 'clap', w.long, 0.1, eave, (a, y) => w.at(a, y, 0), { color, shift: i * 2.3, cell: 1.3 });
    if (i % 2 === 0) cover(b, 'clap', w.long, eave, ridge - 0.05, (a, y) => w.at(a, y, 0), { color, narrow: (y) => { const half = Math.max(0.02, Math.min(hx, (ridge - 0.04 - y) / pitch)); return [hx - half, hx + half]; } });
    footing(b, w, 0.12, 0.02);
  });
  for (const x of [-hx, hx]) for (const s of [-1, 1]) beam(b, [0.14, eave - 0.1, 0.14], [x - Math.sign(x) * 0.05, eave / 2 + 0.06, s * (hz - 0.05)], { color: TRIM, painted: true });
  const [out, end] = [hx + 0.35, hz + 0.3];
  const low = ridge - out * pitch;
  for (const s of [-1, 1]) {
    slope(b, 'tin', [[s * out, low, s * end], [s * out, low, -s * end], [0, ridge, s * end]], { color: GREEN, gloss: 0.12, cell: 1.5 });
    slope(b, 'plank', [[s * out, low - 0.06, -s * end], [s * out, low - 0.06, s * end], [0, ridge - 0.06, -s * end]], { color: 0x9a8c78, cell: 4 });
    beam(b, [0.03, 0.12, end * 2], [s * (out - 0.012), low - 0.058, 0], { color: TRIM, painted: true });
    for (const z of [-end, end]) beam(b, [Math.hypot(out, ridge - low), 0.15, 0.035], [(s * out) / 2, (ridge + low) / 2 - 0.08, z], { color: TRIM, painted: true, turn: [0, 0, (-s * Math.atan(pitch) * 180) / Math.PI] });
  }
  ridgeCap(b, 'z', end, [ridge, 0], pitch, 0x38634f);
  plate(b, walls[0], 'roller', [hx - 1.35, hx + 1.35], [0.04, 2.14], 0, { back: TRIM, painted: true, rim: 0.1, color: 0xf4f1e6 });
  plate(b, walls[0], 'window', [hx - 0.3, hx + 0.3], [2.72, 3.22], 0, { back: TRIM, painted: true, rim: 0.06, gloss: 0.3 });
  plate(b, walls[1], 'door', [0.7, 1.55], [0.12, 2.1], 0, { back: TRIM, painted: true, rim: 0.07, color: 0x6f9a80 });
  for (const i of [1, 3]) plate(b, walls[i], 'window', [2.35, 3.05], [1.1, 2], 0, { back: TRIM, painted: true, rim: 0.07, gloss: 0.3 });
  b.box([0.16, 0.2, 0.14], walls[0].at(0.55, 2.2, 0.07), { color: 0x2c2d2c });
  bounced(b, (_, __, light) => light.add(new Color(0.05, 0.05, 0.045)));
  return {
    looks: { buildings: b },
    blocks: [{ box: [hx * 2 - 0.02, eave, hz * 2 - 0.02], at: [0, eave / 2, 0] }, roofBlock('z', end * 2 - 0.02, 0, [out, low], [0, ridge]), roofBlock('z', end * 2 - 0.02, 0, [-out, low], [0, ridge])],
  };
}

export const MODELS = {
  cottage_red: () => cottage(0xa8443a),
  cottage_white: () => cottage(0xf0eee6, { roof: 0x6d7f74 }),
  cottage_yellow: () => cottage(0xe3b94e),
  cottage_grey: () => cottage(0x8b9296),
  cottage_blue: () => cottage(0x40699a),
  cottage_purple: () => cottage(0x75569a),
  cottage_orange: () => cottage(0xd27a35, { roof: 0x74675c }),
  cottage_green: () => cottage(0x7fa050),
  trailer_widow: () => trailer(TRAILERS.trailer_b, 2), trailer_neighbor: () => trailer(TRAILERS.trailer_c, 1),
  trailer_a: () => trailer(TRAILERS.trailer_a), trailer_b: () => trailer(TRAILERS.trailer_b), trailer_c: () => trailer(TRAILERS.trailer_c), garage,
} satisfies Models;
