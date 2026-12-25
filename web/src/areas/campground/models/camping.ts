import { CatmullRomCurve3, Color, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { Builder, type Uv } from '../../../engine/build';
import type { V3 } from '../../../engine/shapes';
import type { Block, Model, Models } from './model';

/** Tents and everything that stands around them, after Brian's pictures (docs/art_reference/03.*). */

// --- The sheet ------------------------------------------------------------------------------------------------------

/**
 * Where the pieces lie on art/gear.webp, 2048 x 1024: left, top, width, height. For a photograph also its left, top, right
 * and bottom on the reference picture. tools/art/camp_gear.py reads this table too: run it after a change.
 */
export const CUTS = {
  small_side: [8, 8, 656, 325, 362, 472, 770, 674],
  small_back: [1168, 256, 434, 263, 925, 180, 1258, 382],
  small_wing: [1626, 484, 160, 259, 518, 222, 616, 382],
  large_top: [680, 8, 472, 360, 70, 175, 384, 415],
  large_end: [8, 350, 430, 226, 351, 545, 615, 684],
  large_front: [454, 350, 210, 219, 458, 238, 598, 384],
  large_back: [680, 384, 400, 186, 969, 262, 1256, 394],
  large_backside: [8, 592, 176, 212, 603, 545, 720, 684],
  large_porch: [200, 592, 220, 214, 245, 545, 388, 684],
  table: [1168, 8, 640, 232],
  sockets: [1824, 8, 216, 160],
  cloth: [1618, 256, 320, 208],
  wood: [436, 592, 384, 128],
  log: [436, 736, 384, 128],
  bark: [436, 880, 256, 128],
  papers: [836, 592, 300, 170],
  stone: [1152, 535, 192, 192],
  rust: [1360, 535, 160, 160],
  rings: [1536, 535, 58, 58],
  white: [1536, 620, 32, 32],
  metal: [836, 780, 192, 192],
  rough: [1044, 780, 192, 192],
  digits: [1252, 860, 640, 72],
} satisfies Record<string, number[]>;

export type View = keyof typeof CUTS;

/** A place on one of the pieces: u goes right and v goes down, both from 0 to 1. */
export const spot = (view: View, u: number, v: number): [number, number] => {
  const [x, y, w, h] = CUTS[view];
  const inside = (n: number, long: number) => Math.max(1, Math.min(long - 1, n * long));
  return [(x + inside(u, w)) / 2048, (y + inside(v, h)) / 1024];
};
/** A place on a piece of a photograph, in the pixels of the reference picture. */
const photo = (view: View, px: number, py: number) => {
  const [, , , , left, top, right, bottom] = CUTS[view] as number[];
  return spot(view, (px - left) / (right - left), (py - top) / (bottom - top));
};

const fold = (a: number) => Math.abs((((a % 2) + 2) % 2) - 1);
/** Only the colour shows. */
export const PLAIN: Uv = () => spot('white', 0.5, 0.5);
/** Lays a piece on from three sides, so many metres for the whole of it. For things smaller than that. */
export const all = (view: View, metres: number): Uv => (p, n) => {
  const [a, b, c] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  const [u, v] = a > b && a > c ? [p.z, p.y] : b > c ? [p.x, p.z] : [p.x, p.y];
  return spot(view, fold(u / metres + 0.5), fold(v / metres + 0.5));
};

type Axis = 'x' | 'y' | 'z';
/** Wood for a box, with the grain along its longest side. `seed` picks another strip of the wood. */
const grain = (size: V3, seed: number, view: View): Uv => {
  const long = (['x', 'y', 'z'] as Axis[])[size.indexOf(Math.max(...size))];
  const length = Math.max(1.2, ...size);
  return (p, n) => {
    const sides = (['x', 'y', 'z'] as Axis[]).filter((a) => a !== long).sort((a, b) => Math.abs(n[a]) - Math.abs(n[b]));
    if (Math.abs(n[long]) > 0.7 && view === 'log') return spot('rings', 0.5 + p[sides[0]] * 3, 0.5 + p[sides[1]] * 3);
    const wide = size[(['x', 'y', 'z'] as Axis[]).indexOf(sides[0])];
    const strip = Math.min(0.96, wide / 0.4);
    // The sawn ends of old boards are as grey as the rest.
    if (Math.abs(n[long]) > 0.7) return spot(view, 0.05 + p[sides[0]] * 0.4, 0.5 + p[sides[1]]);
    return spot(view, 0.5 + p[long] / length, ((seed * 0.37) % 1) * (1 - strip) + strip * (0.5 + p[sides[0]] / wide));
  };
};
const WEATHERED = 0xe6dccd;

/** Colours and light for one drawing. The inside of a tent and what is under its porch have their own light, because the sun shines through the cloth. */
export class Gear extends Builder {
  private inner: [from: number, to: number][] = [];
  private seed = 0;
  /** For things that hang or are carried around: light that does not depend on where the ground is. */
  loose = false;

  constructor() { super(PLAIN); }

  inside(draw: () => void) {
    const from = this.corners;
    draw();
    this.inner.push([from, this.corners]);
  }

  shade(light: (at: Vector3, normal: Vector3) => Color | number, from = 0) {
    if (this.loose) return super.shade((_, n) => 0.62 + 0.36 * n.y + 0.08 * n.z + 0.05 * n.x, from);
    let i = from - 1;
    return super.shade((at, n) => {
      i++;
      return this.inner.some(([a, b]) => i >= a && i < b) ? 0.46 + 0.1 * at.y - 0.16 * n.y + 0.05 * n.x - 0.04 * n.z : light(at, n);
    }, from);
  }

  /** A piece of wood. */
  board(size: V3, at: V3, { view = 'wood', color = WEATHERED, turn }: { view?: View; color?: number; turn?: V3 } = {}) {
    return this.box(size, at, { color, turn, uv: grain(size, ++this.seed, view) });
  }

  /** A square post that stands in the ground. The part under it is a piece of its own, or its darkness would creep up. */
  post(wide: number, high: number, x: number, z: number, look: { view?: View; color?: number } = {}) {
    return this.board([wide, high, wide], [x, high / 2, z], look).board([wide, 0.1, wide], [x, -0.05, z], look);
  }

  /** A round log or post from one place to another. `ends` draws the sawn ends. `dug` is how much of it is under the ground. */
  log(from: V3, to: V3, radius: number, { view = 'log', color = 0xffffff, sides = 8, ends = true, cells = 1, top = radius, dug = 0 }: { view?: View; color?: number; sides?: number; ends?: boolean; cells?: number; top?: number; dug?: number } = {}) {
    const [a, b] = [new Vector3(...from), new Vector3(...to)];
    const along = b.clone().sub(a);
    const long = along.length();
    along.normalize();
    const side = Math.abs(along.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    side.addScaledVector(along, -side.dot(along)).normalize();
    const up = along.clone().cross(side);
    const rim = (turn: number, r: number) => side.clone().multiplyScalar(Math.cos(turn) * r).addScaledVector(up, Math.sin(turn) * r);
    const shift = (++this.seed * 0.31) % 0.4;
    // The first ring after the one in the ground lies just above it.
    const far = (v: number) => (!dug ? v * long : v * cells < 1 ? v * cells * dug : dug + ((v * cells - 1) / (cells - 1)) * (long - dug));
    this.surface(sides, cells, (u, v) => a.clone().addScaledVector(along, far(v)).add(rim(u * 2 * Math.PI, radius + (top - radius) * v)).toArray(), {
      color, uvAt: (u, v) => spot(view, (Math.min(1, long / 1.2) * far(v)) / long, shift + Math.min(0.55, radius * 5) * fold(u * 2)),
    });
    if (ends) for (const way of [0, 1]) this.disc(sides, (u) => (way ? b : a).clone().add(rim((way ? u : 1 - u) * 2 * Math.PI, way ? top : radius)).toArray(), { color, view: 'rings' });
    return this;
  }

  /** Closes a round opening. Seen from outside its edge goes round against the clock. `rise` lifts the middle. */
  disc(sides: number, edge: (u: number) => V3, { color = 0xffffff, view = 'white', rise = 0, middle = color }: { color?: number; view?: View; rise?: number; middle?: number } = {}) {
    const rim = Array.from({ length: sides }, (_, i) => new Vector3(...edge(i / sides)));
    const centre = rim.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(sides);
    const way = rim[0].clone().sub(centre).cross(rim[1].clone().sub(centre)).normalize();
    centre.addScaledVector(way, rise);
    const first = this.corners;
    [centre, ...rim].forEach((p, i) => {
      const [turn, r] = [(i / sides) * 2 * Math.PI, i ? 0.44 : 0];
      const { r: red, g, b } = new Color(i ? color : middle);
      this.positions.push(p.x, p.y, p.z);
      this.normals.push(way.x, way.y, way.z);
      this.uvs.push(...spot(view, 0.5 + r * Math.cos(turn), 0.5 + r * Math.sin(turn)));
      this.colors.push(red, g, b);
      this.gloss.push(0);
      if (i) this.indices.push(first, first + i, first + (i % sides) + 1);
    });
    return this;
  }

  /** A rope from the tent to its peg. */
  rope(from: V3, to: V3, color = 0xb9b2a0) {
    this.pipe([from, to], 0.004, { sides: 3, color });
    return this.pipe([[to[0], 0.07, to[2]], [to[0], -0.02, to[2]]], 0.008, { sides: 3, color: 0x55585a });
  }
}

/** Something round: people bump into the box, and only the inside of it throws shade, or its own surface would lie in the dark. */
export const round = ([w, h, d]: V3, at: V3, part = 0.6): Block[] => [{ box: [w, h, d], at, unseen: true }, { box: [w * part, h * 0.9, d * part], at, shade: true }];

export const gear = (look: Gear, blocks: Block[]): Model => ({ looks: { gear: look }, blocks });

type Sheet = Parameters<Builder['surface']>[3];
type Point = (u: number, v: number) => V3;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** Cloth that is seen from both sides. */
export function cloth(b: Gear, across: number, up: number, point: Point, look: Sheet & object, tint = look.color) {
  b.surface(across, up, point, look);
  const { uvAt, tintAt } = look;
  b.inside(() => b.surface(across, up, (u, v) => point(1 - u, v), {
    ...look, color: tint, uvAt: uvAt && ((u, v) => uvAt(1 - u, v)), tintAt: tintAt && ((u, v) => tintAt(1 - u, v)),
  }));
}
/** Dyed cloth: which part of the wrinkled piece lies on it. */
export const wrinkles = (left = 0, top = 0, right = 1, bottom = 1) => (u: number, v: number) => spot('cloth', mix(left, right, u), mix(bottom, top, v));

// --- Dome tents -----------------------------------------------------------------------------------------------------

/** The poles of the dome: how far out they are at which height. They stand on the corners of a square. */
const POLE = new CatmullRomCurve3([[1.07, 0], [1.0, 0.25], [0.83, 0.57], [0.67, 0.86], [0.55, 1.06], [0.39, 1.24], [0.2, 1.36], [0, 1.4]].map(([r, y]) => new Vector3(r, y, 0)));
/** The hoop of the porch, from its foot to its top. */
const HOOP = new CatmullRomCurve3([[1.17, 0, 0.9], [1.02, 0.5, 0.93], [0.79, 0.88, 0.96], [0.5, 1.1, 0.98], [0.25, 1.17, 0.99], [0, 1.185, 0.99]].map((p) => new Vector3(...p)));
const [MIDDLE, DEEPER] = [-0.32, 1.06];

type Side = 'right' | 'back' | 'left' | 'front';
/** From how far to the right and how far out, as seen from in front of that side, to a place in the tent. */
const toward = (side: Side, right: number, y: number, out: number): V3 => ({
  right: [out, y, MIDDLE - right * DEEPER], left: [-out, y, MIDDLE + right * DEEPER],
  back: [-right, y, MIDDLE - out * DEEPER], front: [right, y, MIDDLE + out * DEEPER],
} as const)[side].slice() as V3;

/** The cloth between two poles. It is pulled out a little at the ground. */
const wall = (side: Side, from: number, to: number, inset = 0): Point => (u, v) => {
  const { x: r, y } = POLE.getPoint(mix(from, to, v));
  const a = u * 2 - 1;
  return toward(side, a * (r - inset * 0.5), y, Math.max(0, r - inset) + 0.13 * (1 - a * a) * Math.max(0, 1 - y / 0.9));
};
const CAP = 0.655;
/** The little roof on top. */
const cap = (side: Side): Point => (u, v) => {
  const a = u * 2 - 1;
  const edge = 1.03 + 0.09 * (1 - a * a);
  return toward(side, a * CAP * (1 - v), edge + (1.43 - edge) * (1 - (1 - v) ** 2), CAP * (1 - v));
};

interface DomeLook { /** For the sides, the back and the porch wings: how the photograph lies on it, or a dye. */
  sheet(part: 'wall' | 'low' | 'cap' | 'hood' | 'wing', side: Side, point: Point): Sheet & object;
  inner: number; frontInner: number; trim: number; hoop: number; roll: number; sill: number; /** The walls have another colour up to here. */ split?: number;
}

/** A dome with a porch, open in front, 2.4 m wide and 3.2 m deep. */
function dome(look: DomeLook): Model {
  const b = new Gear();
  const sides: Side[] = ['right', 'back', 'left'];
  for (const side of sides) {
    const cut = look.split ?? 0;
    if (cut) b.surface(6, 2, wall(side, 0, cut), look.sheet('low', side, wall(side, 0, cut)));
    b.surface(6, cut ? 4 : 5, wall(side, cut, 0.72), look.sheet('wall', side, wall(side, cut, 0.72)));
    b.surface(6, 3, cap(side), look.sheet('cap', side, cap(side)));
    // Under its edge.
    b.surface(6, 1, (u, v) => between(wall(side, 0.6, 0.72)(1 - u, 1), cap(side)(1 - u, 0), v), { color: 0x4a5044 });
    b.inside(() => b.surface(4, 4, (u, v) => wall(side, 0, 1, 0.03)(1 - u, v), { color: side === 'back' ? look.frontInner : look.inner, uvAt: wrinkles() }));
  }

  // From the hoop of the porch back to the front poles.
  const hoop = (u: number): V3 => { const p = HOOP.getPoint(1 - Math.abs(u * 2 - 1)); return [p.x * Math.sign(u - 0.5), p.y, p.z]; };
  const hood: Point = (u, v) => {
    const p = POLE.getPoint(1 - Math.abs(u * 2 - 1));
    const at = between(hoop(u), [p.x * Math.sign(u - 0.5), p.y + 0.014, MIDDLE + p.x * DEEPER], v);
    at[1] -= 0.05 * Math.sin(v * Math.PI) * (1 - Math.abs(u * 2 - 1));
    return at;
  };
  cloth(b, 14, 3, hood, look.sheet('hood', 'front', hood), look.frontInner);
  b.pipe(Array.from({ length: 13 }, (_, i) => hoop(i / 12)), 0.016, { sides: 4, color: look.hoop, gloss: 0.2 });
  for (const s of [-1, 1]) {
    // The wings of the porch, from the hoop forward to a peg.
    const wing = (u: number, v: number): V3 => {
      const p = HOOP.getPoint(v * 0.6);
      const [x, y, z] = between([0.69, 0.01, 1.58], [0.5, 1.07, 1.0], v);
      const at = between([x, y, z], [p.x, p.y, p.z], s > 0 ? u : 1 - u);
      return [at[0] * s, at[1], at[2] - 0.05 * Math.sin(u * Math.PI)];
    };
    cloth(b, 4, 4, wing, look.sheet('wing', 'front', wing), look.inner);
    b.pipe([[s * 0.69, 0, 1.585], [s * 0.5, 1.07, 1.005]], 0.014, { sides: 4, color: look.trim });
    b.rope([s * 0.79, 0.88, 0.97], [s * 1.17, 0, 1.52]).rope([s * 0.68, 0.86, MIDDLE - 0.72], [s * 1.15, 0, -1.56]);
  }
  // The rolled-up door of the porch.
  b.pipe([-0.5, -0.36, -0.2, 0, 0.2, 0.36, 0.5].map((x, i) => [x, 1.12 - x * x * 0.3 - (i % 2) * 0.012, 1.03]), 0.05, { sides: 6, color: look.roll });
  for (const x of [-0.2, 0.2]) b.pipe([[x - 0.012, 1.106, 1.03], [x + 0.012, 1.106, 1.03]], 0.054, { sides: 6, color: 0x3c4038 });

  // The front of the inner tent, with its door hanging open.
  const reach = (y: number) => { let s = 0; while (s < 1 && POLE.getPoint(s).y < y) s += 0.01; return POLE.getPoint(Math.min(1, s)).x + 0.012; };
  const front = (x: number, y: number): V3 => [x, y, MIDDLE + reach(y) * DEEPER];
  const open = (y: number) => 0.46 * Math.sqrt(Math.max(0, 1 - Math.max(0, (y - 0.6) / 0.38) ** 2));
  for (const s of [-1, 1]) {
    cloth(b, 1, 8, (u, v) => { const y = mix(0.1, 0.98, v); const t = s > 0 ? u : 1 - u; return front(s * mix(open(y), reach(y), t), y); }, { color: look.frontInner, uvAt: (u, v) => spot('cloth', (s > 0 ? 0.7 : 0) + 0.3 * u, 0.9 - 0.8 * v) });
    b.pipe([0.1, 0.35, 0.6, 0.8, 0.92, 0.98].map((y) => { const [x, h, z] = front(s * open(y), y); return [x, h, z + 0.004] as V3; }), 0.011, { sides: 3, color: 0x33403a });
  }
  cloth(b, 4, 2, (u, v) => { const y = mix(0.98, 1.3, v); return front((u * 2 - 1) * reach(y), y); }, { color: look.frontInner, uvAt: wrinkles(0.2, 0, 0.8, 0.3) });
  cloth(b, 2, 1, (u, v) => { const y = 0.1 * v; return front((u * 2 - 1) * reach(y), y); }, { color: look.sill });
  b.inside(() => {
    const wide = (t: number) => 1.05 + 0.13 * (1 - (2 * t - 1) ** 2);
    b.surface(4, 4, (u, v) => [(2 * u - 1) * wide(v), 0.02, MIDDLE + (1 - 2 * v) * (v > 0.5 ? wide(u) : 1.07) * DEEPER], { color: 0x6d7468, uvAt: wrinkles() });
    b.pipe([[-0.5, 0.12, 0.7], [-0.52, 0.45, 0.52], [-0.45, 0.72, 0.36]], 0.045, { sides: 5, color: look.frontInner });
  });
  return gear(b, [
    ...([[0.95, 0, 0.25], [0.79, 0.25, 0.6], [0.6, 0.6, 0.93], [0.44, 0.93, 1.1]] as V3[]).map(([r, low, high]): Block => ({ box: [r * 2, high - low, r * 2 * DEEPER], at: [0, (low + high) / 2, MIDDLE], shade: true })),
    { box: [0.8, 0.04, 0.65], at: [0, 1.02, 0.62], shade: true },
    ...[-1, 1].map((s): Block => ({ box: [0.5, 0.56, 0.04], at: [s * 0.77, 0.28, 1.06], turn: [0, s * 55, 0], shade: true })),
    { box: [2.1, 1.25, 2.2], at: [0, 0.62, MIDDLE], unseen: true },
  ]);
}

const ORANGE = 0xd09a5c;
const GREEN = 0x5f7d5b;
/** The photographs of the small tent, by where a point of it is. */
const smallTent: DomeLook = {
  sheet(part, side, point) {
    if (part === 'hood') return { color: ORANGE, uvAt: (u, v) => spot('cloth', 0.04 + 0.92 * u, 0.62 - 0.55 * v), tintAt: (_, v) => 1.02 + 0.1 * v };
    const at = (u: number, v: number): [number, number] => {
      const [x, y, z] = point(u, v);
      if (part === 'wing') return photo('small_wing', 677 - Math.abs(x) / 0.0076, 378 - y * 141.4);
      if (part === 'cap') return side === 'back' ? photo('small_back', 1094 - (x / CAP) * 86, 217 - (y - 1.03) * 82) : photo('small_side', 612 - ((z - MIDDLE) / DEEPER / CAP) * 70, 519 - (y - 1.03) * 110);
      return side === 'back' ? photo('small_back', 1093 - x / 0.0082, 377 - y * 138) : photo('small_side', 604 - (z - MIDDLE) / 0.0083, 668 - y * 136);
    };
    return { uvAt: at };
  },
  inner: 0x86a37e, frontInner: 0xdcab6e, trim: 0xc08a50, hoop: 0x4c6249, roll: ORANGE, sill: 0x3f5340,
};

const [NAVY, GREY, BLUE] = [0x33416a, 0xb4b5b8, 0x4a82c4];
/** The tent of site 6 in 03.tent sites. */
const blueTent: DomeLook = {
  sheet: (part) => ({ color: { wall: GREY, low: NAVY, cap: BLUE, hood: GREY, wing: NAVY }[part], uvAt: part === 'low' ? wrinkles(0, 0.7, 1, 1) : part === 'cap' ? wrinkles(0.1, 0.1, 0.9, 0.5) : wrinkles(0.02, 0.04, 0.98, 0.95) }),
  inner: 0x8d93a4, frontInner: 0xa9adb8, trim: BLUE, hoop: BLUE, roll: 0x40508a, sill: NAVY, split: 0.26,
};

// --- The family tent ------------------------------------------------------------------------------------------------

type Corner = [px: number, py: number];
/** A cross of rooms: how far the middle reaches at the eaves, and the arms at the eaves and at the ground. */
const HOUSE = { x: 1.1, z: 0.95, eaves: 1.62, ridge: 1.96, top: 2.15, low: 1.74, arm: 2.5, foot: 2.8, back: 1.85, end: 2.2, lowX: 1.45, lowZ: 1.2, porch: 1.8 };

/** A green cabin tent, 5.6 m wide and 4.4 m deep, with a screen porch one walks in through. It is empty. */
function family(): Model {
  const b = new Gear();
  const H = HOUSE;
  const roofPhoto = ([x, , z]: V3) => photo('large_top', 227 + x / 0.0198, 290 + z / 0.019);
  const roof = (across: number, up: number, point: Point, uvAt = (u: number, v: number) => roofPhoto(point(u, v)), color = 0xffffff) => cloth(b, across, up, point, { uvAt, color }, 0xffffff);
  // Four sheets meet in the top, and vaults run out from them.
  const sheets: [x: number, z: number][] = [[1, 0], [0, -1], [-1, 0], [0, 1]];
  for (const [dx, dz] of sheets) roof(6, 3, (u, v) => {
    const [a, s] = [u * 2 - 1, 1 - v];
    const bend = s ** 1.7;
    const y = mix(H.top - (H.top - H.eaves) * bend, H.top - (H.top - H.ridge) * bend, 1 - a * a);
    return dx ? [dx * H.x * s, y, -dx * a * H.z * s] : [dz * a * H.x * s, y, dz * H.z * s];
  });
  const vault = (a: number, v: number) => mix(H.eaves, mix(H.low, H.ridge, v), 1 - a * a);
  for (const s of [1, -1]) roof(6, 2, (u, v) => { const a = u * 2 - 1; return [s * mix(H.arm, H.x, v), vault(a, v), -s * a * H.z]; });
  roof(6, 2, (u, v) => { const a = u * 2 - 1; return [-a * H.x, vault(a, v), -mix(H.back, H.z, v)]; });
  // The porch has a roof of its own, in cream.
  const porchTop = (u: number, v: number): V3 => { const a = u * 2 - 1; return [a * H.x, mix(mix(1.6, H.eaves, v), mix(1.93, H.ridge, v), 1 - a * a) - 0.006, mix(H.porch, H.z, v)]; };
  roof(6, 2, porchTop, (u, v) => photo('large_top', mix(170, 284, u), mix(408, 354, v)));

  // Walls: four corners from the bottom left, seen from outside, and where those are on the photograph.
  const side = (view: View, [bl, br, tr, tl]: V3[], [pbl, pbr, ptr, ptl]: Corner[], rise = 0, across = 2) => cloth(b, across, 2, (u, v) => {
    const at = between(between(bl, br, u), between(tl, tr, u), v);
    at[1] += rise * v * (1 - (2 * u - 1) ** 2);
    return at;
  }, { uvAt: (u, v) => photo(view, mix(mix(pbl[0], pbr[0], u), mix(ptl[0], ptr[0], u), v), mix(mix(pbl[1], pbr[1], u), mix(ptl[1], ptr[1], u), v)) });
  /** The same wall on both sides of the tent. */
  const pair = (view: View, corners: V3[], [pbl, pbr, ptr, ptl]: Corner[], rise = 0, across = 2) => {
    side(view, corners, [pbl, pbr, ptr, ptl], rise, across);
    const [bl, br, tr, tl] = corners.map(([x, y, z]): V3 => [-x, y, z]);
    side(view, [br, bl, tl, tr], [pbr, pbl, ptl, ptr], rise, across);
  };
  const [x, z, top] = [H.x, H.z, H.eaves];
  pair('large_end', [[H.foot, 0, H.lowZ], [H.foot, 0, -H.lowZ], [H.arm, top, -z], [H.arm, top, z]], [[359, 680], [608, 680], [600, 549], [377, 549]], H.low - top, 6);
  const armPhoto: Corner[] = [[557, 378], [471, 378], [499, 243], [581, 243]];
  pair('large_front', [[H.lowX, 0, H.lowZ], [H.foot, 0, H.lowZ], [H.arm, top, z], [x, top, z]], armPhoto);
  pair('large_front', [[H.foot, 0, -H.lowZ], [H.lowX, 0, -H.lowZ], [x, top, -z], [H.arm, top, -z]], [armPhoto[1], armPhoto[0], armPhoto[3], armPhoto[2]]);
  side('large_back', [[H.lowX, 0, -H.end], [-H.lowX, 0, -H.end], [-x, top, -H.back], [x, top, -H.back]], [[982, 389], [1244, 389], [1222, 264], [1005, 264]], H.low - top, 6);
  pair('large_backside', [[H.lowX, 0, -H.lowZ], [H.lowX, 0, -H.end], [x, top, -H.back], [x, top, -z]], [[613, 680], [708, 680], [679, 548], [606, 548]]);
  pair('large_porch', [[H.lowX, 0, H.end], [H.lowX, 0, H.lowZ], [x, top, z], [x, 1.6, H.porch]], [[251, 680], [352, 680], [374, 548], [292, 560]]);

  const [CREAM, SCREEN, DARK] = [0xc9bda2, 0x5d605e, 0x4b4f55];
  const slope = (y: number) => mix(H.end, H.porch, y / 1.6);
  for (const s of [-1, 1]) {
    // Screens beside the way in, in frames of cream cloth.
    const at = (px: number, y: number, out = 0): V3 => [s * px, y, slope(y) + out];
    const screen = (y0: number, y1: number, low: [number, number], high: [number, number], look: Sheet & object) => cloth(b, 1, 1, (u, v) => {
      const t = s > 0 ? u : 1 - u;
      return at(mix(mix(low[0], low[1], t), mix(high[0], high[1], t), v), mix(y0, mix(y1, y1 - (high[1] > 1 ? 0.24 : 0), t), v));
    }, look);
    screen(0.13, 1.84, [0.56, 1.42], [0.56, 1.1], { color: SCREEN, uvAt: wrinkles(0.1, 0, 0.6, 1) });
    screen(0, 0.13, [0.56, 1.45], [0.56, 1.42], { color: DARK, uvAt: wrinkles(0, 0.8, 1, 1) });
    b.pipe([at(1.45, 0, 0.01), at(1.1, 1.6, 0.01)], 0.035, { sides: 4, color: CREAM });
    b.pipe([at(0.56, 0, 0.01), at(0.56, 1.85, 0.01)], 0.035, { sides: 4, color: CREAM });
    b.pipe([at(1.4, 0.14, 0.012), at(0.56, 0.14, 0.012)], 0.035, { sides: 4, color: CREAM });
    // Poles, and ropes to the pegs.
    for (const [low, high] of [[[1.47, 0, 1.23], [1.12, 1.6, 0.98]], [[2.84, 0, 1.24], [2.53, 1.6, 0.98]], [[2.84, 0, -1.24], [2.53, 1.6, -0.98]], [[1.49, 0, -2.24], [1.13, 1.6, -1.88]]] as V3[][]) b.pipe([[low[0] * s, low[1], low[2]], [high[0] * s, high[1], high[2]]], 0.012, { sides: 4, color: 0x2e3133, gloss: 0.2 });
    b.rope([s * 2.52, 1.6, 0.97], [s * 3.1, 0, 1.75]).rope([s * 2.52, 1.6, -0.97], [s * 3.1, 0, -1.75]);
    b.rope([s * 1.12, 1.6, 1.8], [s * 1.6, 0, 2.55]).rope([s * 1.12, 1.6, -1.86], [s * 1.6, 0, -2.5]);

    // The wall between the porch and the room.
    const jamb = (u: number, v: number): V3 => {
      const t = s > 0 ? u : 1 - u;
      return [s * mix(0.55, mix(H.lowX, x, v), t), mix(1.875, top, t ** 1.6) * v - 0.004, mix(H.lowZ, z, v) - 0.012];
    };
    b.inside(() => {
      cloth(b, 3, 1, (u, v) => jamb(u, v * 0.44), { color: 0x5d7a58, uvAt: wrinkles(0, 0.6, 0.5, 1) });
      cloth(b, 3, 1, (u, v) => jamb(u, mix(0.44, 1, v)), { color: 0x9da0a6, uvAt: wrinkles(0, 0, 0.5, 0.6) });
      // Its door, tied back.
      b.pipe([jamb(s > 0 ? 0 : 1, 0), jamb(s > 0 ? 0 : 1, 1)], 0.02, { sides: 4, color: CREAM }).pipe([[s * 0.66, 0.1, 1.24], [s * 0.67, 0.5, 1.17], [s * 0.64, 0.95, 1.1], [s * 0.7, 1.4, 1.04], [s * 0.62, 1.78, 0.98]], 0.055, { sides: 6, color: 0x9da0a6 });
    });
  }
  b.inside(() => cloth(b, 4, 1, (u, v) => { const px = mix(-0.55, 0.55, u); return [px, mix(1.85, mix(top, H.ridge, 1 - (px / x) ** 2) - 0.006, v), z]; }, { color: 0x9da0a6 }));
  // The front edge of the porch roof, with the rolled-up screen under it.
  b.pipe(Array.from({ length: 9 }, (_, i) => { const [px, y, pz] = porchTop(i / 8, 0); return [px, y, pz + 0.015] as V3; }), 0.04, { sides: 5, color: CREAM });
  b.pipe([-0.5, -0.25, 0, 0.25, 0.5].map((px) => [px, 1.835 - px * px * 0.12, 1.8]), 0.045, { sides: 6, color: 0x6b6f6c });
  b.inside(() => {
    const floor = (x0: number, x1: number, z0: number, z1: number) => b.quad([[x0, 0.015, z1], [x1, 0.015, z1], [x1, 0.015, z0], [x0, 0.015, z0]], { color: 0x74787c, uvAt: wrinkles(), cells: [2, 2] });
    floor(-H.lowX, H.lowX, -H.end, H.end - 0.02);
    for (const s of [-1, 1]) floor(Math.min(s * H.lowX, s * H.foot), Math.max(s * H.lowX, s * H.foot), -H.lowZ, H.lowZ);
  });

  const wallBlock = (box: V3, at: V3): Block => ({ box, at, unseen: true });
  return gear(b, [
    ...[-1, 1].flatMap((s) => [
      wallBlock([0.06, 1.7, 2.3], [s * 2.68, 0.85, 0]), wallBlock([2.15, 1.8, 0.06], [s * 1.62, 0.9, 1.1]), wallBlock([1.35, 1.7, 0.06], [s * 2.02, 0.85, -1.1]),
      wallBlock([0.06, 1.7, 1], [s * 1.33, 0.85, -1.6]), wallBlock([0.06, 1.7, 0.95], [s * 1.33, 0.85, 1.6]), wallBlock([0.8, 1.8, 0.06], [s * 0.96, 0.9, 2.05]),
    ]),
    wallBlock([2.6, 1.7, 0.06], [0, 0.85, -2.02]),
    { box: [4.9, 1.55, 1.8], at: [0, 0.78, 0], shade: true }, { box: [2.1, 1.55, 2.7], at: [0, 0.78, -0.45], shade: true },
    { box: [2.1, 0.05, 0.9], at: [0, 1.72, 1.33], shade: true }, { box: [1.3, 0.35, 1.1], at: [0, 1.75, 0], shade: true },
  ]);
}

// --- The canvas tent ------------------------------------------------------------------------------------------------

const DECK = 0.28;
/** A cream wall tent on a wooden deck of 4 x 4.5 m. One steps up in front and walks in. */
function canvas(): Model {
  const b = new Gear();
  const [CREAM, SEAM, half, back, front, eaves, ridge] = [0xe6dabc, 0xb8a47c, 1.6, -1.95, 1.15, DECK + 1.45, DECK + 2.3];
  for (let i = 0; i < 10; i++) b.board([4, 0.05, 0.44], [0, DECK - 0.025, -2.03 + i * 0.451], { color: i % 3 ? 0xdcc7a8 : 0xc9b08c });
  for (const s of [-1, 1]) b.board([0.06, 0.17, 4.4], [s * 1.95, DECK - 0.14, 0], { color: 0xb59c7a });
  b.board([3.84, 0.17, 0.06], [0, DECK - 0.14, 2.18], { color: 0xb59c7a }).board([3.84, 0.17, 0.06], [0, DECK - 0.14, -2.18], { color: 0xb59c7a });
  for (const px of [-1.8, 0, 1.8]) for (const pz of [-2, 0, 2]) b.rod(0.06, 0.2, [px, 0.05, pz], { sides: 6, color: 0x7a6a56 });
  b.board([1.5, 0.05, 0.34], [0, 0.14, 2.45], { color: 0xdcc7a8 }).board([1.4, 0.12, 0.05], [0, 0.055, 2.58], { color: 0xb59c7a });

  /** How high the roof is so far from the middle. */
  const roof = (px: number) => mix(ridge, eaves - 0.1, px / (half + 0.18)) - 0.09 * Math.sin((px / (half + 0.18)) * Math.PI);
  // The roof sags between its poles and reaches out over the porch.
  for (const s of [-1, 1]) cloth(b, 7, 3, (u, v) => {
    const pz = mix(front + 0.95, back - 0.12, s > 0 ? u : 1 - u);
    return [s * mix(half + 0.18, 0, v), roof(mix(half + 0.18, 0, v)) - 0.025 * (1 - v) * Math.sin(u * Math.PI * 4) ** 2, pz];
  }, { color: CREAM, uvAt: wrinkles(0, 0.05, 1, 0.95) });
  // The hanging edge of the roof.
  for (const s of [-1, 1]) cloth(b, 14, 1, (u, v) => {
    const pz = mix(front + 0.95, back - 0.12, s > 0 ? u : 1 - u);
    return [s * (half + 0.18 + 0.01 * (1 - v)), eaves - 0.1 - 0.025 * Math.sin(u * Math.PI * 4) ** 2 * v - (1 - v) * (0.09 + 0.05 * (Math.round(u * 14) % 2)), pz];
  }, { color: SEAM });
  for (const s of [-1, 1]) {
    cloth(b, 5, 2, (u, v) => [s * half - s * 0.02 * Math.sin(v * Math.PI), mix(DECK, roof(half) - 0.01, v), mix(front, back, s > 0 ? u : 1 - u)], { color: CREAM, uvAt: wrinkles(0, 0.1, 1, 0.9) });
    // The gables: beside the door, and the whole of the back.
    const edge = (px: number) => roof(px) - 0.01;
    b.inside(() => {
      cloth(b, 3, 3, (u, v) => { const px = mix(0.6, half, s > 0 ? u : 1 - u); return [s * px, mix(DECK, edge(px), v), front]; }, { color: CREAM, uvAt: wrinkles(s > 0 ? 0.6 : 0, 0, s > 0 ? 1 : 0.4, 1) });
      cloth(b, 1, 1, (u, v) => { const px = 0.6 * (s > 0 ? u : 1 - u); return [s * px, mix(DECK + 1.92, edge(px), v), front]; }, { color: CREAM });
    });
    cloth(b, 3, 3, (u, v) => { const px = half * (s < 0 ? u : 1 - u); return [-s * -px, mix(DECK, edge(px), v), back]; }, { color: CREAM, uvAt: wrinkles(s < 0 ? 0.5 : 0, 0, s < 0 ? 1 : 0.5, 1) });
    // A front flap, gathered with a strap.
    const flap = (u: number, v: number): V3 => {
      const tight = 1 - 0.62 * Math.exp(-(((v - 0.45) / 0.22) ** 2));
      const t = s > 0 ? u : 1 - u;
      const px = 0.52 + 0.5 * t * tight + (1 - tight) * 0.12;
      return [s * px, mix(DECK + 0.03, Math.min(DECK + 1.95, roof(px) - 0.04), v), front + 0.07 + 0.045 * Math.cos(t * 15)];
    };
    b.inside(() => cloth(b, 8, 4, flap, { color: 0xf0e6cc, uvAt: (u, v) => spot('cloth', 0.2 + 0.4 * u, 1 - v), tintAt: (u) => 0.88 + 0.12 * Math.cos((s > 0 ? u : 1 - u) * 15) }));
    b.box([0.24, 0.05, 0.13], [s * 0.76, DECK + 0.89, front + 0.075], { color: 0x8a6a42 });
    // The poles of the porch.
    b.log([s * 1.62, DECK, front + 0.85], [s * 1.62, eaves - 0.07, front + 0.85], 0.035, { sides: 6, ends: false });
    b.rope([s * 1.78, eaves - 0.12, 2], [s * 2.35, 0, 2.3]).rope([s * 1.78, eaves - 0.12, -1.9], [s * 2.35, 0, -2.2]);
  }
  b.log([0, ridge - 0.035, front + 1.02], [0, ridge - 0.035, back - 0.2], 0.03, { sides: 6 });
  b.log([0, DECK, back + 0.06], [0, ridge - 0.04, back + 0.06], 0.035, { sides: 6, ends: false });
  // A rug and a made bed.
  b.inside(() => {
    b.box([1.5, 0.012, 1.5], [0, DECK + 0.007, 0.1], { color: 0x9a5a44, uv: all('rough', 0.8) }).box([1.24, 0.006, 1.24], [0, DECK + 0.016, 0.1], { color: 0xd8c39a, uv: all('rough', 0.8) });
    b.box([1.4, 0.3, 1.0], [0.02, DECK + 0.17, back + 0.72], { color: 0xc09a70, uv: all('log', 1) }).box([1.36, 0.16, 0.96], [0.02, DECK + 0.38, back + 0.72], { color: 0xf0ece2, uv: all('cloth', 1.4) });
    b.box([0.95, 0.03, 1.0], [0.24, DECK + 0.465, back + 0.72], { color: 0x83a4ae, uv: all('cloth', 1.2) }).box([0.34, 0.1, 0.62], [-0.46, DECK + 0.51, back + 0.72], { color: 0xffffff, uv: all('cloth', 0.9) });
  });
  return gear(b, [
    { box: [4, DECK, 4.5], at: [0, DECK / 2, 0], unseen: true }, { box: [1.5, 0.165, 0.4], at: [0, 0.0825, 2.43], unseen: true },
    { box: [3.8, 0.2, 4.28], at: [0, 0.12, 0], shade: true }, { box: [1.36, 0.1, 0.28], at: [0, 0.05, 2.4], shade: true },
    ...[-1, 1].flatMap((s): Block[] => [
      { box: [0.05, 1.45, 3.05], at: [s * 1.56, DECK + 0.72, -0.4] }, { box: [0.95, 1.75, 0.05], at: [s * 1.08, DECK + 0.87, front - 0.04] },
      { box: [1.7, 0.03, 3.9], at: [s * 0.86, 1.95, 0.05], turn: [0, 0, -s * 28], shade: true }, { box: [0.08, 1.4, 0.08], at: [s * 1.62, DECK + 0.7, front + 0.85], unseen: true },
    ]),
    { box: [3.1, 1.75, 0.05], at: [0, DECK + 0.87, back + 0.04] }, { box: [1.4, 0.5, 1], at: [0.02, DECK + 0.25, back + 0.72], unseen: true },
  ]);
}

// --- Around the fire ------------------------------------------------------------------------------------------------

/** 1.8 m long, along x. */
function picnicTable(): Model {
  const b = new Gear();
  /** One of the five boards of the photograph, with its bolts. */
  const plank = (row: number, wide: number, y: number, z: number) => b.box([1.8, 0.042, wide], [0, y, z], {
    uv: (p, n) => spot('table', 0.5 + p.x / 1.8, (Math.abs(n.y) > 0.5 ? 0.115 + row * 0.1925 + (p.z / wide) * 0.176 : 0.09 + row * 0.1925 + p.y * 1.2)),
  });
  for (let i = 0; i < 5; i++) plank(i, 0.139, 0.729, (i - 2) * 0.147);
  for (const s of [-1, 1]) for (const i of [0, 1]) plank(i * 2 + (s > 0 ? 1 : 0), 0.139, 0.439, s * (0.535 + i * 0.147));
  const color = 0xcdbfa9;
  for (const x of [-0.62, 0.62]) {
    b.board([0.04, 0.085, 0.72], [x, 0.665, 0], { color }).board([0.04, 0.095, 1.46], [x, 0.37, 0], { color });
    // The legs stand on the other side of the bars.
    for (const s of [-1, 1]) b.board([0.04, 0.8, 0.09], [x * 0.935, 0.352, s * 0.41], { color, turn: [-s * 28, 0, 0] });
    b.board([0.075, 0.66, 0.04], [x * 0.58, 0.52, 0], { color, turn: [0, 0, x > 0 ? 53 : -53] });
  }
  b.board([0.08, 0.05, 0.68], [0, 0.682, 0], { color });
  return gear(b, [
    { box: [1.8, 0.05, 0.73], at: [0, 0.727, 0] },
    ...[-1, 1].map((s): Block => ({ box: [1.8, 0.05, 0.29], at: [0, 0.436, s * 0.61] })),
    ...[-0.61, 0.61].flatMap((x): Block[] => [{ box: [0.08, 0.1, 1.46], at: [x, 0.37, 0], shade: true }, { box: [0.08, 0.7, 0.6], at: [x, 0.35, 0], unseen: true }]),
  ]);
}

/** A steel ring in the ground with a grill that swings over the fire. */
function fireRing(): Model {
  const b = new Gear();
  const wall_ = (r: number, out: boolean) => b.surface(16, 1, (u, v) => { const a = (out ? u : 1 - u) * Math.PI * 2; return [Math.sin(a) * r, v * 0.3, Math.cos(a) * r]; }, { color: out ? 0xffffff : 0x8a807a, uvAt: (u, v) => spot('rust', fold(u * 3), 1 - v * 0.8) });
  wall_(0.375, true);
  wall_(0.355, false);
  b.surface(16, 1, (u, v) => { const a = u * Math.PI * 2; const r = mix(0.375, 0.355, v); return [Math.sin(a) * r, 0.3, Math.cos(a) * r]; }, { color: 0xc9b8aa, uvAt: (u, v) => spot('rust', fold(u * 3), v * 0.1) });
  b.disc(16, (u) => [Math.sin(u * 2 * Math.PI) * 0.355, 0.05, Math.cos(u * 2 * Math.PI) * 0.355], { color: 0x4d4a48, view: 'stone', rise: 0.03 });
  for (const s of [-1, 1]) b.box([0.05, 0.26, 0.09], [s * 0.4, 0.33, -0.06], { uv: all('rust', 0.5) });
  b.log([-0.2, 0.11, 0.1], [0.19, 0.13, -0.06], 0.045, { view: 'bark', color: 0x5a5048, sides: 6 }).log([-0.12, 0.12, -0.16], [0.13, 0.17, 0.17], 0.04, { view: 'bark', color: 0x4a423c, sides: 6 });
  const iron = { color: 0x565250, gloss: 0.15 };
  b.box([0.76, 0.014, 0.016], [0, 0.4, -0.29], iron).box([0.76, 0.014, 0.016], [0, 0.4, 0.05], iron);
  for (let i = 0; i < 7; i++) b.box([0.01, 0.01, 0.34], [-0.33 + i * 0.11, 0.404, -0.12], iron);
  return gear(b, [
    ...[0, 45, 90, 135].map((turn): Block => ({ box: [0.7, 0.28, 0.28], at: [0, 0.14, 0], turn: [0, turn, 0], unseen: true })),
    { box: [0.52, 0.04, 0.52], at: [0, 0.02, 0], shade: true },
    ...[0, 60, 120, 180, 240, 300].map((turn): Block => { const a = (turn * Math.PI) / 180; return { box: [0.4, 0.28, 0.012], at: [Math.sin(a) * 0.365, 0.14, Math.cos(a) * 0.365], turn: [0, turn, 0], shade: true }; }),
  ]);
}

/** A round lump, a bit different for each seed. */
function lump(b: Gear, [w, h, d]: V3, at: V3, turn: number, seed: number, color: number, view: View = 'stone') {
  const shape = new SphereGeometry(0.5, 6, 3, 0, Math.PI * 2, 0, Math.PI * 0.75);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.12 * Math.sin(x * 7 + seed * 2.1) * Math.cos(z * 6 + seed) + 0.08 * Math.sin(y * 9 + seed * 3.7);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return b.add(shape, { at, turn: [0, turn, 0], scale: [w, h, d], color, uv: all(view, 0.45) });
}

/** Field stones in a ring around burnt logs. */
function fireStones(): Model {
  const b = new Gear();
  const COUNT = 10;
  for (let i = 0; i < COUNT; i++) {
    const a = (i / COUNT) * 360;
    const wide = 0.29 + 0.04 * Math.sin(i * 2.3);
    lump(b, [wide, 0.16 + 0.035 * Math.sin(i * 4.1), 0.18], [Math.sin((a * Math.PI) / 180) * 0.485, 0.055, Math.cos((a * Math.PI) / 180) * 0.485], a, i, [0xf0e8dc, 0xc9c2b8, 0xe0d2c0, 0xb7b3ae][i % 4]);
  }
  b.disc(10, (u) => [Math.sin(u * 2 * Math.PI) * 0.44, 0.012, Math.cos(u * 2 * Math.PI) * 0.44], { color: 0x6a6460, middle: 0x35312f, view: 'stone', rise: 0.03 });
  for (const [from, to, r] of [[[-0.26, 0.07, 0.12], [0.24, 0.1, -0.08], 0.05], [[-0.1, 0.1, -0.26], [0.1, 0.17, 0.22], 0.045], [[0.22, 0.06, 0.18], [-0.16, 0.2, -0.1], 0.04]] as [V3, V3, number][]) b.log(from, to, r, { view: 'bark', color: 0x4c443e, sides: 5 });
  return gear(b, [
    ...[0, 45, 90, 135].map((turn): Block => ({ box: [1.08, 0.13, 0.44], at: [0, 0.065, 0], turn: [0, turn, 0], unseen: true })),
    ...[0, 60, 120, 180, 240, 300].map((turn): Block => { const a = (turn * Math.PI) / 180; return { box: [0.5, 0.1, 0.12], at: [Math.sin(a) * 0.47, 0.05, Math.cos(a) * 0.47], turn: [0, turn, 0], shade: true }; }),
  ]);
}

/** A folding chair with crossed legs. */
function campChair(dye: number, dark: number): Model {
  const b = new Gear();
  const steel = { sides: 4, color: 0x9da2a6, gloss: 0.35 };
  const seat = (u: number, v: number): V3 => [(u - 0.5) * 0.5, 0.42 - 0.06 * Math.sin(u * Math.PI) * (1 - v * 0.3) - 0.05 * v, 0.24 - v * (0.42 + 0.05 * Math.sin(u * Math.PI))];
  cloth(b, 4, 3, seat, { color: dye, uvAt: wrinkles(0.1, 0.1, 0.6, 0.7) });
  cloth(b, 4, 4, (u, v) => [(u - 0.5) * (0.5 + 0.04 * v), 0.37 - 0.042 * Math.sin(u * Math.PI) * (1 - v) + v * 0.52, -0.18 - 0.14 * v - 0.05 * Math.sin(u * Math.PI)], { color: dye, uvAt: wrinkles(0.3, 0, 0.9, 1), tintAt: (_, v) => (v > 0.9 ? 0.7 : 1) });
  for (const s of [-1, 1]) {
    b.pipe([[s * 0.27, 0.02, -0.26], [s * 0.26, 0.42, -0.2], [s * 0.28, 0.9, -0.33]], 0.011, steel);
    b.pipe([[s * 0.27, 0.02, 0.27], [s * 0.28, 0.6, 0.25]], 0.011, steel);
    // Crossed bars at the side, in front and behind.
    b.pipe([[s * 0.275, 0.03, 0.27], [s * 0.275, 0.42, -0.19]], 0.008, steel).pipe([[s * 0.285, 0.03, -0.26], [s * 0.285, 0.42, 0.25]], 0.008, steel);
    b.pipe([[s * 0.27, 0.03, 0.28], [-s * 0.26, 0.41, 0.25 + s * 0.012]], 0.008, steel).pipe([[s * 0.27, 0.03, -0.27], [-s * 0.26, 0.38, -0.2 + s * 0.012]], 0.008, steel);
    cloth(b, 1, 3, (u, v) => [s * 0.285 + (u - 0.5) * 0.08, 0.61 + 0.02 * Math.cos(v * Math.PI * 2), 0.28 - v * 0.52], { color: dark });
    for (const z of [0.27, -0.26]) b.box([0.05, 0.03, 0.05], [s * 0.27, 0.015, z], { color: 0x2c2e30 });
  }
  return gear(b, [
    { box: [0.48, 0.03, 0.38], at: [0, 0.3, 0.03], shade: true }, { box: [0.48, 0.44, 0.01], at: [0, 0.65, -0.345], turn: [-15, 0, 0], shade: true },
    { box: [0.58, 0.42, 0.56], at: [0, 0.21, 0], unseen: true }, { box: [0.56, 0.5, 0.1], at: [0, 0.65, -0.28], unseen: true },
  ]);
}

/** A petrol lantern, 30 cm high. */
function lantern(): Model {
  const b = new Gear();
  const green = { color: 0x2f5a3c, gloss: 0.45, sides: 10 };
  b.lathe([[0, 0], [0.07, 0], [0.074, 0.01], [0.074, 0.075], [0.055, 0.098], [0.03, 0.105]], [0, 0, 0], green);
  b.lathe([[0.03, 0.1], [0.05, 0.105], [0.052, 0.12], [0.05, 0.125]], [0, 0, 0], { color: 0xa9aeb0, gloss: 0.5, sides: 10 });
  b.lathe([[0.046, 0.122], [0.05, 0.15], [0.05, 0.19], [0.046, 0.215]], [0, 0, 0], { color: 0xf4edd2, gloss: 0.5, sides: 10 });
  b.lathe([[0.07, 0.212], [0.068, 0.226], [0.04, 0.244], [0.036, 0.262], [0, 0.268]], [0, 0, 0], green);
  b.pipe(Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI; return [Math.cos(a) * 0.075, 0.2 + Math.sin(a) * 0.12, 0]; }), 0.003, { sides: 3, color: 0x8f9496 });
  return gear(b, round([0.14, 0.26, 0.14], [0, 0.13, 0], 0.4));
}

/** A box with everything round about it. */
export function soft(b: Gear, size: V3, at: V3, color: number, { view = 'cloth', gloss = 0 }: { view?: View; gloss?: number } = {}) {
  const shape = new SphereGeometry(0.5, 8, 5);
  const p = shape.attributes.position;
  // A ball, pushed toward a box.
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...([p.getX(i), p.getY(i), p.getZ(i)].map((c) => Math.sign(c) * (Math.abs(c * 2) ** 0.62) * 0.5) as V3));
  shape.computeVertexNormals();
  return b.add(shape, { at, scale: size, color, gloss, uv: all(view, 0.6) });
}


function backpack(): Model {
  const b = new Gear();
  soft(b, [0.32, 0.5, 0.2], [0, 0.26, 0], 0x4a6078);
  soft(b, [0.3, 0.12, 0.23], [0, 0.49, 0.005], 0x34435a);
  soft(b, [0.24, 0.22, 0.1], [0, 0.16, 0.1], 0x3f526a);
  for (const s of [-1, 1]) soft(b, [0.09, 0.2, 0.13], [s * 0.17, 0.14, 0.01], 0x34435a);
  b.log([-0.2, 0.6, -0.01], [0.2, 0.6, -0.01], 0.055, { view: 'cloth', color: 0xc08848, sides: 8, ends: false });
  for (const s of [-1, 1]) {
    b.ball(0.054, [s * 0.2, 0.6, -0.01], { sides: 7, color: 0x9c6c38, scale: [0.35, 1, 1] });
    b.box([0.025, 0.01, 0.13], [s * 0.1, 0.655, -0.01], { color: 0x26282c });
    b.pipe([[s * 0.08, 0.47, -0.09], [s * 0.1, 0.4, -0.15], [s * 0.12, 0.2, -0.13], [s * 0.13, 0.08, -0.08]], 0.018, { sides: 4, color: 0x26303e });
    b.box([0.022, 0.1, 0.012], [s * 0.07, 0.4, 0.106], { color: 0xb9b2a0 });
  }
  return gear(b, round([0.36, 0.62, 0.26], [0, 0.31, 0], 0.3));
}

/** A low stack of split logs, 0.9 m wide. */
function firewood(): Model {
  const b = new Gear();
  const rows = [5, 4, 2];
  rows.forEach((count, row) => {
    for (let i = 0; i < count; i++) {
      const [x, y] = [(i - (count - 1) / 2) * 0.176 + 0.012 * Math.sin(i * 5 + row), 0.08 + row * 0.142];
      const z = 0.03 * Math.sin(i * 3.7 + row * 2);
      b.log([x, y, 0.21 + z], [x, y, -0.21 + z], 0.078 + 0.008 * Math.sin(i * 7 + row), { view: 'bark', color: 0xe0d2c4, sides: 7 });
    }
  });
  return gear(b, [
    { box: [0.86, 0.15, 0.42], at: [0, 0.075, 0], unseen: true }, { box: [0.66, 0.15, 0.42], at: [0, 0.225, 0], unseen: true }, { box: [0.3, 0.14, 0.42], at: [0, 0.37, 0], unseen: true },
    { box: [0.74, 0.08, 0.34], at: [0, 0.08, 0], shade: true }, { box: [0.56, 0.08, 0.34], at: [0, 0.22, 0], shade: true },
  ]);
}

/** A wooden post with the number of the site burnt into it. */
export function sitePost(n: number): Model {
  const b = new Gear();
  const color = 0xf0dcc0;
  b.post(0.12, 0.9, 0, 0, { view: 'log', color });
  // Its top is cut to all sides, so that the rain runs off.
  b.rod(0.0849, 0.045, [0, 0.9225, 0], { sides: 4, top: 0.05, turn: [0, 45, 0], color, uv: all('log', 0.5) });
  const digits = String(n);
  const size = digits.length > 1 ? 1.05 : 1.4;
  const [wide, high] = [0.075 * size, 0.084 * size];
  [...digits].forEach((digit, i) => {
    const x = (i - (digits.length - 1) / 2) * 0.05;
    const left = Number(digit) / 10;
    b.quad([[x - wide / 2, 0.75 - high / 2, 0.0625], [x + wide / 2, 0.75 - high / 2, 0.0625], [x + wide / 2, 0.75 + high / 2, 0.0625], [x - wide / 2, 0.75 + high / 2, 0.0625]], { uvAt: (u, v) => spot('digits', left + u / 10, 1 - v) });
  });
  // The sign of a tent under it, on a small plate.
  b.box([0.09, 0.09, 0.012], [0, 0.63, 0.063], { color: 0xc98a4c, uv: all('log', 0.6) });
  for (const s of [-1, 1]) b.box([0.007, 0.06, 0.003], [s * 0.0145, 0.63, 0.0705], { turn: [0, 0, s * 28], color: 0x2e1c12 });
  return gear(b, [{ box: [0.12, 0.94, 0.12], at: [0, 0.47, 0] }]);
}

function bicycle(): Model {
  const b = new Gear();
  const RED = { sides: 5, color: 0xa03030, gloss: 0.4 };
  const steel = { sides: 3, color: 0xa4a8ac, gloss: 0.4 };
  const [BACK, FRONT, R]: [V3, V3, number] = [[-0.52, 0.34, 0], [0.53, 0.34, 0], 0.325];
  for (const [x, y] of [BACK, FRONT]) {
    b.add(new TorusGeometry(R, 0.02, 3, 16), { at: [x, y, 0], color: 0x26282a });
    for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 4 + 0.2; b.pipe([[x - Math.cos(a) * R, y - Math.sin(a) * R, 0], [x + Math.cos(a) * R, y + Math.sin(a) * R, 0]], 0.003, steel); }
  }
  const [crank, seat, head]: V3[] = [[-0.08, 0.3, 0], [-0.22, 0.78, 0], [0.33, 0.8, 0]];
  b.pipe([crank, seat], 0.017, RED).pipe([seat, head], 0.017, RED).pipe([crank, [0.36, 0.72, 0]], 0.019, RED);
  for (const s of [-1, 1]) {
    b.pipe([crank, [BACK[0], BACK[1], s * 0.05]], 0.01, { ...RED, sides: 3 }).pipe([seat, [BACK[0], BACK[1], s * 0.05]], 0.009, { ...RED, sides: 3 });
    b.pipe([[0.37, 0.68, s * 0.03], [FRONT[0], FRONT[1], s * 0.05]], 0.012, { sides: 4, color: 0x2c2f33 });
    b.pipe([[-0.08 + s * 0.12, 0.3 - s * 0.12, s * 0.08], [-0.08, 0.3, s * 0.06]], 0.009, steel).box([0.09, 0.02, 0.07], [-0.08 + s * 0.12, 0.3 - s * 0.12, s * 0.12], { color: 0x2c2f33 });
    b.pipe([[0.33, 0.96, 0], [0.31, 0.98, s * 0.2]], 0.012, steel).pipe([[0.31, 0.98, s * 0.2], [0.28, 0.98, s * 0.31]], 0.017, { sides: 4, color: 0x26282a });
  }
  b.pipe([[0.36, 0.7, 0], [0.33, 0.96, 0]], 0.016, steel).pipe([seat, [-0.25, 0.9, 0]], 0.012, steel);
  b.add(new TorusGeometry(0.08, 0.01, 3, 10), { at: [-0.08, 0.3, 0.05], color: 0x5a5d60 });
  b.pipe([[-0.08, 0.38, 0.05], [-0.52, 0.375, 0.05]], 0.005, { sides: 3, color: 0x3a3c3e }).pipe([[-0.08, 0.22, 0.05], [-0.52, 0.305, 0.05]], 0.005, { sides: 3, color: 0x3a3c3e });
  b.ball(0.5, [-0.27, 0.92, 0], { sides: 6, scale: [0.27, 0.07, 0.14], color: 0x232527 });
  return gear(b, [{ box: [1.65, 0.5, 0.05], at: [0, 0.36, 0], shade: true }, { box: [1.7, 0.95, 0.2], at: [0, 0.48, 0], unseen: true }]);
}

// --- Games ----------------------------------------------------------------------------------------------------------

/** A box of sand with an iron stake, 1.2 x 1.5 m, and two shoes that were thrown. */
function horseshoePit(): Model {
  const b = new Gear();
  for (const s of [-1, 1]) b.board([0.09, 0.14, 1.5], [s * 0.6, 0.05, 0]).board([1.11, 0.13, 0.09], [0, 0.05, s * 0.705]);
  b.surface(4, 5, (u, v) => [(u - 0.5) * 1.11, 0.065 + 0.018 * Math.sin(u * 9) * Math.cos(v * 11), (0.5 - v) * 1.32], { color: 0xe2c794, uvAt: (u, v) => spot('rough', u, v) });
  b.rod(0.014, 0.4, [0, 0.24, 0], { sides: 6, uv: all('rust', 0.5), color: 0xffffff });
  const shoe = (at: V3, turn: V3) => {
    const g = new Builder(all('rust', 0.3));
    g.pipe(Array.from({ length: 8 }, (_, i) => { const a = -0.7 + (i / 7) * (Math.PI + 1.4); return [Math.cos(a) * 0.075, 0, -Math.sin(a) * 0.09]; }), 0.012, { sides: 4, color: 0xb9b4b0 });
    b.join(g, at, turn);
  };
  shoe([0.02, 0.095, 0.03], [8, 40, 0]);
  shoe([-0.28, 0.092, 0.3], [0, -70, 6]);
  return gear(b, [{ box: [1.29, 0.12, 1.59], at: [0, 0.06, 0], unseen: true }, { box: [0.04, 0.4, 0.04], at: [0, 0.24, 0] }]);
}

/** The top bar of the swing, from the ground to its middle. */
export const SWING_BAR = 2.2;
/** Two pairs of logs with a bar over them, 3 m wide. */
function swingFrame(): Model {
  const b = new Gear();
  b.log([-1.5, SWING_BAR, 0], [1.5, SWING_BAR, 0], 0.08, { cells: 4, sides: 9 });
  const legs: Block[] = [];
  for (const s of [-1, 1]) {
    for (const f of [-1, 1]) {
      b.log([s * 1.42, -0.05, f * 0.95], [s * 1.28, 2.24, f * 0.07], 0.075, { cells: 4, top: 0.065, dug: 0.06 });
      const leg = (thick: number): Block => ({ box: [thick, 2.35, thick], at: [s * 1.35, 1.1, f * 0.51], turn: [-f * 21, 0, 0] });
      legs.push({ ...leg(0.13), unseen: true }, { ...leg(0.04), shade: true });
    }
    b.log([s * 1.405, 0.75, -0.72], [s * 1.405, 0.75, 0.72], 0.045, { sides: 6 });
  }
  return gear(b, [{ box: [3, 0.15, 0.15], at: [0, SWING_BAR, 0], unseen: true }, { box: [2.9, 0.05, 0.05], at: [0, SWING_BAR, 0], shade: true }, ...legs]);
}

/** Hangs from the bar at 0 down to 1.75 under it. */
function swingSeat(): Model {
  const b = new Gear();
  b.loose = true;
  for (const s of [-1, 1]) {
    // A chain: flat links that stand across each other.
    for (const turn of [0, 90]) b.box([0.022, 1.72, 0.003], [s * 0.24, -0.86, 0], { turn: [0, turn, 0], uv: (p) => spot('metal', fold(p.y * 0.8), 0.5), color: 0x8b8f92, gloss: 0.3 });
    b.box([0.05, 0.03, 0.06], [s * 0.24, -1.705, 0], { color: 0x5b5e60 });
  }
  b.board([0.56, 0.035, 0.2], [0, -1.7325, 0]);
  return gear(b, []);
}

// --- Food -----------------------------------------------------------------------------------------------------------

const STEEL = 0x7d7a5c;
/** A steel locker that a bear cannot open. Its door is a thing of its own. */
function locker(): Model {
  const b = new Gear();
  const paint = { color: STEEL, uv: all('metal', 0.9), gloss: 0.12 };
  const parts: [V3, V3][] = [
    [[0.8, 0.02, 0.5], [0, 1.34, 0]], [[0.8, 0.02, 0.5], [0, 0.81, 0]], [[0.76, 0.51, 0.02], [0, 1.075, -0.24]],
    ...[-1, 1].map((s): [V3, V3] => [[0.02, 0.51, 0.5], [s * 0.39, 1.075, 0]]),
  ];
  for (const [size, at] of parts) b.box(size, at, paint);
  for (const y of [1.314, 0.836]) b.box([0.758, 0.032, 0.03], [0, y, 0.232], paint);
  b.box([0.758, 0.012, 0.42], [0, 1.07, -0.02], paint);
  for (const s of [-1, 1]) b.box([0.08, 0.798, 0.08], [s * 0.26, 0.4, 0], paint).box([0.18, 0.012, 0.22], [s * 0.26, 0.008, 0], paint);
  return gear(b, [...parts.map(([box, at]) => ({ box, at })), ...[-1, 1].map((s): Block => ({ box: [0.08, 0.8, 0.08], at: [s * 0.26, 0.4, 0] }))]);
}

function lockerDoor(): Model {
  const b = new Gear();
  b.loose = true;
  const paint = { color: STEEL, uv: all('metal', 0.9), gloss: 0.12 };
  b.box([0.76, 0.45, 0.018], [0, 0, -0.006], paint).box([0.66, 0.35, 0.012], [0, 0, 0.009], { ...paint, color: 0x86836a });
  b.pipe([[-0.15, -0.16, 0.01], [-0.14, -0.16, 0.05], [0.14, -0.16, 0.05], [0.15, -0.16, 0.01]], 0.011, { sides: 6, color: 0x2f302c, gloss: 0.3 });
  for (const s of [-1, 1]) b.box([0.05, 0.05, 0.008], [s * 0.15, -0.16, 0.017], { color: 0x3c3d36 });
  // A plate that says whom it is for.
  b.box([0.2, 0.1, 0.004], [0, 0.07, 0.0165], { color: 0xd8c25a });
  for (const [size, at] of [[[0.075, 0.04, 0.003], [0, 0.06, 0.0195]], [[0.03, 0.03, 0.003], [0.045, 0.075, 0.0195]], [[0.012, 0.02, 0.003], [-0.028, 0.034, 0.0195]], [[0.012, 0.02, 0.003], [0.024, 0.034, 0.0195]]] as [V3, V3][]) b.box(size, at, { color: 0x2b2620 });
  return gear(b, [{ box: [0.76, 0.45, 0.03], at: [0, 0, 0] }]);
}

/** A box that is wider at the top than at the bottom, without a lid: width and depth of both, and from which height to which. */
export function tub(b: Gear, [w0, d0]: [number, number], [w1, d1]: [number, number], y0: number, y1: number, look: { color: number; gloss?: number }) {
  const ring = (y: number, w: number, d: number): V3[] => [[-w, y, d], [w, y, d], [w, y, -d], [-w, y, -d]];
  const [low, high] = [ring(y0, w0 / 2, d0 / 2), ring(y1, w1 / 2, d1 / 2)];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad([low[i], low[j], high[j], high[i]], look); }
  return b.quad([low[3], low[2], low[1], low[0]], look);
}

/** A log with a lantern under a little roof. Its light is at 2.95 m. */
function lampPost(): Model {
  const b = new Gear();
  b.log([0, -0.05, 0], [0, 2.78, 0], 0.075, { cells: 4, top: 0.062, dug: 0.06, color: 0xd9bf9a });
  const iron = { color: 0x2f3130, gloss: 0.2 };
  b.box([0.2, 0.025, 0.2], [0, 2.79, 0], iron);
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box([0.014, 0.3, 0.014], [x * 0.085, 2.945, z * 0.085], iron);
  b.lathe([[0.19, 0], [0.13, 0.06], [0.03, 0.12], [0, 0.125]], [0, 3.09, 0], { ...iron, sides: 8 });
  b.rod(0.045, 0.16, [0, 2.9, 0], { color: 0xfff3d8, sides: 8 });
  return gear(b, [{ box: [0.15, 2.8, 0.15], at: [0, 1.4, 0], unseen: true }, { box: [0.06, 2.8, 0.06], at: [0, 1.4, 0], shade: true }]);
}

/** An apple crate, upside down: a table for a lantern and a book. */
function crate(): Model {
  const b = new Gear();
  for (let i = 0; i < 4; i++) b.board([0.86, 0.02, 0.105], [0, 0.44, -0.168 + i * 0.112], { color: i % 2 ? 0xd2ae7c : 0xbf9a68 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      b.board([0.84, 0.11, 0.016], [0, 0.075 + i * 0.14, s * 0.212], { color: i % 2 ? 0xc6a272 : 0xb48f5f });
      b.board([0.016, 0.11, 0.41], [s * 0.42, 0.075 + i * 0.14, 0], { color: i % 2 ? 0xb48f5f : 0xc6a272 });
    }
    for (const t of [-1, 1]) b.board([0.04, 0.43, 0.04], [s * 0.39, 0.215, t * 0.18], { color: 0x9a7850 });
  }
  return gear(b, [{ box: [0.86, 0.45, 0.45], at: [0, 0.225, 0] }]);
}

/** The top of the blanket on the bed of the canvas tent. It folds back: its hinge line is at 0 and it reaches to -x. */
function bedCover(): Model {
  const b = new Gear();
  b.box([0.5, 0.035, 1.03], [-0.25, 0.012, 0], { color: 0xa9563f, uv: all('cloth', 1.2) }).box([0.09, 0.012, 1.035], [-0.45, 0.034, 0], { color: 0xf0ece2, uv: all('cloth', 1.2) });
  for (const s of [-1, 1]) b.box([0.5, 0.16, 0.02], [-0.25, -0.07, s * 0.51], { color: 0xa9563f, uv: all('cloth', 1.2) });
  return gear(b, []);
}

/** One log for the fire, 0.4 m long, with its middle at 0. */
function fireLog(): Model {
  const b = new Gear();
  b.loose = true;
  b.log([-0.2, 0, 0], [0.2, 0, 0], 0.07, { sides: 9 });
  return gear(b, []);
}

/** 0.5 x 0.26 x 0.32 m, with its middle at 0. */
function cooler(color: number): Model {
  const b = new Gear();
  b.loose = true;
  const paint = { gloss: 0.25 };
  tub(b, [0.444, 0.264], [0.48, 0.3], -0.13, 0.066, { color, gloss: 0.25 });
  b.box([0.5, 0.045, 0.32], [0, 0.088, 0], { ...paint, color: 0xf2f1ec }).box([0.44, 0.02, 0.26], [0, 0.12, 0], { ...paint, color: 0xf6f5f0 });
  for (const s of [-1, 1]) b.box([0.012, 0.03, 0.14], [s * 0.243, 0.02, 0], { color: 0xe8e6de });
  b.box([0.1, 0.05, 0.006], [0, -0.01, 0.1455], { color: 0xe8e6de, turn: [5, 0, 0] });
  return gear(b, [{ box: [0.5, 0.26, 0.32], at: [0, 0, 0] }]);
}

export const MODELS: Models = {
  tent_small: () => dome(smallTent),
  tent_large: family,
  tent_blue: () => dome(blueTent),
  tent_canvas: canvas,
  picnic_table: picnicTable,
  fire_ring: fireRing,
  fire_stones: fireStones,
  camp_chair: () => campChair(0x74879a, 0x3a4450),
  camp_chair_green: () => campChair(0x6d7a58, 0x363d30),
  lantern,
  backpack,
  firewood,
  site_post: () => sitePost(5),
  bicycle,
  horseshoe_pit: horseshoePit,
  swing_frame: swingFrame,
  swing_seat: swingSeat,
  locker,
  locker_door: lockerDoor,
  lamp_post: lampPost,
  crate,
  bed_cover: bedCover,
  fire_log: fireLog,
  cooler_blue: () => cooler(0x2f5f9e),
  cooler_red: () => cooler(0xb23a34),
};
