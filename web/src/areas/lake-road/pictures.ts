import bark from './art/bark.webp?url';
import canopy from './art/canopy.webp?url';
import foliage from './art/foliage.webp?url';
import forest from './art/forest.webp?url';
import grit from './art/grit.webp?url';
import road from './art/road.webp?url';
import rock from './art/rock.webp?url';
import things from './art/things.webp?url';
import { loadPictures } from '../../engine/art';

/** Everything that is drawn on the surfaces of this area. tools/art/lake_road.py makes them, and says how big each one is. */
export const PICTURES = await loadPictures({ bark, canopy, foliage, forest, grit, road, rock, things }, ['grit']);

/** Parts of `things`: left, top, width and height, from 0 to 1. */
export const THINGS = {
  crow: [0, 0, 0.5, 1],
  detour: [0.5, 0, 0.25 * 2, 0.5],
  sawn: [0.5, 0.5, 0.25, 0.5],
  white: [0.8, 0.6, 0.1, 0.2],
} as const;
