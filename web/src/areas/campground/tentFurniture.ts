import { DoubleSide, Mesh } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { table, tabletop, TOP } from '../../objects/canvasFurniture';
import { cot } from '../../objects/cot';
import { furniturePaint, plain } from '../../objects/furniturePaint';
import { tileSurfaceSteps } from './batches';
import type { Placed } from './place';

const COT: V3 = [0, 0, -1.23];

function bedding(guest: number) {
  const b = new Builder(plain);
  b.add(new RoundedBoxGeometry(0.28, 0.085, 0.45, 1, 0.04), { at: [-0.74, 0.452, 0], color: 0xd6ccbb, gloss: 0.03 });
  const colors = guest === 1 ? [0x59674f, 0x687459] : [0x6c504a, 0x85605a];
  for (let i = 0; i < 2; i++) {
    b.add(new RoundedBoxGeometry(1.22 - i * 0.025, 0.038, 0.52 - i * 0.013, 1, 0.017), {
      at: [0.27, 0.431 + i * 0.019, 0], color: colors[i],
    });
  }
  b.box([0.052, 0.003, 0.49], [-0.27, 0.47, 0], { color: guest === 1 ? 0xa4a587 : 0xba9789 });
  return b.build();
}

export function* addTentFurniture(area: Area, places: Placed['places']) {
  const pieces = [];
  for (let i = 0; i < 3; i++) {
    yield;
    const parent = places[`tent_canvas ${i}`];
    const floor = area.group([0, 0.28, 0], 0, parent);
    floor.updateWorldMatrix(true, false);
    const b = new Builder(plain);
    const side = i === 2 ? -1 : 1;
    const [x, z] = [side * 0.63, -0.56];
    table(b, x, z);
    yield;
    tabletop(b, x, z, i);
    yield;
    const surface = area.surface;
    area.surface = 'wood';
    area.block({ parent: floor, box: [0.61, 0.032, 0.428], at: [x, TOP - 0.016, z] });
    for (const s of [-1, 1]) for (const t of [-1, 1]) {
      area.block({ parent: floor, box: [0.042, 0.49, 0.044], at: [x + s * 0.234, 0.244, z + t * 0.153], turn: [4 * t, 0, -6 * s] });
    }
    area.surface = surface;
    pieces.push(b.build().applyMatrix4(floor.matrixWorld));
    if (i) {
      const bed = area.group(COT, i === 1 ? 180 : 0, floor);
      yield;
      const look = cot();
      bed.updateWorldMatrix(true, false);
      pieces.push(look.geometry.clone().applyMatrix4(bed.matrixWorld));
      look.material.dispose();
      yield;
      pieces.push(bedding(i).applyMatrix4(bed.matrixWorld));
      area.block({ parent: bed, box: [1.91, 0.045, 0.616], at: [0, 0.405, 0] });
      area.examine({ name: `guest_cot_${i}`, label: 'Look at the cot', parent: bed,
        at: [0, 0.42, 0], box: [1.91, 0.1, 0.65], lines: ['guest_cot'], range: 3.2 });
    }
  }
  yield;
  const paint = furniturePaint();
  paint.side = DoubleSide;
  const mesh = new Mesh(mergeGeometries(pieces)!, paint);
  area.scene.add(mesh);
  yield* tileSurfaceSteps(area, mesh, 2);
  for (const piece of pieces) piece.dispose();
}
