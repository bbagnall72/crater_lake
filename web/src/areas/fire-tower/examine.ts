import type { Area } from '../../engine/area';
import { LEVEL } from './tower';

/** Things Wally can take a closer look at. */
export function addExamined(area: Area) {
  const deck = LEVEL[3];
  area.examine({ name: 'ridge_fence', at: [0, 0.95, -12.9], box: [30, 0.12, 0.1], range: 6 });
  area.examine({ name: 'tower_floor', at: [0, 0.006, 0], box: [1, 0.02, 1] });
  area.examine({ name: 'deck_railing', at: [0, deck + 1, 3.1], box: [6.3, 0.08, 0.08] });
  area.examine({ name: 'roof', at: [0, deck + 2.75, 0], box: [6.8, 0.15, 6.8], range: 6 });
  area.examine({ name: 'main_street_sign', at: [1.1, 1.55, 11.57], box: [1, 0.3, 0.1] });
  area.examine({ name: 'amos_sign', at: [9, 1.55, 2.97], box: [1, 0.3, 0.1] });
}
