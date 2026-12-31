import { Builder } from '../engine/build';
import { onSheet, PLAIN } from '../objects/truckSheet';
import { drawSignals, type Signals } from './signals';
import { door, type DoorName, panelSize } from './doors';
import { side, wheels } from './sides';
import { cab, cabSide, inside, STEERING } from './cab';
import { rearCorner, rearCover, rearHousing } from './rearLamps';
import { bumper, front, frontCorner, frontCover, frontHousing } from './front';
import { back, bed, tailgate, tailgateHandle } from './bed';
import { both, FRONT_WHEEL, REAR_WHEEL, WHEEL } from './shape';
import { plain } from '../objects/truckInside';
import { frontSeat, rearBench } from './seats';
import { gearLever, truckConsole } from './console';
import { mirrorHousing } from './rearMirror';
import { doorHandle, doorPanel, handlePlace, type MovingKeys } from './doorPanel';
import { hood } from './hood';
import { steering } from './dashboard';
import { drawLockNub } from './doorLocks';

/** `housings` are the insides of the lamps, front and rear, and `covers` the clear and coloured glass over them. */
interface TruckLook { keys: Record<DoorName, MovingKeys>; nubs: Record<DoorName, number>; horn: Builder; body: Builder; bodySections: Builder[]; glass: Builder; housings: Builder; covers: Builder; signals: Signals; hood: Builder; tailgate: Builder; tailgateHandle: Builder; steering: Builder; doors: Record<DoorName, Builder>; cabin: Builder; gear: Builder; panels: Record<DoorName, Builder>; handles: Record<DoorName, Builder> }

/**
 * Wally's red pickup, after docs/art_reference/00.red truck orthogonal.jpeg but without its maker's name. The hood is on
 * its own because it opens; it is measured from its hinge line. The doors open too; they are where they are when shut.
 */
export function drawTruckShell(distant = false, movingRelease = false, movingWheels = false) {
  const steps = truckShell(distant, movingRelease, movingWheels);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

function* truckShell(distant: boolean, movingRelease: boolean, movingWheels: boolean) {
  const body = new Builder(onSheet(PLAIN));
  const glass = new Builder(onSheet(PLAIN));
  // A rider mainly sees one end of the truck at a time. Give the front, bed and dash their own bounds.
  const [nose, cargo, dashboard] = [0, 1, 2].map(() => movingWheels ? new Builder(onSheet(PLAIN)) : body);
  both(body, (b) => side(b, distant));
  both(body, cabSide);
  if (!movingWheels) both(body, (b) => wheels(b, distant));
  yield;
  both(cargo, rearCorner);
  both(nose, frontCorner);
  both(nose, front);
  both(nose, bumper);
  const [housings, covers] = [new Builder(onSheet(PLAIN)), new Builder(onSheet(PLAIN))];
  both(housings, rearHousing);
  both(housings, frontHousing);
  both(covers, rearCover);
  both(covers, frontCover);
  yield;
  cab(body, glass);
  bed(cargo);
  back(cargo);
  if (!distant) inside(dashboard, movingRelease, body);
  else body.box([1.7, 0.18, 0.32], [0, 1.09, -1.13], { color: 0x302d2b });
  // Underneath: frame, axles, tank, exhaust.
  body.box([1.5, 0.22, 4.7], [0, 0.47, 0.05], { color: 0x141414 });
  for (const z of [FRONT_WHEEL, REAR_WHEEL]) body.rod(0.05, 1.5, [0, WHEEL, z], { turn: [0, 0, 90], color: 0x1c1c1c, sides: 6 });
  body.rod(0.035, 1.6, [0.5, 0.33, 1.8], { turn: [90, 0, 0], color: 0x4a4744, sides: 6 });
  return { body, bodySections: movingWheels ? [nose, cargo, dashboard] : [], glass, housings, covers };
}

export function* drawTruck(movingRelease = false, movingWheels = false): Generator<undefined, TruckLook> {
  const { body, bodySections, glass, housings, covers } = yield* truckShell(false, movingRelease, movingWheels);
  yield;
  const [gate, flap] = [new Builder(onSheet(PLAIN)), new Builder(onSheet(PLAIN))];
  tailgate(gate);
  tailgateHandle(flap);
  const cabin = new Builder(plain);
  for (const x of [-0.42, 0.42]) {
    frontSeat(cabin, x, -0.3, 0.52);
    yield;
  }
  rearBench(cabin, 0.58, 1.5);
  truckConsole(cabin);
  mirrorHousing(cabin);
  const gear = new Builder(plain);
  gearLever(gear);
  yield;
  const [doors, panels, handles] = [{}, {}, {}] as [TruckLook['doors'], TruckLook['panels'], TruckLook['handles']];
  const keys = {} as TruckLook['keys'];
  for (const place of ['front', 'rear'] as const) {
    const right = new Builder(onSheet(PLAIN));
    door(right, place === 'front');
    doors[`${place}_right`] = right;
    doors[`${place}_left`] = new Builder(onSheet(PLAIN)).join(right, undefined, undefined, true);
    for (const side of ['right', 'left'] as const) {
      const name = `${place}_${side}` as const;
      const size = panelSize(name);
      const moving = { look: new Builder(plain), spans: new Map<string, [number, number]>() };
      const [panel, handle] = [new Builder(plain), new Builder(plain)];
      doorPanel(panel, size, name, moving);
      doorHandle(handle, handlePlace(size).long);
      if (side === 'left') {
        panels[name] = new Builder(plain).join(panel, undefined, undefined, true);
        handles[name] = new Builder(plain).join(handle, undefined, undefined, true);
        moving.look = new Builder(plain).join(moving.look, undefined, undefined, true);
      } else {
        panels[name] = panel;
        handles[name] = handle;
      }
      keys[name] = moving;
      yield;
    }
  }
  const nubs = {} as TruckLook['nubs'];
  for (const name of Object.keys(panels) as DoorName[]) nubs[name] = drawLockNub(panels[name], name);
  const { wheel, pad } = steering(onSheet(PLAIN), STEERING);
  return { keys, nubs, horn: pad, body, bodySections, glass, housings, covers, signals: drawSignals(), hood: hood(), tailgate: gate, tailgateHandle: flap, steering: wheel, doors, cabin, gear, panels, handles };
}
