import { Mesh } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { drawBoulder, ROADBLOCK } from '../../objects/roadblock';
import { GORGE, lipAt, RIVER, riverAt, TREE, dice } from './layout';
import type { Grove } from './forest';
import type { Paints } from './paints';

const [FROM, TO] = [GORGE[0] + 92, GORGE[1] - 48];
/** Half the width of the river. */
const HALF = 8;
/** The foot of the cliff, as metres out from its edge, and how high that is. */
const FOOT = { out: 2.4, y: -15 };

const wave = (a: number, b: number) => Math.sin(a * 0.9 + Math.sin(b * 0.7) * 1.3) * Math.sin(b * 0.8 + a * 0.23);
/** The haze between the truck and there. */
const veil = (x: number, y: number, z: number) => 0.62 * (1 - Math.exp(-Math.max(0, Math.hypot(x, y, z - TREE) - 25) / 150));

/** The slope under the cliff: how high it is, `out` metres to the right of the cliff's edge. */
export function slopeAt(x: number, z: number) {
  const foot = lipAt(z) + FOOT.out;
  const shore = riverAt(z) - HALF;
  const t = Math.max(0, Math.min(1, (x - foot) / (shore - foot)));
  return FOOT.y + (RIVER - FOOT.y) * (t * 0.55 + 0.45 * (1 - (1 - t) ** 2));
}

/** The cliff beside the road, the forest under it, the river, and the other side of the valley. */
export function addGorge(area: Area, daylight: Daylight, grove: Grove, paints: Paints) {
  const add = (builder: Builder, material: Paints['rock'], order = 5) => {
    const mesh = new Mesh(builder.build(), material);
    mesh.renderOrder = order;
    area.scene.add(mesh);
  };
  /** Stores the haze in the corners made since `from`. */
  const haze = (builder: Builder, from = 0) => {
    for (let i = from; i < builder.corners; i++) builder.gloss[i] = veil(builder.positions[i * 3], builder.positions[i * 3 + 1], builder.positions[i * 3 + 2]);
  };

  // The cliff: layers of stone, some of which stick out, broken by upright cracks.
  const rock = new Builder();
  const [south, north] = [GORGE[0] + 34, GORGE[1] - 34];
  const ledge = (y: number, z: number) => {
    const layer = Math.floor((y + 0.9 * Math.sin(z * 0.11)) / 1.7);
    const block = Math.floor(z / 2.6 + layer * 0.37);
    return 0.42 * Math.sin(layer * 12.9 + 1) + 0.5 * Math.sin(block * 7.3 + layer * 2.1) * Math.min(1, -y / 3);
  };
  rock.surface(100, 13, (u, v) => {
    // From below to the top; seen from the valley, u goes from north to south... which is to the left.
    const z = north + (south - north) * (1 - u);
    const y = FOOT.y * (1 - v) - 0.02;
    const deep = -y / -FOOT.y;
    const x = lipAt(z) - 0.03 + Math.min(1, -y * 1.3) * (0.18 + ledge(y, z) * 0.8) + FOOT.out * deep ** 2;
    return [x, y, z];
  }, { uvAt: (u, v) => [((south - north) * (1 - u)) / 14, (v * FOOT.y) / 14], tintAt: (_, v) => 0.62 + 0.5 * v });
  // Boulders along the edge, half in the ground.
  const stones = new Builder();
  const roll = dice(5);
  for (let z = 22; z > -72; z -= 0.8 + roll() * 1.5) {
    const size = 0.22 + roll() * 0.5;
    if (Math.abs(z - TREE) < 2.2 && size > 0.3) continue; // the log has to get past
    const at: V3 = [lipAt(z) - 0.12 + roll() * 0.3, -size * 0.35, z];
    const stone = drawBoulder(4);
    const [wide, high, deep] = [size * (5.5 + roll() * 2), size * (3.6 + roll() * 1.6), size * (8 + roll() * 5)];
    for (let i = 0; i < stone.corners; i++) {
      const p = stone.positions;
      // No two of them alike: pushed over a little, and narrower at one end.
      const slant = 1 + p[i * 3 + 2] * 1.6;
      p[i * 3] = p[i * 3] * wide * slant + p[i * 3 + 1] * size;
      p[i * 3 + 1] *= high * slant;
      p[i * 3 + 2] *= deep;
    }
    stones.join(stone, at, [(roll() - 0.5) * 24, roll() * 50 - 25 + (roll() < 0.5 ? 180 : 0), (roll() - 0.5) * 24]);
  }
  stones.shade((_, n) => 0.7 + 0.45 * Math.max(0, n.y));
  const boulders = new Mesh(stones.build(), daylight.paint({ map: ROADBLOCK }));
  boulders.renderOrder = 3;
  area.scene.add(boulders);
  haze(rock);
  add(rock, paints.rock);

  // Forest from the foot of the cliff to the river.
  const near = new Builder();
  near.surface(46, 9, (u, v) => {
    const z = TO + (FROM - TO) * (1 - u);
    const foot = lipAt(z) + FOOT.out - 1.2;
    const x = foot + (riverAt(z) - HALF - 0.5 - foot) * (1 - v);
    return [x, slopeAt(x, z) + 1.4 * wave(x * 0.4, z * 0.33) * Math.min(1, (1 - v) * 3) * Math.min(1, v * 4) - (v > 0.99 ? 2 : 0), z];
  }, {
    uvAt: (u, v) => {
      const z = TO + (FROM - TO) * (1 - u);
      const foot = lipAt(z) + FOOT.out - 1.2;
      return [((FROM - TO) * u) / 34, ((riverAt(z) - HALF - foot) * (1 - v)) / 24];
    }, tintAt: (_, v) => 0.8 + 0.12 * v,
  });
  // The other side: up from the stony shore to a band of bare rock, and forest above it.
  const wall = (z: number, t: number): [number, number] => {
    const from = riverAt(z) + HALF + 0.5;
    const rough = 2 * wave(z * 0.12, t * 5) + 1.4 * wave(z * 0.35, t * 11);
    return [from + 40 * t + rough * Math.min(1, t * 4), RIVER + 0.3 + (38 + 3 * Math.sin(z * 0.05)) * t ** 0.85];
  };
  near.surface(58, 9, (u, v) => {
    const z = TO - 45 + (FROM - TO + 90) * u;
    const [x, y] = wall(z, v);
    return [x, y, z];
  }, { uvAt: (u, v) => [((FROM - TO + 90) * u) / 40, -v * 1.35] });
  const band = new Builder();
  band.surface(58, 4, (u, v) => {
    const z = TO - 45 + (FROM - TO + 90) * u;
    const [x, y] = wall(z, 1);
    const top = 8 + 2.5 * Math.sin(z * 0.043 + 1) + 1.2 * Math.sin(z * 0.17);
    return [x + 1.6 * v + 1.3 * Math.sin(Math.floor(z / 7) * 5) * (v > 0 && v < 1 ? 1 : 0.4), y - 1 + (top + 1) * v, z];
  }, { uvAt: (u, v) => [((FROM - TO + 90) * u) / 22, -v * 0.62], tintAt: (_, v) => 1.02 + 0.1 * v });
  near.surface(58, 5, (u, v) => {
    const z = TO - 45 + (FROM - TO + 90) * u;
    const [x, y] = wall(z, 1);
    const top = 8 + 2.5 * Math.sin(z * 0.043 + 1) + 1.2 * Math.sin(z * 0.17);
    return [x + 1.6 + 46 * v, y + top + (13 + 4 * Math.sin(z * 0.03 + 2)) * v ** 0.8 + (v < 1 ? 1.3 * wave(z * 0.3, v * 9) : 0), z];
  }, { uvAt: (u, v) => [((FROM - TO + 90) * u) / 40, -v * 1.2] });
  // Hills in the haze where the valley bends out of sight.
  near.surface(40, 4, (u, v) => {
    const a = -0.93 + u * 2.35;
    const far = 212 - 14 * (1 - v);
    return [Math.cos(a) * far, -44 + (38 + (34 + 9 * Math.sin(a * 5) + 4 * Math.sin(a * 17)) * Math.min(1, u * 5) ** 0.7) * v, TREE + Math.sin(a) * far];
  }, { uvAt: (u, v) => [u * 11, -v * 1.6] });
  // The end of the valley on this side, with the forest by the lake on top of it. The river goes round it.
  near.surface(16, 6, (u, v) => {
    const [x, z] = u < 0.75 ? [17 + 88 * u, -119 - 6 * u] : [83, -123.5 - 160 * (u - 0.75)];
    return [x + (1 - v) * 3 + 2 * wave(u * 12, v * 4), RIVER - 4 + (4 - RIVER) * v * (1 - 1.5 * Math.max(0, u - 0.55) ** 1.4), z + (1 - v) * 14 + 2 * wave(u * 9, v * 6)];
  }, { uvAt: (u, v) => [u * 3.4, -v * 1.3] });
  haze(near);
  haze(band);
  add(near, paints.canopy);
  add(band, paints.rock);

  // Rows of tree tops against the sky, over the rock, and along both shores.
  const rows = new Builder();
  const row = (tall: number, tint: number, place: (z: number) => [number, number]) => rows.surface(50, 1, (u, v) => {
    const z = TO - 45 + (FROM - TO + 90) * u;
    const [x, y] = place(z);
    return [x, y + v * tall - 0.6, z];
  }, { uvAt: (u, v) => [((FROM - TO + 90) * u) / (tall * 2.4), 0.99 - v * 0.98], tintAt: (_, v) => tint * (0.8 + 0.2 * v) });
  row(10, 1.1, (z) => { const [x, y] = wall(z, 1); return [x + 46, y + 19.5 + 2.5 * Math.sin(z * 0.043 + 1) + 1.2 * Math.sin(z * 0.17) + 4 * Math.sin(z * 0.03 + 2)]; });
  row(7, 1.1, (z) => { const [x, y] = wall(z, 1); return [x + 3, y + 7.5 + 2.5 * Math.sin(z * 0.043 + 1)]; });
  row(5, 1.1, (z) => { const [x, y] = wall(z, 0.05); return [x, y]; });
  haze(rows);
  add(rows, paints.farForest, 6);

  addRiver(area, paints, add, haze);
  // Trees below the road, whose tops come up to the edge.
  for (let z = 20; z > -74; z -= 3.4 + grove.roll() * 2.6) {
    const x = lipAt(z) + 5 + grove.roll() * 9;
    if (Math.abs(z - TREE - 1) < 6 && x < 17) continue; // where the log comes down
    const tall = 9 + grove.roll() * 6;
    grove.tree((['spruce', 'pine', 'maple', 'oak'] as const)[Math.floor(grove.roll() * 4)], x, slopeAt(x, z) - 0.5, z, tall, 0.65, 0.92);
  }
  // What falls over the edge bounces down the slope.
  for (const z of [-6, -34]) {
    const [x0, x1] = [lipAt(z) + FOOT.out, riverAt(z) - HALF];
    const [y0, y1] = [FOOT.y, RIVER];
    area.block({ box: [Math.hypot(x1 - x0, y1 - y0) + 1, 1, 34], at: [(x0 + x1) / 2 - 0.4, (y0 + y1) / 2 - 1, z], turn: [0, 0, (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI] });
  }
}

function addRiver(area: Area, paints: Paints, add: (b: Builder, m: Paints['rock'], order?: number) => void, haze: (b: Builder, from?: number) => void) {
  const water = new Builder();
  const at = (u: number, v: number): V3 => { const z = TO - 25 + (FROM - TO + 50) * v; return [riverAt(z) + (1 - 2 * u) * (HALF + 1.5), RIVER, z]; };
  water.surface(8, 70, at, { uvAt: (u, v) => [u * 0.9, v * 12] });
  // Rapids in three places, and white water along the stones.
  for (let i = 0; i < water.corners; i++) {
    const z = water.positions[i * 3 + 2];
    const side = Math.abs(water.positions[i * 3] - riverAt(z)) / HALF;
    const rapid = Math.max(...[-2, -38, -82, 34].map((r) => Math.exp(-(((z - r) / 5.5) ** 2))));
    water.gloss[i] = 0.12 + 0.75 * rapid + 0.25 * Math.max(0, side - 0.7);
  }
  const mesh = new Mesh(water.build(), paints.river);
  mesh.renderOrder = 5;
  area.scene.add(mesh);

  const stones = new Builder();
  const roll = dice(23);
  for (let i = 0; i < 230; i++) {
    const z = TO + roll() * (FROM - TO);
    const rapid = roll() < 0.22;
    const zz = rapid ? [-2, -38, -82, 34][Math.floor(roll() * 4)] + (roll() - 0.5) * 9 : z;
    const side = roll() < 0.5 ? -1 : 1;
    const size = 0.5 + roll() ** 2 * 1.5;
    stones.ball(1, [riverAt(zz) + (rapid ? (roll() - 0.5) * 13 : side * (HALF - 0.4 + roll() * 2)), RIVER + 0.1, zz], {
      sides: 5, scale: [size, size * 0.55, size * (0.8 + roll() * 0.6)], turn: [roll() * 20, roll() * 360, roll() * 20], color: roll() < 0.3 ? 0xf0dcc0 : 0xe6e6e2, uv: (p) => [p.x * 0.06 + i * 0.13, p.y * 0.06 + p.z * 0.03],
    });
  }
  // A shore of pebbles on both sides.
  for (const side of [-1, 1]) {
    stones.surface(2, 60, (u, v) => {
      const z = TO + (FROM - TO) * (side > 0 ? 1 - v : v);
      const wide = 2.2 + 1.3 * Math.sin(z * 0.21) + 0.8 * Math.sin(z * 0.53);
      return [riverAt(z) + side * (HALF - 0.8 + u * (wide + 1.6)), RIVER - 0.12 + u * 0.75, z];
    }, { uvAt: (u, v) => [u * 0.25, v * 10], color: 0xd9c9ae });
  }
  stones.shade((_, n) => 0.62 + 0.42 * Math.max(0, n.y));
  haze(stones);
  add(stones, paints.rock);
}
