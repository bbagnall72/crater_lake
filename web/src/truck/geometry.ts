import { Color, type BufferGeometry, type Vector3 } from 'three';
import type { V3 } from '../engine/area';
import { Baker, type Weather } from '../engine/bake';
import { Builder } from '../engine/build';
import { plain } from '../objects/truckInside';
import { CONSOLE_HINGE, consoleLid } from './console';
import { GLOVE_HINGE } from './dashboard';
import type { SwitchLook } from './doorControls';
import { handlePlace } from './doorPanel';
import { drawLogos } from './showLogo';
import { GATE, GATE_HANDLE } from './bed';
import { HOOD, truckBlocks } from './shape';
import { type DoorName, doorPlace, panelSize } from './doors';
import { drawGloveDoor } from './cab';
import { drawTruck, drawTruckShell } from './look';
import type { Outdoors } from './index';

type LogoPlace = keyof ReturnType<typeof drawLogos>;
export type Parts = Record<'body' | 'glass' | 'covers' | 'corners' | 'signal_right' | 'signal_left' | 'hood' | 'tailgate' | 'tailgate_handle' | 'steering' | 'horn' | 'cabin' | 'gear' | 'console_lid' | 'glove_box' | DoorName | `logo_${LogoPlace}` | `${'panel' | 'handle'}_${DoorName}`, BufferGeometry>;
export const DOORS: DoorName[] = ['front_left', 'front_right', 'rear_left', 'rear_right'];
export type TruckParts = Parts & { nubs: Record<DoorName, number>; switches: Record<DoorName, SwitchLook>; bodySections: BufferGeometry[]; distantBody?: BufferGeometry };

const drawn = new Map<string, TruckParts>(); // drawing takes a moment, so it is done once

/** The line that the inner handle of a door turns about, on the truck. */
export function pivotOf(name: DoorName): V3 {
  const [x, y, z] = handlePlace(panelSize(name)).pivot;
  return [doorPlace(name).side * x, y, z];
}

export function* prepareParts(place: Omit<Outdoors, 'daylight'> | undefined, movingRelease: boolean, movingWheels: boolean): Generator<undefined, TruckParts> {
  const key = (place ? place.sun.join() : 'lit') + (movingRelease ? '/release' : '') + (place?.detailsWithin ? '/distance' : '') + (movingWheels ? '/wheels' : '');
  let made = drawn.get(key);
  if (!made) {
    const look = yield* drawTruck(movingRelease, movingWheels);
    const baker = new Baker(place?.sun ?? [0, 1, 0], place?.weather ?? ({} as Weather));
    truckBlocks((size, at) => baker.block(size, at));
    baker.block([8, 0.1, 9], [0, -0.05, 0]);
    const inside = new Color(0.19, 0.18, 0.165); // light that is thrown about under the roof and the hood
    const light = place ? (at: Vector3, normal: Vector3) => baker.light(at, normal).add(inside) : (at: Vector3, normal: Vector3) => 0.25 + 0.75 * baker.open(at, normal);
    function* shade(builder: Builder) {
      for (let from = 0; from < builder.corners; from += 128) {
        builder.shade(light, from, Math.min(from + 128, builder.corners));
        yield;
      }
      return builder;
    }
    yield* shade(look.body);
    look.glass.shade(() => 1);
    // The lamps are thinner than what the light is worked out for, so they get the light of the paint round them.
    look.housings.shade((at, normal) => 0.75 + 0.35 * Math.max(0, normal.y) + 0.2 * Math.abs(normal.z));
    look.body.join(look.housings);
    const move = (b: Builder, [x, y, z]: V3, s: 1 | -1) => { const { positions } = b; for (let i = 0; i < positions.length; i += 3) { positions[i] += s * x; positions[i + 1] += s * y; positions[i + 2] += s * z; } return b; };
    // The hood is measured from its hinge line, so it is moved to its place for the light, and back. The doors have to go to theirs.
    move(look.hood, HOOD, 1);
    yield* shade(look.hood);
    move(look.hood, HOOD, -1);
    move((yield* shade(look.tailgate)), GATE, -1);
    move((yield* shade(look.tailgateHandle)), GATE_HANDLE, -1);
    yield* shade(look.steering);
    yield* shade(look.horn);
    yield* shade(look.cabin);
    yield* shade(look.gear);
    const lid = new Builder(plain);
    consoleLid(lid);
    const glove = drawGloveDoor();
    for (const name of DOORS) move((yield* shade(look.doors[name])), doorPlace(name).hinge, -1);
    move(look.signals.front_right, doorPlace('front_right').hinge, -1);
    move(look.signals.front_left, doorPlace('front_left').hinge, -1);
    made = { nubs: look.nubs, bodySections: [], switches: {} as TruckParts["switches"] } as unknown as TruckParts;
    const fixed = {
      body: look.body, glass: look.glass, covers: look.covers, hood: look.hood,
      tailgate: look.tailgate, tailgate_handle: look.tailgateHandle, steering: look.steering, horn: look.horn,
      cabin: look.cabin, gear: look.gear, corners: look.signals.corners,
      signal_right: look.signals.front_right, signal_left: look.signals.front_left,
      console_lid: move((yield* shade(lid)), CONSOLE_HINGE, -1),
      glove_box: move((yield* shade(glove)), GLOVE_HINGE, -1),
    } as const;
    for (const name of Object.keys(fixed) as (keyof typeof fixed)[]) {
      made[name] = fixed[name].build();
      yield;
    }
    for (const section of look.bodySections) {
      made.bodySections.push((yield* shade(section)).build());
      yield;
    }
    if (place?.detailsWithin) {
      const { body, housings } = drawTruckShell(true);
      housings.shade((_, normal) => 0.75 + 0.35 * Math.max(0, normal.y) + 0.2 * Math.abs(normal.z));
      made.distantBody = (yield* shade(body)).join(housings).build();
    }
    for (const name of DOORS) {
      const { look: caps, spans } = look.keys[name];
      made.switches[name] = { geometry: move((yield* shade(caps)), doorPlace(name).hinge, -1).build(), spans };
      made[name] = look.doors[name].build();
      made[`panel_${name}`] = move((yield* shade(look.panels[name])), doorPlace(name).hinge, -1).build();
      // The handle is measured from its pivot.
      const pivot = pivotOf(name);
      move(look.handles[name], pivot, 1);
      made[`handle_${name}`] = move((yield* shade(look.handles[name])), pivot, -1).build();
    }
    const logos = drawLogos();
    for (const name of ['front_left', 'front_right'] as const) made[`logo_${name}`] = move((yield* shade(logos[name])), doorPlace(name).hinge, -1).build();
    made.logo_tailgate = move((yield* shade(logos.tailgate)), GATE, -1).build();
    made.logo_hood = move((yield* shade(move(logos.hood, HOOD, 1))), HOOD, -1).build();
    drawn.set(key, made);
  }
  return made;
}


