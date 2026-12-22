import type { Item } from '../engine/items';
import { METAL } from '../engine/physics';

export default {
  name: 'Wrench',
  make(area) {
    const wrench = area.prop({ tag: 'wrench', box: [0.035, 0.018, 0.24], at: [0, 0, 0], color: 0xb9c2c9, material: METAL });
    for (const x of [-0.022, 0.022]) area.decor({ parent: wrench.mesh, box: [0.018, 0.018, 0.05], at: [x, 0, -0.14], color: 0xb9c2c9 });
    return wrench;
  },
} satisfies Item;
