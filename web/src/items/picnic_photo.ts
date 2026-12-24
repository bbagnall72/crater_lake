import type { Item } from '../engine/items';
import { WOOD } from '../engine/physics';

/** The town picnic of 1958. The young man on the left at the back is Amos; everybody else looks the same today. */
export default {
  name: 'Picnic photo, 1958',
  make: (area) => area.prop({ tag: 'photo', dress: 'picnic_photo', box: [0.24, 0.178, 0.016], at: [0, 0, 0], color: 0x6b3f22, material: WOOD }),
} satisfies Item;
