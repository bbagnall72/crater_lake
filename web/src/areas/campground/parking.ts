import { DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, type MeshBasicMaterialParameters } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { dice } from './layout';

type Paint = (options: MeshBasicMaterialParameters) => MeshBasicMaterial;

/** Fir silhouettes with the trunks and three uneven tiers packed into one instanced mesh. */
export function firs(points: readonly V3[]) {
  const tree = new Builder();
  tree.box([0.22, 4.75, 0.24], [0, 2.38, 0], { color: 0x322a26 });
  for (const angle of [0, Math.PI / 2, Math.PI / 4]) {
    for (const [height, width, tone] of [[1.75, 1.55, 0x192920], [2.82, 1.38, 0x233329], [3.7, 0.99, 0x2b3933], [4.51, 0.56, 0x334038]]) {
      tree.surface(1, 2, (u, v) => {
        const across = (u - 0.5) * width * 2 * (v === 0 ? 0.29 : v === 0.5 ? 1 : 0.035);
        return [Math.cos(angle) * across, height + 1.38 * v, Math.sin(angle) * across];
      }, { color: tone, tintAt: (u, v) => 0.72 + 0.2 * v + 0.15 * u });
    }
  }
  const mesh = new InstancedMesh(tree.build(), new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }), points.length);
  const roll = dice(541);
  const pose = new Object3D();
  points.forEach(([x, y, z], i) => {
    const scale = 0.88 + roll() * 0.65;
    pose.position.set(x, y, z);
    pose.rotation.y = roll() * Math.PI * 2;
    pose.scale.set(0.85 + 0.35 * roll(), scale, 1);
    pose.updateMatrix();
    mesh.setMatrixAt(i, pose.matrix);
  });
  mesh.computeBoundingSphere();
  return mesh;
}

export const LOT_EXIT: [number, number][] = [[35.9, -12.2], [35.9, -7.2], [32.8, -5.3]];
export const CAMP_REVEAL: [number, number] = [32.8, -5.3];

export function atCampReveal({ x, z }: { x: number; z: number }) {
  return x > 27.5 && x < 36.5 && z > -8.6 && z < -4;
}

/** The same timber screen and walking route in both worlds, so the handoff takes place behind it. */
export function addParking(area: Area, parent: Group, paint: Paint, driving = false) {
  const timber = new Builder();
  const glow = new Builder();
  const paths = new Builder();
  const spruce: V3[] = [];
  const roll = dice(203);
  const walls = [[27.4, -15.05, 0.38, 12.1], [30.95, -9.08, 7.5, 0.42], [30.65, -21, 6.15, 0.4]];
  for (const [x, z, wide, deep] of walls) {
    const long = Math.max(wide, deep);
    // The wood pile has staggered courses and flat ends facing the gate.
    const acrossX = wide > deep;
    timber.box([acrossX ? wide : 0.25, 2.4, acrossX ? 0.25 : deep], [x, 1.2, z], { color: 0x23231e });
    for (let row = 0; row < 10; row++) {
      const y = 0.13 + row * 0.24;
      const ends = [-long / 2, (roll() - 0.5) * long * 0.48, long / 2];
      for (let part = 0; part < 2; part++) {
        const color = [0x302a23, 0x2a261f, 0x2d2821, 0x322c24][Math.floor(roll() * 4)];
        const start = ends[part];
        const end = ends[part + 1] - 0.035 - roll() * 0.1;
        timber.surface(1, 8, (u, v) => {
          const length = start + (end - start) * u;
          const angle = v * Math.PI * 2;
          const reach = 0.16 * Math.cos(angle);
          const height = y - 0.16 * Math.sin(angle);
          return acrossX ? [x + length, height, z - reach] : [x + reach, height, z + length];
        }, { color, tintAt: (_, v) => 0.83 - 0.09 * Math.sin(v * Math.PI * 2) });
      }
    }
    // Only the joints on the side facing the parked truck catch the lantern.
    for (let row = 1; row < 10; row++) {
      const y = row * 0.24 + 0.01;
      const at: V3 = acrossX ? [x, y, z - Math.sign(z + 15) * 0.129] : [x + 0.129, y, z];
      glow.box(acrossX ? [long - 0.18, 0.006, 0.002] : [0.002, 0.006, long - 0.18], at, { color: 0x282119 });
    }
    const solid = area.group([x, 1.32, z], 0, parent);
    area.makeSolid(solid, { box: [wide, 2.64, deep] });
    if (!driving) area.rooms.occluder([x - wide / 2, 0, z - deep / 2], [x + wide / 2, 2.4, z + deep / 2]);
    for (let d = -long / 2 + 0.65; d < long / 2; d += 1.5) {
      spruce.push(wide > deep ? [x + d, 0, z + 0.69] : [x - 0.85, 0, z + d]);
    }
  }
  for (let z = -27; z < -5; z += 2.2) {
    timber.box([0.16, 1.17, 0.17], [40, 0.58, z], { color: 0x75614c });
    if (z < -7) for (const y of [0.43, 0.88]) timber.pipe([[40, y, z], [40, y, z + 2.2]], 0.084, { sides: 5, color: 0x695643 });
    if (z % 2 < 1) spruce.push([41, 0, z]);
  }
  if (driving) area.makeSolid(area.group([40, 1, -16], 0, parent), { box: [0.25, 2, 24] });
  const [lx, lz] = [33.75, -10.25];
  timber.rod(0.097, 3.1, [lx, 1.55, lz], { sides: 7, color: 0x574d3d });
  timber.box([0.48, 0.075, 0.38], [lx, 3.14, lz], { color: 0x5a5342 });
  glow.box([0.31, 0.105, 0.29], [lx, 3.05, lz], { color: 0xffd79a });
  const gravel = driving ? [[26.8, 34.2, -20.6, -9.45], [34.2, 39.65, -62.2, -7], [34.8, 38, -7, -4.3], [30.7, 35.9, -7.9, -5.3]] : [[34.7, 37.1, -11.7, -5.2], [30.9, 36.2, -7.2, -5.2]];
  for (const [left, right, start, end] of gravel) {
    paths.surface(2, 4, (u, v) => [left + (right - left) * u, 0.019, start + (end - start) * v], {
      color: 0x857462, tintAt: (u, v) => 0.66 + 0.3 * Math.sin(u * Math.PI) * (0.5 + v * 0.5),
      uvAt: (u, v) => [0.28 + u * 0.47, 0.6 + v * 0.4],
    });
  }
  if (driving) {
    area.makeSolid(area.group([33.4, -0.5, -12.15], 0, parent), { box: [13.6, 1, 16.5] });
    area.makeSolid(area.group([36.7, -0.5, -41], 0, parent), { box: [6, 1, 42] });
    const windows = new Builder();
    for (const z of [-11.8, -16.2, -19]) windows.box([0.02, 0.34, 0.42], [24.5, 1.62, z], { color: 0xc89358 });
    parent.add(new Mesh(windows.build(), new MeshBasicMaterial({ vertexColors: true })));
  }
  const pool = new Builder();
  for (const [x, z] of [[lx, lz], [35.7, -6.3]]) {
    pool.surface(12, 2, (u, v) => [x + 3 * v * Math.cos(u * Math.PI * 2), 0.028, z + 3 * v * Math.sin(u * Math.PI * 2)], {
      color: 0xe5ad60, tintAt: (_, v) => 0.9 - 0.9 * v,
    });
  }
  parent.add(new Mesh(paths.build(), paint({ vertexColors: true, side: DoubleSide })), new Mesh(timber.build(), paint({ vertexColors: true })),
    new Mesh(glow.build(), new MeshBasicMaterial({ vertexColors: true })),
    new Mesh(pool.build(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.13, depthWrite: false, side: 2 })), firs(spruce));
}
