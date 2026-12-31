import { Mesh, type Object3D } from 'three';
import type { Area } from '../engine/area';
import { objectPaint } from '../objects/sheet';
import { drawKey, drawLock } from '../objects/truckParts';
import { LOCK } from './cab';

export function addIgnition(area: Area, cab: Object3D, onStart?: () => void, onTurn?: (value: number) => void) {
  const lock = new Mesh(drawLock().build(), objectPaint());
  lock.position.set(...LOCK);
  cab.add(lock);
  const key = area.crank({ name: 'ignition_key', parent: cab, at: [LOCK[0], LOCK[1], LOCK[2] + 0.01], axis: 'z', turns: -0.25, stops: [0, 0.5], onOpen: onStart, onTurn });
  key.part.add(new Mesh(drawKey().build(), objectPaint()));
  area.block({ parent: key.part, box: [0.022, 0.048, 0.09], at: [0, 0, 0.042] });
  return key;
}
