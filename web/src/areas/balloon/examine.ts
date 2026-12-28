import type { Area } from '../../engine/area';

/** Fixed things around the balloon that Wally can look at. */
export function addExamined(area: Area) {
  area.examine({ name: 'basket', at: [0, 0.625, 1.1], box: [2.2, 1.05, 0.08] });
  area.examine({ name: 'support', at: [1.1, 1.9, 1.1], box: [0.05, 1.5, 0.05] });
  area.examine({ name: 'brace', at: [0.55, 2.65, 0.55], box: [0.03, 0.03, 1.56], turn: [0, 45, 0] });
  area.examine({ name: 'burner_housing', at: [0, 2.58, 0], box: [0.32, 0.18, 0.32] });
  area.examine({ name: 'funnel', at: [0, 4.3, 1.65], box: [1, 0.8, 0.3], range: 6 });
  area.examine({ name: 'balloon', at: [0, 10, 5.1], box: [2, 2, 0.2], range: 18 });
  area.examine({ name: 'gauge', at: [0.98, 1.62, -0.98], box: [0.32, 0.58, 0.08], turn: [0, -45, 0] });
}
