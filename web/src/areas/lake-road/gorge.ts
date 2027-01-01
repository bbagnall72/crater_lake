import { Mesh } from 'three';
import type { Area } from '../../engine/area';
import { loadPictures } from '../../engine/art';
import gravelUrl from './art/gravel.webp?url';
import bluffUrl from './art/bluff.webp?url';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { drawBoulder, ROADBLOCK } from '../../objects/roadblock';
import { GORGE, lipAt, RIVER, riverAt, TREE, dice } from './layout';
import type { Grove } from './forest';
import type { Paints } from './paints';
import type { RoadObstacle } from './vehicleRoad';

const pictures = await loadPictures({ bluff: bluffUrl, gravel: gravelUrl });
const [FROM, TO] = [GORGE[0] + 92, GORGE[1] - 104];
/** Half the width of the river. */
const HALF = 8;
export { HALF as RIVER_HALF };
/** The foot of the cliff, as metres out from its edge, and how high that is. */
export const FOOT = { out: 2.4, y: -13 };

const wave = (a: number, b: number) => Math.sin(a * 0.9 + Math.sin(b * 0.7) * 1.3) * Math.sin(b * 0.8 + a * 0.23);
/** The haze between the truck and there. */
const veil = (x: number, y: number, z: number) => 0.64 * Math.min(1, Math.max(0, (Math.hypot(x, y, z - TREE) - 67) / 158)) ** 1.7;

/** The slope under the cliff: how high it is, `out` metres to the right of the cliff's edge. */
export function slopeAt(x: number, z: number) {
  const foot = lipAt(z) + FOOT.out;
  const shore = riverAt(z) - HALF;
  const t = Math.max(0, Math.min(1, (x - foot) / (shore - foot)));
  return FOOT.y + (RIVER - FOOT.y) * (t * 0.55 + 0.45 * (1 - (1 - t) ** 2));
}

/** The cliff beside the road, the forest under it, the river, and the other side of the valley. */
export function addGorge(area: Area, daylight: Daylight, grove: Grove, paints: Paints, obstacles: RoadObstacle[]) {
  const mapped = (paint: Paints['rock'], map: typeof pictures.bluff) => {
    const copy = daylight.follow(paint.clone());
    copy.map = map;
    copy.onBeforeCompile = paint.onBeforeCompile;
    copy.customProgramCacheKey = paint.customProgramCacheKey;
    return copy;
  };
  const faces = mapped(paints.farForest, pictures.bluff);
  const gravel = mapped(paints.rock, pictures.gravel);
  const add = (builder: Builder, material: Paints['rock'], order = 5) => {
    const mesh = new Mesh(builder.build(), material);
    mesh.renderOrder = order;
    area.scene.add(mesh);
    if (material === paints.rock || material === paints.farForest) area.rooms.occludable(mesh);
    return mesh;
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
  const cliffZ = (u: number) => {
    // More samples around the broken shoulder, shared with the road.
    const i = u * 120;
    return i < 48 ? south - (south + 16) * i / 48 : i < 72 ? -16 - (i - 48) / 3 : -24 + (north + 24) * (i - 72) / 48;
  };
  rock.surface(120, 5, (u, v) => {
    const z = cliffZ(u);
    const y = FOOT.y * (1 - v) - 0.02;
    const deep = -y / -FOOT.y;
    const x = lipAt(z) - 0.04 + Math.min(1, -y * 1.3) * (0.18 + ledge(y, z) * 0.8) + FOOT.out * deep ** 2;
    return [x, y, z];
  }, { uvAt: (u, v) => [cliffZ(u) / 10, 1 - v], tintAt: (_, v) => 0.62 + 0.5 * v });
  // A broken soil cap closes the seam between the road and the sandstone.
  rock.surface(120, 2, (u, v) => {
    const z = cliffZ(u);
    return [lipAt(z) - 0.055 + 0.1 * Math.sin(v * Math.PI) + 0.07 * wave(z * 5, v), -(0.3 + 0.16 * wave(z * 3, 1)) * (1 - v) - 0.012, z];
  }, { uvAt: (u, v) => [cliffZ(u) / 3, v * 0.24], color: 0x8f7a68, tintAt: (u, v) => 0.6 + 0.3 * v + 0.2 * wave(cliffZ(u) * 6, v * 3) });
  // Boulders along the edge, half in the ground.
  const stones = new Builder();
  const roll = dice(5);
  const placeStone = (stone: Builder, at: V3, turn: V3) => {
    const first = stones.positions.length;
    stones.join(stone, at, turn);
    let radius = 0;
    for (let i = first; i < stones.positions.length; i += 3) {
      const x = stones.positions[i], y = stones.positions[i + 1], z = stones.positions[i + 2];
      if (y > 0.11) radius = Math.max(radius, Math.hypot(x - at[0], z - at[2]));
    }
    if (radius > 0.09) obstacles.push({ x: at[0], z: at[2], radius });
  };
  for (let z = 22; z > -72; z -= 0.8 + roll() * 1.5) {
    const size = 0.22 + roll() * 0.5;
    if (Math.abs(z - TREE) < 2.2 && size > 0.3) continue; // the log has to get past
    const at: V3 = [lipAt(z) - 0.12 + roll() * 0.3, -size * 0.35, z];
    const stone = drawBoulder(Math.abs(z - TREE) < 10 ? 2 : 1);
    const [wide, high, deep] = [size * (5.5 + roll() * 2), size * (2.3 + roll() * 1.2), size * (8 + roll() * 5)];
    for (let i = 0; i < stone.corners; i++) {
      const p = stone.positions;
      // No two of them alike: pushed over a little, and narrower at one end.
      const slant = 1 + p[i * 3 + 2] * 1.6;
      p[i * 3] = p[i * 3] * wide * slant + p[i * 3 + 1] * size;
      p[i * 3 + 1] *= high * slant;
      p[i * 3 + 2] *= deep;
    }
    placeStone(stone, at, [(roll() - 0.5) * 24, roll() * 50 - 25 + (roll() < 0.5 ? 180 : 0), (roll() - 0.5) * 24]);
  }
  // Fractured blocks and gravel on the torn shoulder.
  for (let i = 0; i < 95; i++) {
    const z = TREE + (roll() - 0.5) * 9;
    const size = 0.09 + roll() ** 3 * 0.75;
    const out = lipAt(z) - roll() ** 2 * 0.85;
    if (out < 1.05) continue;
    const stone = drawBoulder(1);
    for (let j = 0; j < stone.positions.length; j++) stone.positions[j] *= j % 3 === 1 ? size * 0.72 : size * 1.4;
    placeStone(stone, [out, -0.008, z], [roll() * 25, roll() * 180, roll() * 15]);
  }
  stones.shade((_, n) => 0.7 + 0.45 * Math.max(0, n.y));
  const boulders = new Mesh(stones.build(), daylight.paint({ map: ROADBLOCK }));
  boulders.renderOrder = 3;
  area.scene.add(boulders);
  area.rooms.occludable(boulders);
  haze(rock);
  const cliff = add(rock, paints.rock);
  // These boxes sit well inside the sandstone, behind the most recessed parts of the face.
  for (let z = -70; z < 26; z += 20) {
    let edge = Infinity;
    for (let at = z; at <= z + 20; at++) edge = Math.min(edge, lipAt(at));
    area.rooms.occluder([1.3, -12.5, z], [edge - 1.3, -1.1, z + 20], null, () => cliff.visible);
  }

  // A spur of the west bank rises in front of the last bend.
  const spur = (z: number) => Math.exp(-(((z + 128) / 19) ** 2));
  // Forest from the foot of the cliff to the river.
  const near = new Builder();
  near.surface(72, 4, (u, v) => {
    const z = TO + (FROM - TO) * (1 - u);
    const foot = lipAt(z) - 2;
    const x = foot + (riverAt(z) - HALF - 1.7 - foot) * (1 - v);
    return [x, slopeAt(x, z) + 18 * spur(z) * Math.sin(Math.PI * v) + 0.8 * wave(x * 0.4, z * 0.33) * Math.min(1, (1 - v) * 3) * Math.min(1, v * 4) + (v > 0.99 ? 2 : 0), z];
  }, {
    uvAt: (u, v) => {
      const z = TO + (FROM - TO) * (1 - u);
      const foot = lipAt(z) - 2;
      return [((FROM - TO) * u) / 34, ((riverAt(z) - HALF - foot) * (1 - v)) / 24 + 0.45 * spur(z) * (1 - v)];
    }, tintAt: (_, v) => 0.8 + 0.12 * v,
  });
  // The other side: up from the stony shore to a band of bare rock, and forest above it.
  const span = FROM - TO;
  const along = (u: number) => TO + span * u;
  const bluff = (z: number) => 71 + 5 * Math.sin(z * 0.063) + 0.002 * z * z + 9 * Math.max(0, Math.sin(z * 0.23 + 1)) ** 5;
  const rim = (z: number) => 1 + 1.5 * Math.sin(z * 0.07) + 0.38 * Math.sin(z * 0.26);
  const base = (z: number) => rim(z) - 15 + 0.75 * Math.sin(z * 0.19);
  const wall = (z: number, v: number): V3 => {
    const shore = riverAt(z) + HALF + 1.5;
    return [shore + (bluff(z) + 3 - shore) * v, RIVER - 0.35 + (base(z) - RIVER) * v ** 1.12 + 1.6 * wave(z * 0.24, v * 7) * Math.sin(v * Math.PI), z];
  };
  near.surface(100, 5, (u, v) => wall(along(u), v), { uvAt: (u, v) => [u * 9, 1 - v] });
  const band = new Builder();
  band.surface(100, 4, (u, v) => {
    const z = along(u);
    return [bluff(z) + 1.5 * v + wave(z, v * 7) * 0.38, base(z) - 2 + (rim(z) - base(z) + 2) * v, z];
  }, { uvAt: (u, v) => [u * 4.2, 0.49 - v * 0.48], tintAt: (_, v) => 0.68 + 0.49 * v });
  near.surface(100, 3, (u, v) => {
    const z = along(u);
    return [bluff(z) + 46 * v, rim(z) - 0.4 + (9 + 3 * Math.sin(z * 0.04)) * v, z];
  }, { uvAt: (u, v) => [u * 9, 1 - v] });
  // Successive wooded skylines across the bends, terminating both ends of the valley.
  // They end well to the right of the road, or they would stand across it.
  for (const far of [166, 218]) {
    const reach = Math.acos(34 / (far - 10));
    near.surface(84, 2, (u, v) => {
      const a = (u - 0.5) * 2 * reach;
      const d = far - 10 * (1 - v);
      return [Math.cos(a) * d, -46 + (far * 0.11 + 44 + 6 * Math.sin(a * 7 + far) + 2 * Math.sin(a * 26)) * v, TREE + Math.sin(a) * d];
    }, { uvAt: (u, v) => [u * 12, -v * 1.5] });
  }
  // The canopy continues behind the roadside trees.
  near.surface(36, 3, (u, v) => {
    const z = 80 - u * 204;
    return [-11 - 65 * v, 5 + v * 9 + 1.6 * wave(z, v * 12), z];
  }, { uvAt: (u, v) => [u * 7, v * 2] });
  haze(near);
  haze(band);
  add(near, paints.canopy);
  add(band, faces);
  const rows = new Builder();
  for (const out of [2, 15, 30, 44]) {
    rows.surface(100, 1, (u, v) => {
      const z = along(u);
      return [bluff(z) + out, rim(z) - 2 + out * 0.19 + v * (10 + 2 * Math.sin(z * 0.29 + out)), z];
    }, { uvAt: (u, v) => [u * 13 + out, 0.99 - v * 0.98] });
  }
  haze(rows);
  add(rows, paints.farForest, 6);
  const crowns = new Builder();
  // Crowns on overlapping planes. Lean the cards uphill so they also read from above.
  for (let i = 0; i < 920; i++) {
    const z = -137 + roll() * 214;
    const t = 0.04 + roll() * 0.96;
    const west = i % 3 === 0;
    const [x, y] = wall(z, t);
    const cx = west ? lipAt(z) + 3 + t * (riverAt(z) - HALF - lipAt(z) - 4) : x;
    if (west && Math.abs(z - TREE - 2) < 5) continue;
    const cy = west ? slopeAt(cx, z) + 18 * spur(z) * Math.sin(Math.PI * t) : y;
    const height = (5 + roll() * 6) * (west ? 0.74 : 1);
    const width = height * (0.95 + roll() * 0.46);
    const angle = Math.atan2(cx, TREE - z) + (roll() - 0.5) * 0.85;
    const offset = Math.floor(roll() * 4) / 4;
    crowns.surface(1, 1, (u, v) => [
      cx + (u - 0.5) * width * Math.cos(angle) + (v - 0.5) * 2,
      cy - 1.8 + height * v, z + (u - 0.5) * width * Math.sin(angle),
    ], { uvAt: (u, v) => [offset + 0.002 + u * 0.246, 0.996 - v * 0.49], tintAt: (_, v) => 0.45 + v * 0.95 });
  }
  // Crowns follow the steep north face around the bend.
  for (let i = 0; i < 160; i++) {
    const z = -145 + roll() * 47;
    const t = 0.5 + roll() * 0.48;
    const x = lipAt(z) - 2 + t * (riverAt(z) - HALF - lipAt(z) + 0.3);
    const y = slopeAt(x, z) + 18 * spur(z) * Math.sin(t * Math.PI);
    const start = (i % 4) / 4;
    crowns.surface(1, 1, (u, v) => [x + (u - 0.5) * 9, y - 2 + v * 9, z + 2 * u],
      { uvAt: (u, v) => [start + 0.002 + u * 0.246, 0.996 - v * 0.49], tintAt: (_, v) => 0.5 + 0.64 * v });
  }
  // Young trees in the fissures break up the horizontal line at the cap.
  for (let i = 0; i < 100; i++) {
    const z = -125 + roll() * 188;
    const h = 2.3 + roll() * 4.7;
    const x = bluff(z) - 0.6;
    const start = Math.floor(roll() * 4) / 4;
    crowns.surface(1, 1, (u, v) => [x + u * 2, rim(z) + h * (v - 0.3), z + (u - 0.5) * h],
      { uvAt: (u, v) => [start + 0.002 + u * 0.246, 0.996 - v * 0.49] });
  }
  haze(crowns);
  add(crowns, faces, 6);

  addRiver(area, paints, gravel, add, haze);
  for (const z of [-30, -34, -41, -49, -53, -65, -68, -72, -4, 6]) {
    const x = lipAt(z) - 1;
    grove.tree('pine', x, 0, z, 10 + roll() * 6, 0.85);
    obstacles.push({ x, z, radius: 0.36 });
  }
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

/** Pushes the corners made since `from` about, so that a ball looks like a stone. Corners in one place move together. */
function dent(stones: Builder, from: number, deep: number, seed: number) {
  const p = stones.positions;
  for (let i = from * 3; i < p.length; i += 3) {
    const [x, y, z] = [p[i], p[i + 1], p[i + 2]];
    p[i] += deep * Math.sin(y * 2.7 / (deep * 6) + seed) * Math.sin(z * 1.9 / (deep * 6) + seed * 2);
    p[i + 1] += deep * Math.sin(x * 2.2 / (deep * 6) + seed * 3) * Math.sin(z * 2.4 / (deep * 6) + 1);
    p[i + 2] += deep * Math.sin(x * 2.9 / (deep * 6) + seed) * Math.sin(y * 2.1 / (deep * 6) + 2);
  }
}

function addRiver(area: Area, paints: Paints, gravel: Paints['rock'], add: (b: Builder, m: Paints['rock'], order?: number) => void, haze: (b: Builder, from?: number) => void) {
  const water = new Builder();
  const at = (u: number, v: number): V3 => { const z = TO - 25 + (FROM - TO + 50) * v; return [riverAt(z) + (1 - 2 * u) * (HALF + 1.5), RIVER, z]; };
  water.surface(10, 130, at, { uvAt: (u, v) => [u * 0.9, v * 12] });
  // Rapids in four places, and white water along the stones.
  const shoals = [-2, -38, -82, 34];
  for (let i = 0; i < water.corners; i++) {
    const z = water.positions[i * 3 + 2];
    const side = Math.abs(water.positions[i * 3] - riverAt(z)) / HALF;
    const x = water.positions[i * 3];
    // Each shoal runs slantwise across the river, wider here and narrower there, so that no straight band shows.
    const rapid = Math.max(...shoals.map((r, k) => {
      const across = x - riverAt(z);
      const middle = r + across * (k % 2 ? 0.55 : -0.5) + 2.2 * Math.sin(across * 0.8 + k * 2);
      return Math.exp(-(((z - middle) / (4.2 + 2 * Math.sin(across * 0.55 + k))) ** 2)) * (0.75 + 0.25 * Math.sin(x * 1.7 + z * 1.1));
    }));
    const shade = Math.min(1, 0.47 + rapid + 0.004 * Math.abs(z - TREE) + 0.28 * (1 - side));
    water.colors[3 * i] = shade * 0.85;
    water.colors[3 * i + 1] = shade;
    water.colors[3 * i + 2] = shade;
    water.gloss[i] = 0.01 + 0.78 * rapid + 0.25 * Math.max(0, side - 0.7);
  }
  const mesh = new Mesh(water.build(), paints.river);
  mesh.renderOrder = 5;
  area.scene.add(mesh);

  const stones = new Builder();
  const roll = dice(23);
  for (let i = 0; i < 210; i++) {
    const z = -111 + roll() * 162;
    const rapid = roll() < 0.1;
    const zz = rapid ? shoals[Math.floor(roll() * shoals.length)] + (roll() - 0.5) * 9 : z;
    const side = roll() < 0.5 ? -1 : 1;
    const size = 0.48 + roll() ** 2 * 1.04;
    const from = stones.corners;
    stones.ball(1, [riverAt(zz) + (rapid ? (roll() - 0.5) * 13 : side * (HALF - 1.15 + roll() * 1.65)), RIVER + 0.24, zz], {
      sides: 6, scale: [size, size * 0.66, size * (0.8 + roll() * 0.6)], turn: [roll() * 20, roll() * 360, roll() * 20], color: roll() < 0.3 ? 0xd8d2cc : 0xb4c4dc, uv: (p) => [p.x * 0.06 + i * 0.13, p.y * 0.06 + p.z * 0.03],
    });
    dent(stones, from, size * 0.16, i);
  }
  // A shore of pebbles on both sides.
  for (const side of [-1, 1]) {
    stones.surface(1, 100, (u, v) => {
      const z = TO + (FROM - TO) * (side > 0 ? 1 - v : v);
      const wide = 2.5 + 1.2 * Math.sin(z * 0.21) + 0.8 * Math.sin(z * 0.53);
      const edge = HALF - 0.7 + 0.85 * wave(z, side);
      return [riverAt(z) + side * (edge + u * (wide + 1.6)), RIVER + 0.04 + u * 0.95, z];
    }, { uvAt: (u, v) => [u * 0.7, v * 42], color: 0xc6cedb });
  }
  stones.shade((_, n) => 0.62 + 0.42 * Math.max(0, n.y));
  haze(stones);
  add(stones, gravel);
}
