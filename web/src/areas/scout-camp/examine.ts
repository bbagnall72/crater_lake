import type { Area } from '../../engine/area';

export function addExamined(area: Area) {
  area.examine({ name: 'archery_sign', at: [-4.5, 1.95, 5.43], box: [1.4, 0.35, 0.08] });
  area.examine({ name: 'archery_roof', at: [-4.5, 2.25, 4.2], box: [2.6, 0.1, 2.4] });
  area.examine({ name: 'archery_counter', at: [-4.5, 0.375, 4], box: [1.3, 0.75, 0.6] });
  area.examine({ name: 'straw_target', at: [-7.5, 0.9, 1], box: [1.1, 1.1, 0.16] });
  area.examine({ name: 'practice_target', at: [-9, 0.9, 1], box: [1.1, 1.1, 0.16] });
  area.examine({ name: 'rope_fence', at: [4.425, 0.55, 0.12], box: [7.15, 0.08, 0.08] });
  area.examine({ name: 'camp_sign', at: [-2.2, 1.6, 9], box: [1.6, 0.6, 0.08] });
  area.examine({ name: 'main_street_sign', at: [1.3, 1.45, 9.53], box: [0.9, 0.35, 0.08] });
  area.examine({ name: 'fire_tower_sign', at: [4.1, 1.55, -11.94], box: [0.9, 0.35, 0.08] });
  area.examine({ name: 'boathouse_sign', at: [-3, 2.3, -6.9], box: [1.3, 0.3, 0.08] });
}
