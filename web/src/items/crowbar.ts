import { Vector3 } from 'three';
import type { Item } from '../engine/items';
import { METAL } from '../engine/physics';

export default {
  name: 'Crowbar',
  make(area) {
    const bar = area.prop({ tag: 'crowbar', dress: 'crowbar', box: [0.026, 0.026, 0.56], at: [0, 0, 0], color: 0x4a4540, material: METAL });
    bar.tip = new Vector3(0, 0, -0.32);
    return bar;
  },
} satisfies Item;
