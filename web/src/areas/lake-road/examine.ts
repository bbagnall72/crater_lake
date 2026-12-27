import type { Object3D } from 'three';
import type { Area } from '../../engine/area';
import { lipAt, RIVER, riverAt, TREE } from './layout';

/** Things at the fallen tree that Wally has an opinion on, for whoever points at them. `outside`: the player is out of the truck. `blocked`: the tree lies there. */
export function addExamined(area: Area, truck: Object3D, outside: () => boolean, blocked: () => boolean) {
  const free = () => outside() && !area.game.player.held.some((prop) => prop.tag === 'branch');
  const two = (name: string) => [`look_${name}_1`, `look_${name}_2`];
  const there = () => free() && blocked();
  area.examine({ name: 'fallen_tree', at: [0.5, 0.42, TREE], box: [10.9, 0.7, 0.7], turn: [0, 3.4, 0], range: 6, lines: two('tree'), enabled: there });
  area.examine({ name: 'detour_sign', at: [3.78, 1.4, TREE + 2.94], box: [0.85, 0.62, 0.12], turn: [0, -8, 0], range: 7, lines: ['look_detour'], enabled: free });
  area.examine({ name: 'end_of_the_road', label: 'Look at the broken road', at: [lipAt(TREE) + 0.3, -0.5, TREE], box: [0.5, 0.9, 5], range: 6, lines: ['look_road'], enabled: free });
  area.examine({ name: 'river', at: [riverAt(TREE), RIVER, TREE], box: [15, 1, 120], range: 110, lines: two('river'), enabled: free });
  const body = area.group([0, 0.95, 0], 0, truck);
  area.examine({ name: 'truck', at: [0, 0, 0], box: [2, 1.1, 5.4], parent: body, range: 6, lines: two('truck'), enabled: free });
}
