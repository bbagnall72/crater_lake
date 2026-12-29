import { Color, DoubleSide, Mesh } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { cot } from '../../objects/cot';
import { furniturePaint, plain } from '../../objects/furniturePaint';
import { tileSurface } from './batches';
import type { Placed } from './place';

const TOP = 0.52;
const woodTint = (shade: number) => new Color(0xa99b86).multiplyScalar(shade);
const WOOD = { color: woodTint(1), gloss: 0.08 };
const COT: V3 = [0, 0, -1.23];

function table(b: Builder, x: number, z: number) {
  for (let i = 0; i < 4; i++) {
    b.box([0.61, 0.032, 0.103], [x, TOP - 0.016, z + (i - 1.5) * 0.108], {
      ...WOOD, color: woodTint([1.02, 0.91, 0.98, 0.94][i]),
    });
  }
  for (const s of [-1, 1]) {
    for (const t of [-1, 1]) {
      b.box([0.042, 0.49, 0.044], [x + s * 0.234, 0.244, z + t * 0.153], { ...WOOD, turn: [4 * t, 0, -6 * s] });
    }
    b.box([0.06, 0.065, 0.354], [x + s * 0.232, 0.467, z], WOOD);
    b.box([0.056, 0.049, 0.365], [x + s * 0.262, 0.15, z], WOOD);
  }
  b.box([0.53, 0.045, 0.05], [x, 0.15, z + 0.087], WOOD);
}

function tabletop(b: Builder, x: number, z: number, tent: number) {
  const at = (y: number): V3 => [x - 0.13, TOP + y, z - 0.07];
  if (tent === 0) {
    const paint = { color: 0x8c453a, gloss: 0.38, sides: 10 };
    b.lathe([[0, 0], [0.067, 0], [0.071, 0.016], [0.063, 0.049], [0.045, 0.057]], at(0), paint);
    b.lathe([[0.044, 0], [0.052, 0.031], [0.039, 0.096]], at(0.052), { color: 0xbfb6a0, gloss: 0.6, sides: 10 });
    b.lathe([[0.052, 0], [0.052, 0.012], [0.031, 0.025], [0, 0.025]], at(0.143), paint);
    const [a, h, c] = at(0.154);
    for (const side of [-1, 1]) {
      b.pipe([[a + side * 0.041, h - 0.009, c], [a + side * 0.068, h - 0.033, c], [a + side * 0.063, h - 0.107, c]], 0.005, paint);
    }
    b.pipe([[a - 0.03, h + 0.005, c], [a - 0.025, h + 0.042, c], [a + 0.025, h + 0.042, c], [a + 0.03, h + 0.005, c]], 0.003, { color: 0x6e665a });
    return;
  }
  const size: V3 = tent === 1 ? [0.15, 0.024, 0.205] : [0.115, 0.016, 0.165];
  const turn: V3 = [0, tent === 1 ? 13 : -18, 0];
  const color = tent === 1 ? 0x586552 : 0x8f5440;
  b.box(size, at(0.014), { color: 0xd7c9af, turn });
  for (const y of [0.003, 0.014 + size[1] / 2]) {
    b.box([size[0] + 0.008, 0.005, size[2] + 0.008], at(y), { color, turn });
  }
  b.box([0.065, 0.002, 0.037], at(0.017 + size[1] / 2), { color: tent === 1 ? 0xb7a77c : 0xd6b88b, turn });
}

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

export function addTentFurniture(area: Area, places: Placed['places']) {
  const pieces = [];
  for (let i = 0; i < 3; i++) {
    const parent = places[`tent_canvas ${i}`];
    const floor = area.group([0, 0.28, 0], 0, parent);
    floor.updateWorldMatrix(true, false);
    const b = new Builder(plain);
    const side = i === 2 ? -1 : 1;
    const [x, z] = [side * 0.63, -0.56];
    table(b, x, z);
    tabletop(b, x, z, i);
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
      const look = cot();
      bed.updateWorldMatrix(true, false);
      pieces.push(look.geometry.clone().applyMatrix4(bed.matrixWorld));
      look.material.dispose();
      pieces.push(bedding(i).applyMatrix4(bed.matrixWorld));
      area.block({ parent: bed, box: [1.91, 0.045, 0.616], at: [0, 0.405, 0] });
      area.examine({ name: `guest_cot_${i}`, label: 'Look at the cot', parent: bed,
        at: [0, 0.42, 0], box: [1.91, 0.1, 0.65], lines: ['guest_cot'], range: 3.2 });
    }
  }
  const paint = furniturePaint();
  paint.side = DoubleSide;
  const mesh = new Mesh(mergeGeometries(pieces)!, paint);
  area.scene.add(mesh);
  tileSurface(area, mesh, 2);
}
