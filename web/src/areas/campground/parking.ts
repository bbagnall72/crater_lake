import { DoubleSide, Group, InstancedMesh, Mesh, MeshBasicMaterial, Object3D, type MeshBasicMaterialParameters } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { PICTURES } from '../../nature/pictures';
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

/** Firs and split rails along the lot, with gravel leading past the office. */
export function addParking(area: Area, parent: Group, paint: Paint, driving = false) {
  const timber = new Builder();
  const glow = new Builder();
  const paths = new Builder();
  const leaves = new Builder();
  const spruce: V3[] = [[27.6, 0, -19.7], [26.9, 0, -16.8], [28.1, 0, -13.4],
    [29.1, 0, -8.9], [32.1, 0, -9.5], [29.4, 0, -21.3], [32.7, 0, -22.2]];
  const roll = dice(203);
  const foliage = (column: number, row: number, at: V3, out: V3, width: number, color: number) => {
    const angle = Math.atan2(out[0], out[2]);
    leaves.surface(1, 1, (u, v) => [
      at[0] + out[0] * v + width * (u - 0.5) * Math.cos(angle),
      at[1] + out[1] * v,
      at[2] + out[2] * v - width * (u - 0.5) * Math.sin(angle),
    ], { color, uvAt: (u, v) => [(column + 0.008 + u * 0.984) / 4, (row + 0.994 - v * 0.986) / 2] });
  };
  for (const [x, z] of [[28.4, -20.6], [27.5, -17.3], [28.4, -11.7], [29.3, -8.6], [32.2, -9.1], [33, -21.7]]) {
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI * 0.76;
      foliage(1, 1, [x + (roll() - 0.5) * 0.75, 0, z + (roll() - 0.5) * 0.48],
        [Math.sin(angle) * 0.44, 0.46 + roll() * 0.38, Math.cos(angle) * 0.44], 0.68, 0x829075);
    }
  }
  for (const [x, z, along, count] of [[28.1, -19, true, 3], [29.45, -9.15, false, 2], [28.8, -21.4, false, 2]] as const) {
    const at = (d: number, y: number): V3 => along ? [x, y, z + d] : [x + d, y, z];
    for (let i = 0; i <= count; i++) {
      const d = i * 2.05;
      timber.box([0.14, 0.94, 0.15], at(d, 0.44), { color: 0x79664e });
      if (i === count) break;
      for (const height of [0.31, 0.68]) {
        timber.pipe([at(d - 0.07, height), at(d + 2.12, height + (roll() - 0.5) * 0.12)], 0.065, { sides: 4, color: 0x6d5943 });
      }
    }
    area.makeSolid(area.group(at(count * 1.025, 0.42), 0, parent), { box: along ? [0.16, 0.84, count * 2.05] : [count * 2.05, 0.84, 0.16] });
  }
  for (let row = 0; row < 4; row++) for (let i = 0; i < 7 - row; i++) {
    const [x, y, z] = [28.5 + (roll() - 0.5) * 0.13, 0.115 + row * 0.175, -16 + (i + row * 0.5) * 0.2];
    const radius = 0.093 + roll() * 0.012;
    const end = x + 0.38 + roll() * 0.08;
    timber.pipe([[x - 0.36, y, z], [end, y, z]], radius, { sides: 7, color: roll() < 0.5 ? 0x493529 : 0x554031 });
    timber.pipe([[end - 0.015, y, z], [end + 0.004, y, z]], radius * 0.89, { sides: 7, color: 0xa4845e });
  }
  area.makeSolid(area.group([28.55, 0.33, -15.4], 0, parent), { box: [0.84, 0.66, 1.4] });
  for (let z = -27; z < -5; z += 2.2) {
    timber.box([0.16, 1.17, 0.17], [40, 0.58, z], { color: 0x75614c });
    if (z < -7) for (const y of [0.43, 0.88]) timber.pipe([[40, y, z], [40, y, z + 2.2]], 0.084, { sides: 5, color: 0x695643 });
    if (z % 2 < 1) spruce.push([41, 0, z]);
  }
  if (driving) area.makeSolid(area.group([40, 1, -16], 0, parent), { box: [0.25, 2, 24] });
  for (const [x, y, z] of spruce) {
    const height = 5.4 + roll() * 2.6;
    timber.rod(0.12, height, [x, y + height / 2, z], { sides: 5, color: 0x4e4234 });
    for (let i = 0; i < 30; i++) {
      const t = i / 30;
      const angle = i * 2.4 + x;
      const out = (1.55 - 1.4 * t) * (0.78 + roll() * 0.38);
      foliage(3, 0, [x, y + height * (0.28 + 0.68 * t), z],
        [Math.sin(angle) * out, -0.2 + 0.68 * t, Math.cos(angle) * out], out * 0.68 + 0.22,
        i % 3 ? 0x92a38e : 0xa4af9d);
    }
  }
  const [lx, lz] = [33.75, -10.25];
  timber.rod(0.097, 3.1, [lx, 1.55, lz], { sides: 7, color: 0x574d3d });
  timber.box([0.48, 0.075, 0.38], [lx, 3.14, lz], { color: 0x5a5342 });
  glow.box([0.31, 0.105, 0.29], [lx, 3.05, lz], { color: 0xffd79a });
  const gravel = driving ? [[26.8, 34.2, -20.6, -9.45], [34.2, 39.65, -62.2, -7]] : [];
  for (const [left, right, start, end] of gravel) {
    paths.surface(2, 4, (u, v) => [left + (right - left) * u, 0.019, start + (end - start) * v], {
      color: 0x857462, tintAt: (u) => 0.66 + 0.3 * Math.sin(u * Math.PI),
      uvAt: (u, v) => [0.28 + u * 0.47, 0.6 + v * 0.4],
    });
  }
  // The ground of the campground itself has this path in its picture.
  if (driving) paths.surface(6, 12, (u, v) => {
    const x = 35.95 - 3.06 * v ** 3 + (u - 0.5) * 3.8 + 0.08 * Math.sin(v * 31 + u * 17);
    return [x, 0.021, -12.2 + v * 7.2 + (u - 0.5) * 2.6 * v ** 3];
  }, { color: 0x94816b, tintAt: (u, v) => 0.79 + 0.14 * Math.sin(u * Math.PI) + 0.06 * Math.sin(u * 24 + v * 47) });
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
  if (driving) parent.add(new Mesh(paths.build(), paint({ vertexColors: true, side: DoubleSide })));
  parent.add(new Mesh(timber.build(), paint({ vertexColors: true })),
    new Mesh(leaves.build(), paint({ map: PICTURES.foliage, vertexColors: true, side: DoubleSide, alphaTest: 0.42 })), new Mesh(glow.build(), new MeshBasicMaterial({ vertexColors: true })),
    new Mesh(pool.build(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.13, forceSinglePass: true, depthWrite: false, side: DoubleSide })));
}
