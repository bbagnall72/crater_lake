import type { Area } from '../../engine/area';

/** Things Wally can look at around the observatory. */
export function addExamined(area: Area) {
  area.examine({ name: 'balloon', at: [-4, 5, 8], box: [4.2, 4.2, 4.2], range: 12 });
  area.examine({ name: 'basket', at: [-4, 0.45, 8], box: [1.2, 0.9, 1.2] });
  area.examine({ name: 'observatory_sign', at: [0, 2.45, -1.4], box: [1.8, 0.4, 0.1], range: 6 });
  area.examine({ name: 'telescope', at: [-4.5, 1.2, -6], box: [2.3, 0.5, 0.4] });
  area.examine({ name: 'balance_sign', at: [4.9, 2.72, -6], box: [0.1, 0.34, 2.4], range: 6 });
  area.examine({ name: 'weight_table', at: [3.2, 0.4, -2.1], box: [2, 0.75, 0.7] });
  area.examine({ name: 'sheet_table', at: [-2.6, 0.4, -2.2], box: [0.8, 0.75, 0.6] });
  area.examine({ name: 'map', at: [0, 2.28, -10.39], box: [2.3, 0.94, 0.08], range: 5 });
  area.examine({ name: 'trail_sign', at: [11.6, 1.5, 2.4], box: [0.1, 0.4, 1], range: 6 });
}
