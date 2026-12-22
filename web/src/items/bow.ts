import type { Item } from '../engine/items';
import { makeBow } from '../engine/parts/bow';

export default { name: 'Bow and arrows', make: makeBow } satisfies Item;
