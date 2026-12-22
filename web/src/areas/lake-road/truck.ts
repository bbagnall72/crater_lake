import type { Area, V3 } from '../../engine/area';
import type { Hinge } from '../../engine/parts';

const RED = 0x9c4a35;
const DARK = 0x3a3a3c;
/** Where the driver stands, measured from the middle of the cab. */
export const SEAT = -0.4;

export interface Cab {
  group: ReturnType<Area['group']>;
  gas: Hinge;
  door: Hinge;
}

/**
 * Wally's pickup from area 1, seen from inside. The cab has no floor of its own, so getting out is one level step.
 * The driver is on the left, the gas lever on the driver's right.
 */
export function buildCab(area: Area, at: V3): Cab {
  const group = area.group(at);
  area.mover(group);
  const solid = (box: V3, place: V3, color = RED) => area.solid({ parent: group, box, at: place, color });
  const decor = (box: V3, place: V3, color: number, glow = 0) => area.decor({ parent: group, box, at: place, color, glow });

  // Dashboard, hood and headlamps in front; the cab wall and the bed behind; the passenger side on the right.
  solid([1.7, 0.6, 0.12], [0, 0.65, -0.75]);
  decor([1.66, 0.04, 0.18], [0, 0.97, -0.72], DARK);
  solid([1.6, 0.4, 1.1], [0, 0.65, -1.36]);
  for (const side of [-0.6, 0.6]) decor([0.24, 0.18, 0.04], [side, 0.7, -1.93], 0xf2e6b8, 1);
  solid([1.7, 0.75, 0.08], [0, 0.72, 0.65]);
  solid([0.08, 0.75, 1.4], [0.82, 0.72, -0.05]);
  for (const x of [-0.82, 0.82]) for (const z of [-0.75, 0.65]) decor([0.06, 1.05, 0.06], [x, 1.55, z], RED);
  decor([1.72, 0.07, 1.48], [0, 2.11, -0.05], RED);
  solid([1.7, 0.1, 1.6], [0, 0.6, 1.5]);
  for (const x of [-0.81, 0.81]) solid([0.08, 0.35, 1.6], [x, 0.82, 1.5]);
  for (const x of [-0.85, 0.85]) {
    for (const z of [-1.3, 1.6]) area.decor({ parent: group, cylinder: [0.36, 0.24], at: [x, 0.36, z], turn: [0, 0, 90], color: 0x26272a });
  }
  // The key that was turned in area 1, and the radio.
  decor([0.03, 0.06, 0.04], [-0.12, 0.93, -0.67], 0xd9b26a);
  decor([0.34, 0.14, 0.05], [0.14, 0.86, -0.67], 0x5a4632);
  decor([0.16, 0.05, 0.01], [0.09, 0.87, -0.64], 0xf0c879, 0.8);

  const gas = area.hinge({ name: 'gas', parent: group, at: [0.02, 0.68, -0.38], axis: 'x', degrees: -45, heavy: 0.25 });
  // Leaning a little toward the driver when off, and away when full on.
  const stick = area.group([0, 0, 0], 0, gas.part);
  stick.rotation.x = (20 * Math.PI) / 180;
  area.solid({ parent: stick, box: [0.035, 0.36, 0.035], at: [0, 0.18, 0], color: 0xb9c2c9 });
  area.solid({ parent: stick, ball: 0.05, at: [0, 0.38, 0], color: 0x1f1f22 });
  area.decor({ parent: group, box: [0.12, 0.3, 0.12], at: [0.02, 0.52, -0.38], color: DARK });
  area.sign({ parent: group, at: [0.02, 0.6, -0.315], width: 0.12, height: 0.06, paper: '#d8cdb0', ink: '#2d2a26', line: 0.035, centred: true }, 'GAS');

  const door = area.hinge({ name: 'truck_door', parent: group, at: [-0.83, 0, -0.69], axis: 'y', degrees: -100, locked: true });
  area.solid({ parent: door.part, box: [0.07, 0.75, 1.26], at: [0, 0.72, 0.65], color: RED });
  area.decor({ parent: door.part, box: [0.04, 0.04, 0.16], at: [0.05, 0.98, 1.1], color: 0xd9d9d9 });

  return { group, gas, door };
}
