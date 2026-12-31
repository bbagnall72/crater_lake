import prints from './art/prints.webp?url';
import office from './art/office.webp?url';
import { loadPictures } from '../../engine/art';
// The leaves, the bark and the wall of forest are those of the road to the lake: it is the same forest.
import { PICTURES as TREES } from '../../nature/pictures';
import clouds from './art/clouds.webp?url';
import fine from './art/fine.webp?url';
import flags from './art/flags.webp?url';
import ground from './art/ground.webp?url';
import lamps from './art/lamps.webp?url';
import lampsides from './art/lampsides.webp?url';
import moon from '../../nature/art/moon.webp?url';
import night from './art/night.webp?url';
import sky from './art/sky.webp?url';
import treeCards from './art/tree-cards.webp?url';

export { SHEETS } from './models/sheets';
export const PICTURES = { ...(await loadPictures({ prints, office, clouds, fine, flags, ground, lamps, lampsides, moon, night, sky, treeCards }, ['clouds', 'fine', 'lamps', 'lampsides'])), ...TREES };
