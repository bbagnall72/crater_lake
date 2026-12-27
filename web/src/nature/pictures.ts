import bark from './art/bark.webp?url';
import canopy from './art/canopy.webp?url';
import foliage from './art/foliage.webp?url';
import forest from './art/forest.webp?url';
import { loadPictures } from '../engine/art';

/** Leaves, bark, a row of trees far away and the tops of a forest, for every area with trees. tools/art/lake_road.py makes them. */
export const PICTURES = await loadPictures({ bark, canopy, foliage, forest });
