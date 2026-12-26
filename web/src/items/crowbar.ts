import type { Item } from '../engine/items';
import { Vector3 } from 'three';
import { METAL } from '../engine/physics';

export default {
  name: 'Crowbar',
  make(area) {
    const bar = area.prop({ tag: 'crowbar', dress: 'crowbar', box: [0.022, 0.022, 0.45], at: [0, 0, 0], color: 0x4a4540, material: METAL, knocks: 'bar', tip: [0, 0, -0.258] });
    bar.grip = new Vector3(0, 0, 0.14);
    return bar;
  },
} satisfies Item;
