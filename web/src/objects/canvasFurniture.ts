import { all, Gear, gear } from './campGear';
import type { Model } from '../areas/campground/models/model';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Color } from 'three';
import type { V3 } from '../engine/area';
import type { Builder } from '../engine/build';

export const TOP = 0.52;
const woodTint = (shade: number) => new Color(0xa99b86).multiplyScalar(shade);
const WOOD = { color: woodTint(1), gloss: 0.08 };

export function table(b: Builder, x: number, z: number) {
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

export function tabletop(b: Builder, x: number, z: number, tent: number) {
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


/** The top of the blanket on the bed of the canvas tent. It folds back: its hinge line is at 0 and it reaches to -x. */
export function bedCover(): Model {
  const b = new Gear();
  const cloth = { color: 0xa9563f, uv: all('cloth', 1.2) };
  // Compressed rounded edges, with each fold slightly offset from the one below.
  for (let i = 0; i < 3; i++) {
    const layer = new RoundedBoxGeometry(0.39 - i * 0.003, 0.036, 0.59 - i * 0.004, 1, 0.017);
    const p = layer.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const x = p.getX(j), z = p.getZ(j);
      p.setXYZ(j, x + 0.003 * Math.sin(z * 14 + i), p.getY(j) * 0.59 + 0.002 * Math.sin(x * 16 + z * 9), z);
    }
    layer.computeVertexNormals();
    b.add(layer, { ...cloth, at: [-0.195, 0.009 + i * 0.019, i === 1 ? 0.004 : 0], color: [0x894332, 0x9b4936, cloth.color][i] });
  }
  b.add(new RoundedBoxGeometry(0.055, 0.006, 0.564, 1, 0.003), { ...cloth, at: [-0.3, 0.058, 0], color: 0xe8d9bd });
  return gear(b, []);
}
