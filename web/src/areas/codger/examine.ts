import type { Area } from '../../engine/area';

/** Things in Amos's yard that catch Wally's eye. */
export function addExamined(area: Area) {
  area.examine({ name: 'cabin_door', at: [-4.6, 1, -2.9], box: [0.9, 2, 0.08] });
  area.examine({ name: 'boarded_window', at: [-2.9, 1.5, -2.86], box: [1.1, 0.8, 0.1] });
  area.examine({ name: 'garlic', at: [-4, 2.23, -2.88], box: [4, 0.35, 0.1] });
  area.examine({ name: 'house_sign', at: [-3.75, 1.5, -2.88], box: [0.6, 0.4, 0.08] });
  area.examine({ name: 'table', at: [-2.2, 0.725, -2.2], box: [0.8, 0.08, 0.6] });
  area.examine({ name: 'chopping_block', at: [-6, 0.25, 1], box: [0.7, 0.5, 0.4] });
  area.examine({ name: 'woodpile', at: [4.55, 0.26, 3.7], box: [1.5, 0.55, 0.9] });
  area.examine({ name: 'mailbox', at: [1.6, 1, 6.2], box: [0.3, 0.2, 0.4] });
  area.examine({ name: 'balloon_sign', at: [6.6, 1.5, -7.9], box: [0.9, 0.35, 0.08] });
}
