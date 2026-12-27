import { Mesh } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { mapBoardPrint } from './models/lakeside';
import { officePrints } from './models/office';
import type { Placed } from './place';
import { PICTURES } from './pictures';

/** Brian's map in the office, on its wall and on the board outside, the poster about the depth of the lake, and the braided rug. */
export function addPrints(area: Area, { places }: Placed, daylight: Daylight) {
  const paint = daylight.paint({ map: PICTURES.prints, alphaTest: 0.5 });
  places['office 0'].add(new Mesh(officePrints().build(), paint));
  places['map_board 0'].add(new Mesh(mapBoardPrint().build(), paint));
}
