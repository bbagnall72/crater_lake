import type { Item } from '../engine/items';
import { Vector3 } from 'three';
import { METAL } from '../engine/physics';

export default {
  name: 'Wrench',
  make(area) {
    const wrench = area.prop({ tag: 'wrench', dress: 'wrench', box: [0.035, 0.018, 0.24], at: [0, 0, 0], color: 0xb9c2c9, material: METAL });
    wrench.tip = new Vector3(0, 0, -0.15);
    wrench.grip = new Vector3(0, 0, 0.075);
    return wrench;
  },
} satisfies Item;
