import { loadPictures } from '../../engine/art';
import boards from './art/boards.webp?url';
import detail from './art/ground_detail.webp?url';
import far from './art/ground_far.webp?url';
import near from './art/ground_near.webp?url';
import strip from './art/ground_road.webp?url';
import plants from './art/plants.webp?url';
import tin from './art/tin.webp?url';

/** Everything the roadside is covered with. tools/art/make.py makes these. */
export const PICTURES = await loadPictures({ boards, detail, far, near, strip, plants, tin }, ['detail']);
