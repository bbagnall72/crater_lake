import { Vector3 } from 'three';
import type { Item } from '../engine/items';
import { METAL } from '../engine/physics';

const PAINT = 0x2f6f73;

export default {
  name: 'Crowbar',
  make(area) {
    const bar = area.prop({ tag: 'crowbar', box: [0.026, 0.026, 0.56], at: [0, 0, 0], color: PAINT, material: METAL });
    // A flat claw in front and a hook at the back.
    area.decor({ parent: bar.mesh, box: [0.045, 0.012, 0.07], at: [0, -0.006, -0.3], turn: [-14, 0, 0], color: 0xb9c2c9 });
    area.decor({ parent: bar.mesh, box: [0.026, 0.09, 0.026], at: [0, 0.04, 0.275], color: PAINT });
    area.decor({ parent: bar.mesh, box: [0.045, 0.012, 0.06], at: [0, 0.088, 0.25], color: 0xb9c2c9 });
    bar.tip = new Vector3(0, 0, -0.32);
    return bar;
  },
} satisfies Item;
