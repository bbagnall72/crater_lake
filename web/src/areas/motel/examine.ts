import type { Area } from '../../engine/area';

/** Static things Wally can take a closer look at. */
export function addExamined(area: Area) {
  area.examine({ name: 'motel_sign', at: [4.6, 3.1, -4.9], box: [2.2, 0.9, 0.12], range: 12 });
  area.examine({ name: 'room_five_door', at: [-3.7, 1, 1.985], box: [0.9, 2, 0.05] });
  area.examine({ name: 'room_seven_door', at: [4.5, 1, 1.985], box: [0.9, 2, 0.05] });
  area.examine({ name: 'room_number', at: [1.35, 2.3, 1.9], box: [0.3, 0.25, 0.05] });
  area.examine({ name: 'office_sign', at: [-6.21, 2.3, -1], box: [0.05, 0.25, 0.9] });
  area.examine({ name: 'office_counter', at: [-7.9, 0.525, -1.3], box: [0.5, 1.05, 1.6] });
  area.examine({ name: 'side_table', at: [-1.8, 0.38, 5.6], box: [0.7, 0.76, 0.5] });
  area.examine({ name: 'nightstand', at: [1.85, 0.275, 5.65], box: [0.5, 0.55, 0.45] });
  area.examine({ name: 'pillow', at: [1.7, 0.5, 5.05], box: [0.8, 0.1, 0.4] });
}
