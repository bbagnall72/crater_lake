import { DoubleSide, Group, Mesh, MeshBasicMaterial, type MeshBasicMaterialParameters } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { PICTURES } from '../../nature/pictures';
import { dice } from './layout';

type Paint = (options: MeshBasicMaterialParameters) => MeshBasicMaterial;

export const LOT_EXIT: [number, number][] = [[35.9, -12.2], [35.9, -7.2], [32.8, -5.3]];

/** Firs and split rails along the lot, with gravel leading past the office. */
export function addParking(area: Area, parent: Group, paint: Paint) {
  const timber = new Builder();
  const glow = new Builder();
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
  const pool = new Builder();
  for (const [x, z] of [[lx, lz], [35.7, -6.3]]) {
    pool.surface(12, 2, (u, v) => [x + 3 * v * Math.cos(u * Math.PI * 2), 0.028, z + 3 * v * Math.sin(u * Math.PI * 2)], {
      color: 0xe5ad60, tintAt: (_, v) => 0.9 - 0.9 * v,
    });
  }
  parent.add(new Mesh(timber.build(), paint({ vertexColors: true })),
    new Mesh(leaves.build(), paint({ map: PICTURES.foliage, vertexColors: true, side: DoubleSide, alphaTest: 0.42 })), new Mesh(glow.build(), new MeshBasicMaterial({ vertexColors: true })),
    new Mesh(pool.build(), new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.13, forceSinglePass: true, depthWrite: false, side: DoubleSide })));
}
