import type { Area } from '../../engine/area';

/** Street sights worth a closer look. */
export function addExamined(area: Area) {
  area.examine({ name: 'diner_sign', at: [-5.9, 2.9, -1], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'grocery_sign', at: [-5.9, 2.9, -7], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'sheriff_sign', at: [5.9, 2.9, -4], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'barber_sign', at: [5.9, 2.9, 2.5], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'hardware_sign', at: [-5.9, 2.9, 5], box: [0.12, 0.55, 2.4], range: 6 });
  area.examine({ name: 'fruit_stand', at: [-5.6, 0.4, -8.6], box: [0.6, 0.8, 1.4] });
  area.examine({ name: 'town_sign', at: [-3.4, 1.6, 8.07], box: [1.8, 0.6, 0.12], range: 5 });
  area.examine({ name: 'bench', at: [-3.4, 0.35, 4], box: [1.1, 0.3, 0.4] });
}
