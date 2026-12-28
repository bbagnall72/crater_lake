import type { Area } from '../../engine/area';

/** Set pieces that invite a closer look in each ending. */
export function addExaminedStudio(area: Area) {
  area.examine({ name: 'studio_sign', at: [0, 3.55, -5.4], box: [4, 0.5, 0.1], range: 10 });
  area.examine({ name: 'awards_table', at: [-2.7, 0.375, 0.6], box: [1.3, 0.75, 0.6] });
  area.examine({ name: 'studio_stool', at: [-3.9, 0.3, 2.4], box: [0.4, 0.6, 0.4] });
  area.examine({ name: 'snack_table', at: [3.5, 0.375, 0.4], box: [0.5, 0.75, 0.6] });
  area.examine({ name: 'viewer_counter', at: [0, 2.9, -5.4], box: [2.4, 0.45, 0.1], range: 10 });
  area.examine({ name: 'front_row', at: [0, 0.65, -3.8], box: [3.2, 0.24, 0.1], range: 8 });
}

export function addExaminedShip(area: Area) {
  area.examine({ name: 'stone_deck', at: [0, 0, 2], box: [1.5, 0.05, 1.5] });
  area.examine({ name: 'deck_ring', at: [0, 0.01, 1.85], box: [1, 0.04, 0.12] });
  area.examine({ name: 'camera_pedestal', at: [1.3, 0.35, 1.2], box: [0.5, 0.7, 0.5] });
}
