import sheet from '../art/furniture.webp?url';
import { loadPictures } from '../engine/art';
import { litPaint } from '../engine/paint';
import type { Uv } from '../engine/build';

const { map } = await loadPictures({ map: sheet });
export const furniturePaint = () => litPaint(map, 0.8);
export const plain: Uv = () => [0.75, 0.47];
export const timber: Uv = (p) => [0.75 + 0.23 * Math.sin(8 * (p.y + p.x)), 0.09 + 0.084 * Math.sin(28 * (p.z + p.x))];
