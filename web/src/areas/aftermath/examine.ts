import type { Area } from '../../engine/area';

/** Things along the quiet street and dock. */
export function addExamined(area: Area) {
  area.examine({ name: 'diner_sign', at: [-5.9, 2.9, -1], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'grocery_sign', at: [-5.9, 2.9, -7], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'sheriff_sign', at: [5.9, 2.9, -4], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'barber_sign', at: [5.9, 2.9, 2.5], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'hardware_sign', at: [-5.9, 2.9, 5], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'diner_table', at: [-5.3, 0.73, 0.55], box: [0.6, 0.08, 0.6] });
  area.examine({ name: 'cup', at: [-5.15, 0.8, 0.45], box: [0.08, 0.09, 0.08] });
  area.examine({ name: 'dock_post', at: [1.27, 0.35, -16], box: [0.14, 0.7, 0.14] });
  area.examine({ name: 'lake', at: [3, 0.008, -18], box: [3, 0.02, 6], range: 6 });
}
