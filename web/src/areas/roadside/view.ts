import { Group, Light, type IUniform, type Object3D, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { Selectable } from '../../engine/hands';
import type { Daylight } from '../../engine/paint';
import type { Horizon } from './sky';

/**
 * This place as somebody sees it who drives away from it: everything but the truck, as the player left it. Nothing in it is
 * solid or can be touched.
 */
export interface View {
  /** Places in it are as in area 1. */
  group: Group;
  horizon: Horizon;
  daylight: Daylight;
  /** The clock of the grass. */
  wind: IUniform<number>;
  force: IUniform<number>;
}

/** What the player has just driven away from. */
let kept: View | null = null;

/** Half the width and length of the truck, with what sticks out of it. */
const [WIDE, LONG] = [1.15, 2.9];

/** Takes everything that can be seen out of the area. */
export function takeView(area: Area): View {
  const truck = area.truck!.parent!;
  const inTruck = (at: Vector3) => { truck.worldToLocal(at); return Math.abs(at.x) < WIDE && Math.abs(at.z) < LONG && at.y > 0.3 && at.y < 2.5; };
  const horizon = area.find<Horizon>('horizon');
  const phone = area.find<Selectable>('phone').object as Object3D;
  // What is in the truck or in the backpack goes along.
  const gone = new Set<Object3D>([truck, phone, ...Object.values(horizon)]);
  // The small things from the glove box and the console are one drawing. Those that lie outside are seen on their own from now on.
  const small = area.scene.getObjectByName('cabin_contents');
  if (small) gone.add(small);
  for (const { mesh, item } of area.physics.props) if (inTruck(mesh.position.clone()) || (item && area.progress.sack.includes(item))) gone.add(mesh);
  const group = new Group();
  for (const object of [...area.scene.children]) {
    // Large drawings have their place in their corners, and stand at 0. The lock and its key are the only single things in the cab.
    if (gone.has(object) || object instanceof Light || (object.position.lengthSq() > 0 && inTruck(object.position.clone()))) continue;
    group.add(object);
  }
  const lamps: Object3D[] = [];
  group.traverse((object) => { if (object instanceof Light) lamps.push(object); });
  for (const lamp of lamps) lamp.removeFromParent();
  for (const mesh of Object.values(horizon)) if (mesh !== horizon.trees) mesh.removeFromParent();
  return { group, horizon, daylight: area.find('daylight'), wind: area.find('plants_wind'), force: area.find('plants_force') };
}

/** Keeps the view for the drive. Called while the area is cleared away. */
export function keepView(area: Area) { kept = takeView(area); }

/** Hands over the view that was kept, once. */
export function keptView() {
  const view = kept;
  kept = null;
  return view;
}
