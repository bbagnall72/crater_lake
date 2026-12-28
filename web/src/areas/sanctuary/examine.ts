import type { Area } from '../../engine/area';

/** Fixed things in the hall that Wally can look at. */
export function addExamined(area: Area) {
  area.examine({ name: 'entrance', at: [0, 1.3, 6.9], box: [1.8, 2.6, 0.05] });
  area.examine({ name: 'pillar', at: [-4.3, 2.3, 2.5], box: [0.7, 4.6, 0.7], range: 6 });
  area.examine({ name: 'elder_seat', at: [-1, 1, -6.05], box: [1, 2, 0.2] });
  area.examine({ name: 'keeper_seat', at: [1.4, 1, -6.05], box: [1, 2, 0.2] });
  area.examine({ name: 'tall_stand', at: [-3.3, 0.25, -2.6], box: [0.7, 0.5, 0.7] });
  area.examine({ name: 'straight_stand', at: [-3.3, 0.25, -1.3], box: [0.7, 0.5, 0.7] });
  area.examine({ name: 'things_table', at: [-2.3, 0.375, 1], box: [1.5, 0.75, 0.6] });
  area.examine({ name: 'lake', at: [0, 4.55, -2], box: [5.2, 0.05, 5.2], range: 8 });
}
