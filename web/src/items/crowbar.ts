import type { Item } from '../engine/items';
import { METAL } from '../engine/physics';

export default {
  name: 'Crowbar',
  make(area) {
    return area.prop({ tag: 'crowbar', dress: 'crowbar', box: [0.026, 0.026, 0.56], at: [0, 0, 0], color: 0x4a4540, material: METAL, knocks: 'bar', tip: [0, 0, -0.32] });
  },
} satisfies Item;
