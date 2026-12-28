import type { Area } from '../../engine/area';

/** Things to look at around the hub. */
export function addExamined(area: Area) {
  area.examine({ name: 'hatch', at: [0, 1.2, 2.98], box: [1.4, 2.4, 0.06] });
  area.examine({ name: 'hatch_light', at: [0.55, 1.2, 2.93], box: [0.14, 0.14, 0.14] });
  area.examine({ name: 'sleepers_sign', at: [-6.2, 2.7, -2.9], box: [1.1, 0.3, 0.06], range: 5 });
  area.examine({ name: 'control_sign', at: [5.6, 2.7, -2.9], box: [1.1, 0.3, 0.06], range: 5 });
  area.examine({ name: 'cage', at: [-3.5, 1.42, -2.4], box: [3.3, 0.58, 0.04] });
  area.examine({ name: 'trough', at: [-3.275, 0.87, -2.52], box: [2.65, 0.06, 0.24] });
  area.examine({ name: 'staff_rack', at: [-1.2, 0.4, -1.1], box: [0.12, 0.8, 0.86] });
  area.examine({ name: 'wall_lights', at: [0, 3.1, -2.99], box: [3, 0.06, 0.02], range: 5 });
  area.examine({ name: 'pedestal', at: [4.6, 0.375, 2.5], box: [0.4, 0.75, 0.4] });
}
