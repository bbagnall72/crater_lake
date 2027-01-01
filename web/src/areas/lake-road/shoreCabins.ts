import { Mesh, MeshBasicMaterial } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import { COTTAGE_LEAF, cottage, cottageLeaf, panesOf } from '../campground/models/buildings';
import { SHEETS } from '../campground/models/sheets';
import type { Paints } from './paints';
import { roadPoint, shoreHeight } from './shoreRoute';

export const CABINS = [{ at: 728, side: 12.8, color: 0x926544 }, { at: 765, side: 16, color: 0x79523c }];

export function addShoreCabins(area: Area, paints: Paints) {
  const timber = paints.road({ map: SHEETS.buildings });
  const lights = new MeshBasicMaterial({ vertexColors: true });
  for (const { at, side, color } of CABINS) {
    const p = roadPoint(at, side);
    const y = shoreHeight(at, side, p.y);
    const group = area.group([p.x, y - 0.06, p.z]);
    group.rotation.y = p.heading - Math.PI / 2 - 0.14;
    const model = cottage(color, { roof: 0x514b48 });
    const walls = model.looks.buildings!;
    walls.join(cottageLeaf(), COTTAGE_LEAF.at, [0, 0, 0]);
    const windows = new Builder();
    for (const [i, { at: [x, high, z], half: [w, h], turn }] of panesOf('cottage').entries()) {
      if (i === 4 || i === 7) continue;
      const a = turn * Math.PI / 180;
      for (const u of [-1, 1]) for (const v of [-1, 1]) {
        windows.box([w - 0.029, h - 0.032, 0.012],
          [x + u * Math.cos(a) * w / 2 + 0.022 * Math.sin(a), high + v * h / 2, z - u * Math.sin(a) * w / 2 + 0.022 * Math.cos(a)],
          { turn: [0, turn, 0], color: i % 3 ? 0xe4aa64 : 0xffcb80 });
      }
    }
    group.add(new Mesh(walls.build(), timber), new Mesh(windows.build(), lights));
    area.makeSolid(area.group([0, 1.44, -0.75], 0, group), { box: [4.4, 2.88, 3.7] });
    area.makeSolid(area.group([0, 0.165, 1.85], 0, group), { box: [4.4, 0.33, 1.5] });

    const drive = new Builder();
    drive.surface(6, 10, (u, v) => {
      const reach = 3.1 + (side - 5.3) * v;
      const station = at - 4 * (1 - v) ** 2 + (u - 0.5) * (3.4 + 1.1 * v + 0.3 * Math.sin(v * 8));
      const q = roadPoint(station, reach);
      return [q.x, shoreHeight(station, reach, q.y) + 0.058, q.z];
    }, {
      uvAt: (u, v) => [0.28 + u * 0.44, v * 0.29],
      color: 0x9a826c,
      tintAt: (u) => 0.59 + 0.41 * Math.sin(u * Math.PI) ** 0.6,
    });
    area.scene.add(new Mesh(drive.build(), paints.branchGround));
  }
}
