import type { Area } from './area';
import type { Prop } from './physics';

/** What each file in src/items exports: a name to show, and how to make the object. */
export interface Item {
  name: string;
  make(area: Area): Prop;
}

const files = import.meta.glob<Item>('../items/*.ts', { eager: true, import: 'default' });
const items = new Map(Object.entries(files).map(([path, item]) => [path.match(/([^/]+)\.ts$/)![1], item]));

function itemOf(id: string): Item {
  const item = items.get(id);
  if (!item) throw new Error(`There is no src/items/${id}.ts`);
  return item;
}

export const makeItem = (area: Area, id: string) => itemOf(id).make(area);
export const itemName = (id: string) => itemOf(id).name;
