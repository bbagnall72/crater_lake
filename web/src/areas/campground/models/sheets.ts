import { loadPictures } from '../../../engine/art';
import buildings from '../art/buildings.webp?url';
import gear from '../art/gear.webp?url';
import fabric from '../art/fabric.webp?url';

/** Everything that stands in the campground is covered with these sheets. tools/art/camp_buildings.py, camp_fabric.py and camp_gear.py make them. */
export const SHEETS = await loadPictures({ buildings, gear, fabric });
