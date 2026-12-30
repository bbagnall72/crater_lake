import { Color, Vector3 } from 'three';
import { Builder, type Uv } from '../engine/build';
import type { V3 } from '../engine/shapes';
import type { Block, Model } from '../areas/campground/models/model';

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
export const photo = (view: View, px: number, py: number) => {
  const [, , , , left, top, right, bottom] = CUTS[view] as number[];
  return spot(view, (px - left) / (right - left), (py - top) / (bottom - top));
};

export const fold = (a: number) => Math.abs((((a % 2) + 2) % 2) - 1);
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

export type Sheet = Parameters<Builder['surface']>[3];
export type Point = (u: number, v: number) => V3;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const between = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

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
