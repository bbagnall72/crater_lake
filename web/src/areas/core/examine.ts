import type { Area } from '../../engine/area';

/** Fixed things in the core room worth a closer look. */
export function addExamined(area: Area) {
  area.examine({ name: 'bench', at: [4.2, 0.3, 0.5], box: [0.5, 0.6, 2.7] });
  area.examine({ name: 'door', at: [0, 1.2, 4.4], box: [1.6, 2.4, 0.04] });
  area.examine({ name: 'painting', at: [-4.91, 1.7, 0], box: [0.06, 1.1, 4.4] });
  area.examine({ name: 'heading', at: [-4.88, 2.3, 0], box: [0.08, 0.22, 3.4] });
  area.examine({ name: 'left_column', at: [-1.2, 1.7, -3.25], box: [0.36, 3.4, 0.36] });
  area.examine({ name: 'lights', at: [0, 1.05, -3.28], box: [1.9, 0.08, 0.04] });
  area.examine({ name: 'floor_panel', at: [0, 0.01, -1.6], box: [1.3, 0.02, 0.7] });
}
