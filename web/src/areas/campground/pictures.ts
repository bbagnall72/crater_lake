import { ClampToEdgeWrapping } from 'three';
import board0 from './art/board-0.png?url';
import board1 from './art/board-1.png?url';
import board2 from './art/board-2.png?url';
import board3 from './art/board-3.png?url';
import theoSign from './art/theo-sign.png?url';
import lockerSign from './art/locker-sign.png?url';
import tillKeys from './art/till-keys.png?url';
import tillDisplay from './art/till-display.png?url';
import prints from './art/prints.webp?url';
import office from './art/office.webp?url';
import { loadPictures } from '../../engine/art';
// The leaves, the bark and the wall of forest are those of the road to the lake: it is the same forest.
import { PICTURES as TREES } from '../../nature/pictures';
import clouds from './art/clouds.webp?url';
import fine from './art/fine.webp?url';
import flags from './art/flags.webp?url';
import ground from './art/ground.webp?url';
import label1 from './art/lamp-label-1.webp?url';
import label9 from './art/lamp-label-9.webp?url';
import lamps from './art/lamps.webp?url';
import lampsides from './art/lampsides.webp?url';
import moon from '../../nature/art/moon.webp?url';
import night from './art/night.webp?url';
import shorePines from './art/shore-pines.webp?url';
import sky from './art/sky.webp?url';
import treeCards from './art/tree-cards.webp?url';

export { SHEETS } from './models/sheets';
export const PICTURES = { ...(await loadPictures({ board0, board1, board2, board3, theoSign, lockerSign, tillKeys, tillDisplay, prints, office, clouds, fine, flags, ground, label1, label9, lamps, lampsides, moon, night, shorePines, sky, treeCards }, ['clouds', 'fine', 'lamps', 'lampsides'])), ...TREES };
// Match the samplers of the original painted cutouts and labels.
for (const picture of [PICTURES.shorePines, PICTURES.label1, PICTURES.label9]) {
  picture.flipY = true;
  picture.wrapS = picture.wrapT = ClampToEdgeWrapping;
}
PICTURES.shorePines.anisotropy = 1;
for (const board of [PICTURES.board0, PICTURES.board1, PICTURES.board2, PICTURES.board3, PICTURES.theoSign, PICTURES.lockerSign]) {
  board.flipY = true;
  board.wrapS = board.wrapT = ClampToEdgeWrapping;
  board.anisotropy = 1;
}
