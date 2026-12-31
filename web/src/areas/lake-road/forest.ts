import { Color, Mesh, Vector3, type Fog } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { V3 } from '../../engine/shapes';
import { BARK, barkAt } from '../../nature/bark';
import { AT_LAKE, dice, GORGE, GORGE_ZONE, groundAt, LAKE_ZONE, lipAt, LOOP, PIECE, TREE } from './layout';
import { BEHIND, MADE, type RoadLoop } from './loop';
import type { Paints } from './paints';

/** Pictures of leaves, four across and two down. Every stem comes in at the middle of the lower edge. */
const LEAVES = { maple: [0, 0], oak: [1, 0], pine: [2, 0], spruce: [3, 0], fern: [0, 1], shrub: [1, 1], grass: [2, 1], dead: [3, 1] } as const;
type Leaf = keyof typeof LEAVES;
export type TreeKind = 'maple' | 'oak' | 'pine' | 'spruce' | 'birch';
/** The pictures of the leaves are darker than leaves under a bright sky. */
const BRIGHT = 1.7;

const [A, B, C] = [new Vector3(), new Vector3(), new Vector3()];
const c = new Color();

/** Collects trees and bushes and puts them in the scene in pieces along the road. */
export class Grove {
  private wood = new Map<number, Builder>();
  private leaves = new Map<number, Builder>();
  private distantWood = new Map<number, Builder>();
  private distantLeaves = new Map<number, Builder>();
  roll: () => number;

  /** The compact grove uses separate batches on each side of the road. */
  constructor(seed = 17, private onePiece = false, private compact = false, private distanceDetail = false) { this.roll = dice(seed); }

  private piece(of: Map<number, Builder>, x: number, z: number) {
    const along = Math.floor(z / PIECE);
    const key = this.onePiece ? 0 : this.compact ? 2 * along + Number(x >= 0) : along;
    let piece = of.get(key);
    if (!piece) of.set(key, piece = new Builder());
    return piece;
  }

  plantTree(tree: Grove, x: number, y: number, z: number, size: number, turn: number) {
    const at: V3 = [x, y, z], rotation: V3 = [0, turn, 0], scale: V3 = [size, size, size];
    for (const [to, from] of [[this.wood, tree.wood], [this.leaves, tree.leaves]]) {
      for (const shape of from.values()) this.piece(to, x, z).join(shape, at, rotation, false, scale);
    }
  }

  /** One branch, fern or tuft: a flat picture that starts at `at` and goes `long` metres along `way`. `lean` turns it about that line. */
  card(leaf: Leaf, at: V3, way: Vector3, lean: number, wide: number, long: number, tint: Color | number, sway: number, foot = 0.62, distant = false) {
    const piece = this.piece(this.leaves, at[0], at[2]);
    const simplified = this.distanceDetail && distant ? this.piece(this.distantLeaves, at[0], at[2]) : undefined;
    const [column, row] = LEAVES[leaf];
    A.copy(way).normalize();
    B.set(-A.z, 0, A.x);
    if (B.lengthSq() < 1e-4) B.set(1, 0, 0);
    B.normalize().applyAxisAngle(A, lean).multiplyScalar(wide / 2);
    const first = piece.corners;
    const farFirst = simplified?.corners ?? 0;
    const flip = this.roll() > 0.5 ? 1 : -1;
    c.set(tint as Color);
    for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
      C.set(...at).addScaledVector(A, long * t).addScaledVector(B, s);
      piece.positions.push(C.x, C.y, C.z);
      piece.normals.push(0, 1, 0);
      piece.uvs.push((column + 0.5 + s * flip * 0.492) / 4, (row + 0.994 - t * 0.986) / 2);
      const light = foot + (1 - foot) * t;
      piece.colors.push(c.r * light * BRIGHT, c.g * light * BRIGHT, c.b * light * BRIGHT);
      piece.gloss.push(sway * t);
      if (simplified) {
        if (t) C.addScaledVector(B, s * 0.3);
        simplified.positions.push(C.x, C.y, C.z);
        simplified.normals.push(0, 1, 0);
        simplified.uvs.push((column + 0.5 + s * flip * 0.492) / 4, (row + 0.994 - t * 0.986) / 2);
        simplified.colors.push(c.r * light * BRIGHT, c.g * light * BRIGHT, c.b * light * BRIGHT);
        simplified.gloss.push(sway * t);
      }
    }
    piece.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    simplified?.indices.push(farFirst, farFirst + 1, farFirst + 2, farFirst, farFirst + 2, farFirst + 3);
  }

  /** A trunk that leans a little and gets thinner. */
  trunk(kind: keyof typeof BARK, [x, y, z]: V3, tall: number, radius: number, lean: [number, number], sides = 8, dark = 1) {
    const compact = this.compact || this.onePiece;
    const rows = Math.abs(z - TREE) < 110 || compact ? 2 : 5;
    const point = (u: number, v: number): V3 => {
      const a = u * Math.PI * 2;
      const flare = 1 + 0.5 * Math.max(0, 1 - v * tall / 0.7) ** 2;
      const r = radius * (1 - 0.72 * v) * flare;
      const bend = v * v * tall;
      return [x + Math.cos(a) * r + lean[0] * bend, y - 0.1 + v * tall, z - Math.sin(a) * r + lean[1] * bend];
    };
    const look = { uvAt: (u: number, v: number) => barkAt(kind, u, v * tall), tintAt: (_: number, v: number) => dark * (0.62 + 0.38 * Math.min(1, v * tall / 1.5)) * (1 - 0.35 * v) };
    this.piece(this.wood, x, z).surface(compact ? 5 : sides, rows, point, look);
    if (this.distanceDetail) this.piece(this.distantWood, x, z).surface(4, 1, point, look);
  }

  /** A whole tree. `rich` is how many branches it has: fewer further from the road. */
  tree(kind: TreeKind, x: number, y: number, z: number, tall: number, rich = 1, dark = 1) {
    const { roll } = this;
    const lean: [number, number] = [(roll() - 0.5) * 0.05 - Math.sign(x) * 0.015, (roll() - 0.5) * 0.05];
    const thick = { maple: 0.017, oak: 0.021, pine: 0.0155, spruce: 0.014, birch: 0.009 }[kind] * tall * (0.85 + roll() * 0.4);
    this.trunk({ maple: 'oak', oak: 'oak', pine: 'pine', spruce: 'pine', birch: 'birch' }[kind] as keyof typeof BARK, [x, y, z], tall * 0.97, thick, lean, rich < 0.7 ? 6 : 8, dark);
    const tint = new Color();
    const own = new Color().setHSL(0.26 + (roll() - 0.5) * 0.1, 0.22, 0.8);
    if (kind === 'birch') own.set(0xf2efb4);
    if (kind === 'pine' || kind === 'spruce') own.setHSL(0.3 + (roll() - 0.5) * 0.1, 0.12, 0.86);
    const [from, count, longest, shortest] = {
      maple: [0.24, 26, 3.1, 1.7], oak: [0.27, 25, 3.3, 1.8], pine: [0.42, 26, 2.6, 1.5], spruce: [0.08, 40, 2.9, 0.7], birch: [0.4, 18, 2.1, 1.2],
    }[kind];
    const number = Math.round(count * rich * (Math.abs(z - TREE) < 110 || this.compact ? 0.74 : 1));
    for (let i = 0; i < number; i++) {
      const up = from + (1 - from) * ((i + roll() * 0.7) / number);
      const a = i * 2.39996 + roll() * 0.8;
      const part = (up - from) / (1 - from);
      const round = kind === 'spruce' ? 1 - part : Math.sin(Math.PI * (0.22 + 0.72 * part)); // a cone, or a round crown
      const long = (shortest + (longest - shortest) * round) * (0.85 + roll() * 0.35) * (rich < 0.7 ? 1.25 : 1);
      const pitch = kind === 'spruce' ? -0.28 + part * 0.7 : kind === 'pine' ? 0.12 + part * 0.7 : 0.1 + part * 1.0;
      const bend = up * up * tall;
      const at: V3 = [x + lean[0] * bend, y + up * tall, z + lean[1] * bend];
      const way = new Vector3(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
      tint.copy(own).multiplyScalar(dark * (0.6 + 0.42 * part) * (0.9 + roll() * 0.2));
      this.card(kind === 'birch' ? 'maple' : kind, at, way, (roll() - 0.5) * 2.2 + (i % 2 ? 0.5 : -0.5), long * (kind === 'spruce' || kind === 'pine' ? 0.85 : 1.05), long, tint, 0.05 + 0.05 * part, 0.55, i % 3 === 0);
    }
  }

  /** A fern, a bush, grass or dead branches on the ground, made of a few pictures that lean outward. */
  plant(leaf: 'fern' | 'shrub' | 'grass' | 'dead', x: number, y: number, z: number, wide: number, high: number, cards: number, tint: number, spread = 0.35) {
    const start = this.roll() * Math.PI;
    for (let i = 0; i < cards; i++) {
      const a = start + (i / cards) * Math.PI * 2;
      const out = spread * (0.6 + this.roll() * 0.8);
      const way = new Vector3(Math.cos(a) * out, 1, Math.sin(a) * out);
      this.card(leaf, [x + Math.cos(a) * wide * 0.12, y - 0.04, z + Math.sin(a) * wide * 0.12], way, 0, wide * (0.85 + this.roll() * 0.3), high * (0.85 + this.roll() * 0.3), c.set(tint).multiplyScalar(0.85 + this.roll() * 0.3).clone(), high * 0.03, 0.5);
    }
  }

  *meshes(paints: Paints) {
    for (const [pieces, material, order] of [[this.wood, paints.bark, 1], [this.leaves, paints.foliage, 2]] as const) {
      for (const piece of pieces.values()) {
        const mesh = new Mesh(piece.build(), material);
        mesh.renderOrder = order;
        yield mesh;
      }
    }
  }

  /** Pieces that lie further away than the fog lets anybody see are not drawn. With a loop they become a part of it. */
  finish(area: Area, paints: Paints, loop?: RoadLoop, detailWithin = Infinity) {
    const fog = area.scene.fog as Fog;
    const { bark } = paints;
    for (const [pieces, distant, material, order] of [[this.wood, this.distantWood, bark, 1], [this.leaves, this.distantLeaves, paints.foliage, 2]] as const) {
      for (const [key, piece] of pieces) {
        if (loop) {
          loop.add(key, piece.build(), material, order, distant.get(key)?.build());
          continue;
        }
        const mesh = new Mesh(piece.build(), material);
        const middle = ((this.compact ? Math.floor(key / 2) : key) + 0.5) * PIECE;
        const across = this.compact ? (Math.abs(key % 2) ? 8 : -8) : 0;
        area.onUpdate(() => {
          const { x, z } = area.game.player.head();
          const along = z - middle;
          mesh.visible = along < fog.far + PIECE && -along < BEHIND + PIECE
            && (x - across) ** 2 + along * along < detailWithin * detailWithin;
        });
        mesh.renderOrder = order;
        area.scene.add(mesh);
        if (this.compact) area.rooms.occludable(mesh, order === 2 ? 0.12 : 0);
      }
    }
  }
}

/** Room for the player, the truck and the puzzle: nothing taller than a hand grows here. */
const cleared = (x: number, z: number) => (z < TREE + 13 && z > TREE - 5 && x > -4.8 && x < 6)
  || (Math.abs(z - TREE) < 3.5 && x > -7.2 && x < -4.7);

/** The forest on both sides of the road between two places. */
export function addForest(grove: Grove, south: number, north: number, groundCover = 1520) {
  const { roll } = grove;
  const kinds: TreeKind[] = ['maple', 'pine', 'oak', 'spruce', 'maple', 'birch', 'oak', 'spruce', 'maple', 'pine'];
  const long = south - north;
  const many = (per100: number) => Math.round((per100 * long) / 100);
  for (const side of [-1, 1]) {
    for (const [near, apart, rich] of [[4.9, 4.1, 1], [7.4, 3.9, 0.75], [10.3, 4.2, 0.5]]) {
      for (let z = south - roll() * 2; z > north; z -= apart * (0.7 + roll() * 0.6)) {
        const x = side * (near + roll() * 1.9 + (side < 0 && near < 5 ? 0.5 : 0));
        const kind = kinds[Math.floor(roll() * kinds.length)];
        const tall = { maple: 9.5, oak: 11, pine: 15, spruce: 10.5, birch: 9.5 }[kind] * (0.8 + roll() * 0.45);
        if (side > 0 && x > lipAt(z) - 0.7) continue;
        if (cleared(x, z)) continue;
        grove.tree(kind, x, groundAt(x, z), z, tall, rich, 1 - (near - 4.9) * 0.045);
      }
    }
  }
  // What grows on the ground: grass along the tracks, ferns behind it, bushes under the trees.
  for (let i = many(groundCover); i > 0; i--) {
    const side = roll() < 0.5 ? -1 : 1;
    const z = north + roll() * long;
    const out = roll();
    const x = side * (2.35 + out * out * 9);
    if (x > lipAt(z) - 0.1) continue;
    if (south === GORGE_ZONE[0] && Math.abs(x) > 6) continue;
    const open = cleared(x, z);
    if (open && (roll() < 0.45 || Math.abs(x) < 2.7)) continue;
    const y = groundAt(x, z);
    const what = roll();
    const far = Math.abs(x) - 2.35;
    if (open || far < 0.9 || what < 0.35) grove.plant('grass', x, y, z, 0.26 + roll() * 0.2, open ? 0.1 + roll() * 0.07 : 0.26 + Math.min(1, far) * (0.2 + roll() * 0.35), 3, roll() < 0.35 ? 0xe8dfae : 0xdfe8cc);
    else if (what < 0.75) grove.plant('fern', x, y, z, 0.6 + roll() * 0.45, 0.5 + roll() * 0.4, 4, roll() < 0.12 ? 0xf0c98a : 0xe2ecd2, 0.75);
    else if (far > 1.6) grove.plant('shrub', x, y, z, 1.1 + roll() * 0.9, 0.9 + roll() * 1.0, 3, 0xd6e0c6, 0.4);
  }
  // Dead wood here and there.
  for (let i = many(17); i > 0; i--) {
    const side = roll() < 0.6 ? -1 : 1;
    const z = north + roll() * long;
    const x = side * (5 + roll() * 5);
    if (x < lipAt(z) - 1 && !cleared(x, z)) grove.plant('dead', x, groundAt(x, z), z, 1.6, 1.1 + roll() * 0.8, 3, 0xbfb3a4, 0.8);
  }
}

/** Trees where the forest comes to the edge of the gorge. */
export function addGorgeForest(grove: Grove) {
  const { roll } = grove;
  const kinds: TreeKind[] = ['maple', 'pine', 'oak', 'spruce'];
  for (let i = 0; i < 18; i++) {
    const z = i % 2 ? GORGE[0] + 2 + roll() * 16 : GORGE[1] - 1 - roll() * 16;
    const x = 7.5 + roll() * 11;
    if (x < lipAt(z) - 0.8) grove.tree(kinds[i % kinds.length], x, groundAt(x, z), z, 9 + roll() * 6, 0.8);
  }
}

interface Wall { points: [number, number][]; tall: number; dark: number; /** Gets lower toward its last point. */ ends?: boolean }
/** The two rows on one side of the plain road. */
const rows = (side: number, south: number, north: number): Wall[] => [
  { points: [[side * 13, south], [side * 13, north]], tall: 14, dark: 1.15 },
  { points: [[side * 19, south], [side * 19, north]], tall: 19, dark: 0.95 },
];

/** The wall of trees behind them, a picture that repeats. Along the gorge there is none on the right. */
export function addForestWall(area: Area, paints: Paints, loop: RoadLoop) {
  const paint = paints.wall;
  for (let key = MADE / PIECE; key < (MADE + LOOP) / PIECE; key++) {
    loop.add(key, drawWall([...rows(-1, (key + 1) * PIECE, key * PIECE), ...rows(1, (key + 1) * PIECE, key * PIECE)]), paint, 4);
  }
  const [south, north] = GORGE;
  const [from, to] = GORGE_ZONE;
  const [lake] = LAKE_ZONE;
  const fixed: Wall[][] = [[
    ...rows(-1, from, to),
    { points: [[13, from], [13, south + 22], [14, south + 12], [17, south + 6], [17.5, 60], [17.5, from]], tall: 14, dark: 1.15 },
    { points: [[19, from], [19, south + 30]], tall: 19, dark: 0.95 },
    { points: [[17.5, -100], [17, north - 5], [14, north - 10], [13, -92], [13, to]], tall: 14, dark: 1.15 },
    { points: [[5, -85], [5, to]], tall: 13, dark: 0.95 },
    { points: [[-6, -63], [-6, to]], tall: 13, dark: 0.95 },
  ], [
    { points: [[-13, lake], [-13.4, AT_LAKE + 12], [-19, AT_LAKE + 1], [-46, AT_LAKE - 4], [-66, AT_LAKE + 4]], tall: 14, dark: 1.05, ends: true },
    { points: [[-19, lake], [-19, AT_LAKE + 14], [-30, AT_LAKE + 5], [-60, AT_LAKE + 3], [-72, AT_LAKE + 9]], tall: 19, dark: 0.9, ends: true },
    { points: [[13, lake], [13.4, AT_LAKE + 12], [19, AT_LAKE + 1], [46, AT_LAKE - 4]], tall: 14, dark: 1.05 },
    { points: [[19, lake], [19, AT_LAKE + 14], [30, AT_LAKE + 5], [60, AT_LAKE + 3]], tall: 19, dark: 0.9 },
  ]];
  for (const walls of fixed) {
    const mesh = new Mesh(drawWall(walls), paint);
    mesh.renderOrder = 4;
    area.scene.add(mesh);
  }
}

function drawWall(walls: Wall[]) {
  const builder = new Builder();
  for (const { points, tall, dark, ends } of walls) {
    // Seen from the road; the picture is there from both sides anyway.
    const long = points.slice(1).map(([x, z], i) => Math.hypot(x - points[i][0], z - points[i][1]));
    const all = long.reduce((a, b) => a + b, 0);
    const along = (t: number): [number, number] => {
      let left = t * all;
      let i = 0;
      while (i < long.length - 1 && left > long[i]) left -= long[i++];
      const part = left / long[i];
      return [points[i][0] + (points[i + 1][0] - points[i][0]) * part, points[i][1] + (points[i + 1][1] - points[i][1]) * part];
    };
    // The picture fits a whole number of times into the LOOP.
    const wide = LOOP / Math.round(LOOP / (tall * 2));
    builder.surface(Math.max(4, Math.round(all / 5)), 3, (u, v) => {
      const [x, z] = along(u);
      return [x + 0.5 * Math.sin((z * Math.PI * 36) / LOOP), (ends ? -4 : -0.6) + v * tall * (ends ? Math.min(1, ((1 - u) * all) / 26 + 0.12) : 1), z];
    }, { uvAt: (u, v) => [(u * all - points[0][1]) / wide, 0.995 - v * 0.985], tintAt: (_, v) => dark * (0.72 + 0.28 * v) });
  }
  return builder.build();
}
