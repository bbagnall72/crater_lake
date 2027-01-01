import RAPIER from '@dimforge/rapier3d-compat';
import { MathUtils, Mesh, Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { drawBoulder, ROADBLOCK } from '../../objects/roadblock';
import { Grove } from './forest';
import { dice, groundAt, lipAt } from './layout';
import type { Paints } from './paints';
import { FORK_Z, LAKE_LEVEL } from './shoreRoute';

const SOUTH = FORK_Z + 86;
const NORTH = FORK_Z - 68;

/** Forest floor beside the road and the eroded end of the old track. */
export function addLookoutTerrain(area: Area, paints: Paints) {
  const { lerp, smoothstep } = MathUtils;
  const stands = [new Builder(), new Builder(), new Builder(), new Builder()];
  const near = new Grove(541, true);
  const ground = new Builder();
  const roll = dice(5311);
  const west = (x: number, z: number) => {
    const out = -x - 8;
    const edge = FORK_Z - 17 - smoothstep(out, 0, 74) * 13 + Math.sin(out * 0.12) * smoothstep(out, 0, 12) * 3;
    const base = lerp(groundAt(x, Math.max(z, FORK_Z)), groundAt(-7.95, FORK_Z - 16), smoothstep(FORK_Z - z, 0, 16));
    const ridge = smoothstep(out, 4, 54) * (6.5 + 2.3 * Math.sin(z * 0.075) + 2.4 * Math.sin(x * 0.095 + z * 0.041));
    const broken = smoothstep(out, 0, 13) * (0.85 * Math.sin(x * 0.58 + z * 0.22) + 0.55 * Math.sin(z * 0.79));
    const slope = smoothstep(edge - z, 0, 29);
    return lerp(base + ridge + broken - 0.22, LAKE_LEVEL - 4, slope);
  };
  const east = (x: number, z: number) => {
    const edge = lipAt(z);
    const s = smoothstep(x - edge, 0, 38);
    const shoulder = s * (8 + 3.4 * Math.sin(z * 0.063 + x * 0.079) + 1.7 * Math.sin(x * 0.18));
    const rising = smoothstep(x - edge, 8, 73) * (13 + 5.5 * Math.sin(z * 0.027 + x * 0.034));
    // Bury the join under the approach shoulder so the low rays between trunks meet earth.
    const buried = 1.5 * smoothstep(edge - x, 0, 5.4);
    return groundAt(edge, z) - 0.065 - buried + shoulder + rising;
  };
  const dirt = (point: (u: number, v: number) => V3, cols: number, rows: number) => {
    ground.surface(cols, rows, point, {
      uvAt: () => [0, 0],
      color: 0xe1d2bd,
      tintAt: (u, v) => {
        const [x, , z] = point(u, v);
        return 0.84 + 0.07 * Math.sin(x * 0.39 + z * 0.2) + 0.06 * Math.sin(z * 0.82 - x * 0.49);
      },
    });
  };
  dirt((u, v) => {
    const z = lerp(SOUTH, NORTH, v);
    const approach = -12.65;
    const spur = lerp(-7.35, 0, smoothstep(FORK_Z - z, 15, 21));
    const edge = lerp(approach, spur, smoothstep(FORK_Z - z, -0.6, 0.65));
    const x = lerp(-107, edge, u);
    const join = groundAt(x, z) - 0.055;
    const distance = edge - x;
    const nearRoad = 1 - smoothstep(FORK_Z - z, 14, 20);
    const y = lerp(west(x, z), join, nearRoad * (1 - smoothstep(distance, 0, 5)));
    return [x, y, z];
  }, 44, 70);
  dirt((u, v) => {
    const z = lerp(SOUTH, FORK_Z - 10 - 25 * u, v);
    const x = lerp(lipAt(z) - 5.4, 113, u);
    return [x, east(x, z), z];
  }, 29, 44);
  const geometry = ground.build();
  const terrain = new Mesh(geometry, paints.shoreGround);
  terrain.name = 'Lookout terrain';
  area.scene.add(terrain);
  const collider = area.physics.addFixed(new Object3D(), RAPIER.ColliderDesc.trimesh(
    geometry.attributes.position.array as Float32Array, Uint32Array.from(geometry.index!.array), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
  ));
  area.physics.setSurface(collider, 'earth');

  const green = [0x45523f, 0x475a4b, 0x505d47, 0x3d5146, 0x555843];
  const tree = (x: number, y: number, z: number, tall: number) => {
    const phase = roll() * Math.PI * 2;
    const lean = (roll() - 0.5) * tall * 0.16;
    const wide = tall * (0.13 + 0.07 * roll());
    const color = green[Math.floor(roll() * green.length)];
    const forest = stands[x > 0 ? 3 : z > FORK_Z + 12 ? 0 : x < -53 ? 1 : 2];
    forest.rod(tall * 0.016, tall * 0.73, [x, y + tall * 0.31, z], { sides: 4, top: tall * 0.008, color: 0x57493b });
    for (let i = 0; i < 3; i++) {
      const foot = 0.29 + i * 0.2;
      const tip = 0.7 + i * 0.15;
      forest.surface(7, 1, (u, v) => {
        const a = phase + i * 0.73 - u * Math.PI * 2;
        const r = wide * (1 - i * 0.22) * (1 - v) * (0.82 + 0.18 * Math.cos(a * 5 + phase));
        return [x + lean * lerp(foot, tip, v) + r * Math.cos(a), y + tall * (lerp(foot, tip, v) + (1 - v) * Math.sin(a * 3) * 0.043), z + r * Math.sin(a)];
      }, { color, tintAt: (u, v) => 0.61 + 0.35 * v + 0.16 * Math.sin(u * Math.PI * 2 + phase) });
    }
  };
  for (let z = FORK_Z + 66; z > FORK_Z - 43; z -= 4.7) {
    for (let x = -18; x > -104; x -= 4.9) {
      const px = x - roll() * 3.8, pz = z - roll() * 3.6;
      const y = west(px, pz);
      if (y <= LAKE_LEVEL + 2 || roll() < 0.18) continue;
      const tall = 5 + roll() * 9;
      if (px > -36 && pz > FORK_Z - 27) {
        near.tree(roll() < 0.72 ? 'spruce' : 'pine', px, y - 0.2, pz, tall, 0.54, 0.86);
        near.plant('fern', px + 0.7, y - 0.08, pz, 0.94, 0.66, 3, 0xaaa88a, 0.7);
      } else tree(px, y - 0.3, pz, tall);
    }
  }
  for (let z = FORK_Z + 64; z > FORK_Z - 13; z -= 4.8) {
    for (let x = 23; x < 106; x += 5.2) {
      if (z < FORK_Z && x < 69) continue;
      const px = x + roll() * 4, pz = z - roll() * 3.5;
      tree(px, east(px, pz) - 0.32, pz, 6 + roll() * 9);
    }
  }
  for (const mesh of near.meshes(paints)) area.scene.add(mesh);
  const evergreen = paints.road({ side: 2 });
  for (const stand of stands) {
    const trees = new Mesh(stand.build(), evergreen);
    trees.name = 'Lookout ridge conifers';
    area.scene.add(trees);
  }

  const rubble = new Builder();
  const stone = drawBoulder(1);
  for (let i = 0; i < 36; i++) {
    const x = -16 - roll() * 17, z = FORK_Z - 9 - roll() * 24;
    const y = west(x, z), size = 0.15 + roll() ** 3 * 0.56;
    rubble.join(stone, [x, y - 0.2, z], [0, roll() * 360, 0], false, [size * 3, size * 2.1, size * 2.6]);
  }
  area.scene.add(new Mesh(rubble.build(), paints.road({ map: ROADBLOCK, color: 0xbeb7ad })));
}
