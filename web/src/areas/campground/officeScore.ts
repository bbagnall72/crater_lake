import { Quaternion, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { Prop } from '../../engine/physics';
import type { addDesk } from './desk';
import type { Fires } from './fire';
import { FLOOR } from './models/office';

const NEAR = 0.25;
const UPRIGHT = 0.94;

export interface OfficeScore {
  pens: number;
  keysOnFloor: number;
  keysReturned: number;
  goodsMoved: number;
  mess: number;
  points: number;
}

/** Keep the original stock so that a missing item still counts when Bev checks. */
type Desk = ReturnType<typeof addDesk> extends Generator<unknown, infer Result> ? Result : never;

export function watchOffice(area: Area, { keys, jar, pens }: Desk, goods: Prop[]) {
  const [radius, height] = jar.made!.look.cylinder!;
  const inside = radius - jar.made!.look.hollow!;
  const turn = new Quaternion();
  const point = new Vector3();

  return (fires: Fires): OfficeScore => {
    const live = new Set(area.physics.props);
    const present = (prop: Prop) => live.has(prop) && prop.body.isEnabled();
    let putAway = 0;
    if (present(jar)) {
      turn.copy(jar.mesh.quaternion).invert();
      for (const pen of pens) {
        if (pen.held || !present(pen)) continue;
        // Either end can go in first. Check just inside each end of the shaft.
        if ([-0.85, 0.85].some((end) => {
          point.copy(pen.tip!).multiplyScalar(end).applyQuaternion(pen.mesh.quaternion)
            .add(pen.mesh.position).sub(jar.mesh.position).applyQuaternion(turn);
          return Math.abs(point.y) < height / 2 && Math.hypot(point.x, point.z) < inside;
        })) putAway++;
      }
    }

    let keysOnFloor = 0;
    let keysReturned = 0;
    for (const { prop, wasOff } of keys) {
      if (prop.held || !present(prop)) continue;
      if (wasOff && prop.stuck) keysReturned++;
      // Allow for the key's length even if it came to rest on edge.
      if (!prop.stuck && prop.mesh.position.y <= FLOOR + 0.055) keysOnFloor++;
    }

    const goodsMoved = goods.filter((prop) => !present(prop) || prop.held || fires.burnt(prop)
      || prop.mesh.position.distanceToSquared(prop.home) > NEAR * NEAR
      || point.set(0, 1, 0).applyQuaternion(prop.mesh.quaternion).y < UPRIGHT).length;
    const mess = keysOnFloor + goodsMoved;
    return { pens: putAway, keysOnFloor, keysReturned, goodsMoved, mess, points: putAway + keysReturned - mess };
  };
}

export async function greetOffice(area: Area, { pens, mess }: OfficeScore) {
  const variant = 1 + Math.floor(area.time * 2) % 2;
  const mood = mess >= 4 ? 'many' : mess ? 'few' : 'tidy';
  await area.say(`bev_office_${pens ? 'pens_' : ''}${mood}_${variant}`);
  if (mess >= 4) await area.say(`bev_count_${Math.min(mess, 21)}`);
}
