import { Color, Mesh, type BufferGeometry, type Object3D, type Vector3 } from 'three';
import sheet from './art/sheet.webp?url';
import { loadPictures } from './engine/art';
import type { Area, V3 } from './engine/area';
import { Baker, type Weather } from './engine/bake';
import { litPaint, type Daylight } from './engine/paint';
import type { Mechanism } from './engine/parts/mechanism';
import { objectPaint } from './objects/sheet';
import { drawToolbox, drawToolboxLid, TOOLBOX } from './objects/toolbox';
import { BED, drawTruck, HOOD, truckBlocks } from './truckLook';

export const RED = 0x9f1a1f;
export const DARK = 0x2f3032;

/** Lamps, plates and plain metal: see truckLook.ts. */
export const { sheet: SHEET } = await loadPictures({ sheet });

/** Light that was worked out for one place. Without it the lights of the area do the work. */
export interface Outdoors { daylight: Daylight; sun: V3; weather: Weather }

type Parts = Record<'body' | 'glass' | 'hood', BufferGeometry>;
const drawn = new Map<string, Parts>(); // drawing takes a moment, so it is done once

function parts(place?: Outdoors): Parts {
  const key = place ? place.sun.join() : 'lit';
  let made = drawn.get(key);
  if (!made) {
    const look = drawTruck();
    const baker = new Baker(place?.sun ?? [0, 1, 0], place?.weather ?? ({} as Weather));
    truckBlocks((size, at) => baker.block(size, at));
    baker.block([8, 0.1, 9], [0, -0.05, 0]);
    const inside = new Color(0.19, 0.18, 0.165); // light that is thrown about under the roof and the hood
    const light = place ? (at: Vector3, normal: Vector3) => baker.light(at, normal).add(inside) : (at: Vector3, normal: Vector3) => 0.25 + 0.75 * baker.open(at, normal);
    look.body.shade(light);
    look.glass.shade(() => 1);
    // The hood is measured from its hinge line, so it is moved there and back.
    for (const s of [1, -1]) {
      for (let i = 0; i < look.hood.positions.length; i++) look.hood.positions[i] += s * HOOD[i % 3];
      if (s > 0) look.hood.shade(light);
    }
    made = { body: look.body.build(), glass: look.glass.build(), hood: look.hood.build() };
    drawn.set(key, made);
  }
  return made;
}

/**
 * Wally's pickup, the same one everywhere. In its own terms it looks north: the hood is at the north end and the bed at
 * the south end. Returns the hood, which whoever opens it hangs on its hinge.
 */
export function truckBody(area: Area, truck: Object3D, place?: Outdoors): Mesh {
  const { body, glass, hood } = parts(place);
  const paint = place ? place.daylight.paint({ map: SHEET, gloss: true }) : litPaint(SHEET, 0.7);
  const pane = place ? place.daylight.paint({ map: SHEET, gloss: true, transparent: true, opacity: 0.92 }) : litPaint(SHEET, 0.7);
  Object.assign(pane, { transparent: true, opacity: 0.92 });
  truck.add(new Mesh(body, paint), new Mesh(glass, pane));
  const block = (box: V3, at: V3) => area.block({ parent: truck, box, at });
  // Engine bay: a tub, open at the top. Then the cab.
  block([1.7, 0.3, 1.15], [0, 0.6, -1.98]);
  for (const side of [-0.81, 0.81]) block([0.12, 0.42, 1.1], [side, 0.95, -1.93]);
  block([1.5, 0.45, 0.12], [0, 0.88, -2.52]);
  block([1.76, 0.6, 2.32], [0, 0.72, -0.25]);
  for (const side of [-0.79, 0.79]) {
    block([0.07, 0.55, 0.12], [side, 1.42, -0.05]);
    block([0.07, 0.55, 0.3], [side, 1.42, 0.75]);
    block([0.07, 0.55, 0.12], [side, 1.42, -0.95]);
  }
  block([1.42, 0.06, 1.55], [0, 1.72, 0.03]);
  block([1.6, 0.5, 0.06], [0, 1.45, 0.86]);
  return new Mesh(hood, paint);
}

/** The bed of the parked truck, with the toolbox. What is put in here goes along to the next area. */
export function pickupBed(area: Area, truck: Object3D): Mechanism {
  const bed = area.group(BED, 0, truck);
  const block = (box: V3, at: V3) => area.block({ parent: bed, box, at });
  block([1.76, 0.12, 1.72], [0, -0.06, 0]);
  for (const side of [-0.84, 0.84]) block([0.13, 0.5, 1.7], [side, 0.25, 0]);
  block([1.76, 0.5, 0.1], [0, 0.25, 0.83]);
  block([1.76, 0.5, 0.06], [0, 0.25, -0.84]);
  return toolbox(area, bed);
}

/** A plain bed, for a truck that is only seen from the driver's seat. `at` is the middle of its floor. */
export function truckBed(area: Area, truck: Object3D, at: V3): Mechanism {
  const bed = area.group(at, 0, truck);
  const solid = (box: V3, place: V3, color = RED) => area.solid({ parent: bed, box, at: place, color });
  solid([1.7, 0.1, 2], [0, -0.05, 0], DARK);
  for (const side of [-0.81, 0.81]) solid([0.08, 0.4, 2], [side, 0.13, 0]);
  solid([1.7, 0.4, 0.08], [0, 0.13, 0.96]);
  return toolbox(area, bed);
}

/** The black toolbox with red corners. Its latches look east, to whoever stands beside the truck, and the lid opens westward. */
function toolbox(area: Area, bed: Object3D) {
  const { deep, low, lid: thick, long } = TOOLBOX;
  const box = area.group([0.5, 0, -0.3], 0, bed);
  const paint = objectPaint(0.4);
  box.add(new Mesh(drawToolbox().build(), paint));
  for (const side of [-1, 1]) {
    area.block({ parent: box, box: [0.02, low, long], at: [side * (deep / 2 - 0.01), low / 2, 0] });
    area.block({ parent: box, box: [deep, low, 0.02], at: [0, low / 2, side * (long / 2 - 0.01)] });
  }
  const lid = area.hinge({ name: 'toolbox', parent: box, at: [-deep / 2, low, 0], axis: 'z', degrees: 100 });
  lid.part.add(new Mesh(drawToolboxLid().build(), paint));
  area.block({ parent: lid.part, box: [deep, thick, long], at: [deep / 2, thick / 2 + 0.002, 0] });
  area.truck = bed;
  return lid;
}

/** The truck, parked with the hood shut, with everything the player left in its bed. Its south end is the bed. */
export function parkTruck(area: Area, at: V3, turn = 0) {
  const truck = area.group(at, turn);
  const hood = truckBody(area, truck);
  hood.position.set(...HOOD);
  truck.add(hood);
  area.block({ parent: truck, box: [1.5, 0.05, 1.15], at: [0, 1.18, -1.98] });
  pickupBed(area, truck);
  void area.wait(0.4).then(() => area.sound.play('engine', truck, 0.8)); // it has only just stopped
  return truck;
}
