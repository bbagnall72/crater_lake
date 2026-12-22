import type { Object3D } from 'three';
import type { Area, V3 } from './engine/area';
import type { Mechanism } from './engine/parts/mechanism';

export const RED = 0x9c4a35;
export const DARK = 0x3a3a3c;
const BLUE = 0x355a8a;

/**
 * Wally's old pickup, the same one everywhere. In its own terms it looks north: the hood is at the north end and the bed at
 * the south end. Everything here is solid; the parts that open are added by whoever needs them.
 */
export function truckBody(area: Area, truck: Object3D) {
  const solid = (box: V3, at: V3, color = RED) => area.solid({ parent: truck, box, at, color });
  const decor = (box: V3, at: V3, color: number, glow = 0) => area.decor({ parent: truck, box, at, color, glow });
  // Engine bay: a tub, open at the top.
  solid([1.7, 0.3, 1.5], [0, 0.55, -1.75], DARK);
  for (const side of [-0.82, 0.82]) solid([0.08, 0.42, 1.5], [side, 0.8, -1.75]);
  solid([1.7, 0.42, 0.08], [0, 0.8, -2.48]);
  for (const side of [-0.6, 0.6]) decor([0.24, 0.18, 0.04], [side, 0.82, -2.54], 0xf2e6b8, 0.5);
  // Cab.
  solid([1.7, 0.6, 1.5], [0, 0.7, -0.25]);
  for (const side of [-0.8, 0.8]) for (const end of [-0.95, 0.45]) solid([0.08, 0.6, 0.08], [side, 1.3, end]);
  solid([1.7, 0.08, 1.5], [0, 1.62, -0.25]);
  decor([1.3, 0.12, 0.45], [0, 1.03, 0.2], 0x5a4632);
  for (const side of [-0.85, 0.85]) for (const end of [-1.7, 1.6]) area.decor({ parent: truck, cylinder: [0.36, 0.24], at: [side, 0.36, end], turn: [0, 0, 90], color: 0x26272a });
  decor([0.03, 0.5, 1.1], [0.87, 0.72, -0.2], 0xb0553d);
  decor([0.03, 0.04, 0.14], [0.9, 0.85, 0.2], 0xd9d9d9);
}

/** The bed, with the blue toolbox. `at` is the middle of its floor. What is put in here goes along to the next area. */
export function truckBed(area: Area, truck: Object3D, at: V3): Mechanism {
  const bed = area.group(at, 0, truck);
  const solid = (box: V3, place: V3, color = RED) => area.solid({ parent: bed, box, at: place, color });
  solid([1.7, 0.1, 2], [0, -0.05, 0]);
  for (const side of [-0.81, 0.81]) solid([0.08, 0.4, 2], [side, 0.13, 0]);
  solid([1.7, 0.4, 0.08], [0, 0.13, 0.96]);

  const box = area.group([0.5, 0, -0.3], 0, bed);
  for (const side of [-0.23, 0.23]) area.solid({ parent: box, box: [0.02, 0.18, 0.3], at: [side, 0.1, 0], color: BLUE });
  for (const end of [-0.15, 0.15]) area.solid({ parent: box, box: [0.48, 0.18, 0.02], at: [0, 0.1, end], color: BLUE });
  const lid = area.hinge({ name: 'toolbox', parent: box, at: [-0.24, 0.2, 0], axis: 'z', degrees: 110 });
  area.solid({ parent: lid.part, box: [0.48, 0.02, 0.32], at: [0.24, 0, 0], color: 0x4a75ad });
  area.truck = bed;
  return lid;
}

/** The truck, parked with the hood shut, with everything the player left in its bed. Its south end is the bed. */
export function parkTruck(area: Area, at: V3, turn = 0) {
  const truck = area.group(at, turn);
  truckBody(area, truck);
  area.solid({ parent: truck, box: [1.72, 0.04, 1.52], at: [0, 1.03, -1.78], color: RED });
  truckBed(area, truck, [0, 0.77, 1.5]);
  void area.wait(0.4).then(() => area.sound.play('engine', truck, 0.8)); // it has only just stopped
  return truck;
}
