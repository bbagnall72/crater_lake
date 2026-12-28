import type { Area } from '../../engine/area';

/** Fixed features Wally can comment on. */
export function addExamined(area: Area) {
  area.examine({ name: 'danger_sign', at: [-2.1, 0.7, -2.7], box: [0.7, 0.35, 0.1] });
  area.examine({ name: 'pit_steps', at: [1.05, -0.6, -3.7], box: [0.9, 0.9, 1.8] });
  area.examine({ name: 'ramp', at: [0, 0.5, 1.1], box: [1.4, 0.2, 3.98], turn: [-17.5, 0, 0] });
  area.examine({ name: 'rail', at: [0.75, 0.7, 1.1], box: [0.1, 0.2, 3.98], turn: [-17.5, 0, 0] });
  area.examine({ name: 'mine_sign', at: [0, 2.95, -5.75], box: [1.4, 0.35, 0.1], range: 6 });
  area.examine({ name: 'mine_support', at: [1.15, 1.25, -5.75], box: [0.25, 2.5, 0.25] });
  area.examine({ name: 'powder_shed', at: [5.05, 1.1, -0.6], box: [1.6, 2.2, 2.2] });
  area.examine({ name: 'ledge_steps', at: [2.55, 0.45, 4.8], box: [1.5, 0.9, 1.2] });
  area.examine({ name: 'corridor_lights', at: [1.38, 2.2, -9.2], box: [0.08, 0.08, 5.4] });
  area.examine({ name: 'corridor_floor', at: [0, 0.005, -9.2], box: [1.2, 0.02, 1.2] });
}
