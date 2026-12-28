import type { Area } from '../../engine/area';

/** Quiet details around the sleepers. */
export function addExamined(area: Area) {
  area.examine({ name: 'flashlight_stand', at: [1.3, 0.375, 5], box: [0.5, 0.75, 0.5] });
  area.examine({ name: 'core_sign', at: [0, 2.5, -8.9], box: [0.9, 0.22, 0.1] });
  area.examine({ name: 'fuse_instructions', at: [-3.1, 0.82, -8.8], box: [1.5, 0.18, 0.1] });
  area.examine({ name: 'fuse_backplate', at: [-3.1, 1.65, -8.88], box: [2.35, 0.05, 0.08] });
  area.examine({ name: 'pilot_cable', at: [-2.3, 0.02, -4.6], box: [0.08, 0.05, 4] });
  area.examine({ name: 'empty_pod_cable', at: [2.85, 0.05, -6.15], box: [0.08, 0.05, 2.47], turn: [0, 58.2, 0] });
}
