import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { addSeats } from './parkedSeats';
import { SHEET } from '../objects/truckSheet';
import { addCabinContents } from './cabinStorage';
import { CONSOLE_HANDLE, CONSOLE_HINGE, CONSOLE_MOUTH, DECK } from './console';
import { Box3, BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, MultiplyBlending, type Object3D, Vector3 } from 'three';
import type { Area, V3 } from '../engine/area';
import type { Weather } from '../engine/bake';
import { DASH_UP, GLOVE_HANDLE, GLOVE_HINGE, GLOVE_MOUTH, volumeFace } from './dashboard';
import { addDoorControls } from './doorControls';
import { handlePlace } from './doorPanel';
import { addTailgate } from './tailgate';
import { rearMirror } from './rearMirror';
import { INSIDE } from '../objects/truckInside';
import { Speedometer } from './speedometer';
import { TruckScreen } from './screen';
import { addHazards, signalPaint } from './hazards';
import { LOGO } from './showLogo';
import { mirror } from '../engine/mirror';
import { litPaint, type Daylight } from '../engine/paint';
import type { Hinge, Mechanism } from '../engine/parts/mechanism';
import { objectPaint } from '../objects/sheet';
import { drawToolbox, drawToolboxLid, TOOLBOX } from '../objects/toolbox';
import { BED, HOOD, REAR_WHEEL } from './shape';
import { BED_WELL } from './bed';
import { type DoorName, doorPlace, drawMirror, MIRROR, panelSize } from './doors';
import { PANEL_TILT } from './cab';
import { DOORS, pivotOf, prepareParts, type Parts, type TruckParts } from './geometry';
import { addHorn } from './horn';
import { addLockNub } from './doorLocks';

export const RED = 0x9f1a1f;

/** Light that was worked out for one place. Without it the lights of the area do the work. */
export interface Outdoors { daylight: Daylight; sun: V3; weather: Weather; detailsWithin?: number }

await MeshoptSimplifier.ready;

const roadDetails = new WeakMap<BufferGeometry, BufferGeometry>();

/** Bake a lighter version once when the road truck is built. Keep the original panels and controls for use outside the cab. */
function seatedGeometry(geometry: BufferGeometry) {
  const known = roadDetails.get(geometry);
  if (known) return known;
  const index = geometry.index;
  if (!index || index.count < 350 || !MeshoptSimplifier.supported) return geometry;
  const { position, uv, normal } = geometry.attributes;
  if (!uv || !normal) return geometry;
  const attributes = new Float32Array(position.count * 5);
  for (let i = 0; i < position.count; i++) {
    attributes[i * 5] = uv.getX(i);
    attributes[i * 5 + 1] = uv.getY(i);
    attributes[i * 5 + 2] = normal.getX(i);
    attributes[i * 5 + 3] = normal.getY(i);
    attributes[i * 5 + 4] = normal.getZ(i);
  }
  const [indices] = MeshoptSimplifier.simplifyWithAttributes(
    Uint32Array.from(index.array), position.array as Float32Array, 3, attributes, 5,
    [0.06, 0.06, 0.003, 0.003, 0.003], null, Math.floor(index.count * 0.18 / 3) * 3, 0.028, ['Permissive', 'Prune'],
  );
  const light = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) light.setAttribute(name, attribute);
  light.setIndex(new BufferAttribute(indices, 1));
  roadDetails.set(geometry, light);
  return light;
}

export function trimDrivingCab(area: Area, truck: Object3D, simplify: () => boolean) {
  const details: { mesh: Mesh; close: BufferGeometry; seated: BufferGeometry }[] = [];
  truck.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const close = object.geometry;
    const seated = seatedGeometry(close);
    if (close !== seated) details.push({ mesh: object, close, seated });
  });
  area.rooms.onDraw(truck, () => {
    if (simplify()) for (const { mesh, seated } of details) mesh.geometry = seated;
  }, () => {
    for (const { mesh, close } of details) mesh.geometry = close;
  });
}

function finish<T>(steps: Generator<undefined, T>): T {
  for (;;) {
    const part = steps.next();
    if (part.done) return part.value;
  }
}

/**
 * Wally's pickup, the same one everywhere. In its own terms it looks north: the hood is at the north end and the bed at
 * the south end. Its four doors and its tailgate open. Returns the hood, which whoever opens it hangs on its hinge.
 * `hazards` is whether its hazard lights are on already; the button on the dashboard turns them on and off.
 */
export function truckBody(area: Area, truck: Object3D, place?: Outdoors, hazards = false, mayUnlock: (name: DoorName) => boolean = () => true, movingWheels = false, stocked = true): Mesh {
  return finish(truckBodySteps(area, truck, place, hazards, mayUnlock, movingWheels, stocked));
}

function* truckBodySteps(area: Area, truck: Object3D, place?: Outdoors, hazards = false, mayUnlock: (name: DoorName) => boolean = () => true, movingWheels = false, stocked = true, baked?: TruckParts) {
  area.truckCab = truck;
  const made = baked ?? (yield* prepareParts(place, area.id === 'roadside', movingWheels));
  yield;
  const paint = place ? place.daylight.paint({ map: SHEET, gloss: true }) : litPaint(SHEET, 0.7);
  const pane = place ? place.daylight.paint({ map: SHEET, gloss: true, transparent: true, opacity: 0.92 }) : litPaint(SHEET, 0.7);
  Object.assign(pane, { transparent: true, opacity: 0.92 });
  const leather = place ? place.daylight.paint({ map: INSIDE, gloss: true }) : litPaint(INSIDE, 0.4);
  // Coloured glass: the silver bowls and the bulbs of the lamps are seen through it.
  const tinted = new MeshBasicMaterial({ vertexColors: true, blending: MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false });
  const print = place ? place.daylight.paint({ map: LOGO, gloss: true, alphaTest: 0.5 }) : litPaint(LOGO, 0.4);
  Object.assign(print, { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const lit = signalPaint();
  const signals = [new Mesh(made.corners, lit)];
  const rooms = area.rooms;
  const cab = rooms.add([-0.87, 0.55, -1.43], [0.87, 1.8, 0.92], truck, 15);
  // The windshield rakes back. A rectangle with both ends included is conservative at grazing angles.
  rooms.portal(cab, rooms.outside, [-0.88, 1.2, -1.1], [0.88, 1.73, -1.1], truck);
  rooms.portal(cab, rooms.outside, [-0.81, 1.2, 0.87], [0.81, 1.71, 0.87], truck);
  const steering = new Mesh(made.steering, paint);
  steering.name = 'steering'; // an area where the player drives hangs it on something that turns
  const body = new Mesh(made.body, paint);
  const cabin = new Mesh(made.cabin, leather);
  body.name = 'truck_finish';
  cabin.name = 'truck_cabin_finish';
  const glass = new Mesh(made.glass, pane);
  glass.name = 'truck_glass';
  truck.add(steering, body, glass, new Mesh(made.covers, tinted), signals[0], cabin);
  for (const section of made.bodySections) {
    const mesh = new Mesh(section, paint);
    mesh.name = 'truck_finish';
    truck.add(mesh);
    section.computeBoundingBox();
    const bounds = new Box3();
    rooms.onDraw(mesh, () => {
      if (!rooms.inView(bounds.copy(section.boundingBox!).applyMatrix4(mesh.matrixWorld))) rooms.suppress(mesh);
    });
  }
  if (made.distantBody && place?.detailsWithin) {
    const distant = made.distantBody;
    const reach = place.detailsWithin ** 2;
    const near = truck.getWorldPosition(steering.position.clone());
    area.onUpdate(() => {
      truck.getWorldPosition(near);
      const close = area.game.player.head().distanceToSquared(near) < reach;
      body.geometry = close ? made.body : distant;
      cabin.visible = close;
    });
  }
  addHorn(area, truck, steering, new Mesh(made.horn, paint));
  const gear = new Mesh(made.gear, leather);
  gear.name = 'gear_lever'; // not where the player drives
  truck.add(gear);
  rooms.track(steering, cab, true);
  rooms.track(gear, cab, true);
  area.surface = 'metal';
  const block = (box: V3, at: V3) => area.block({ parent: truck, box, at });
  // Engine bay: a tub, open at the top. Then the cab.
  block([1.7, 0.3, 1.15], [0, 0.6, -1.98]);
  for (const side of [-0.81, 0.81]) block([0.12, 0.42, 1.1], [side, 0.95, -1.93]);
  block([1.5, 0.45, 0.12], [0, 0.88, -2.52]);
  // Floor, console, dashboard, back wall and seats.
  block([1.72, 0.2, 2.32], [0, 0.54, -0.25]);
  for (const part of addCabinStorage(area, truck, made, leather, paint)) rooms.track(part, cab, true);
  if (stocked) addCabinContents(area, truck);
  block([1.7, 0.56, 0.06], [0, 0.92, 0.91]);
  for (const x of [-0.42, 0.42]) for (const [z, wide] of [[-0.3, 0.52], [0.58, 0.66]]) {
    block([wide, 0.2, 0.46], [x, 0.74, z - 0.1]);
    area.block({ parent: truck, box: [wide, 0.56, 0.14], at: [x, 1.07, z + 0.17], turn: [10, 0, 0] });
  }
  yield;
  for (const side of [-0.79, 0.79]) {
    block([0.07, 0.55, 0.12], [side, 1.42, -0.05]);
    block([0.07, 0.55, 0.3], [side, 1.42, 0.75]);
    block([0.07, 0.55, 0.12], [side, 1.42, -0.95]);
  }
  block([1.42, 0.06, 1.55], [0, 1.72, 0.03]);
  block([1.6, 0.5, 0.06], [0, 1.45, 0.86]);
  const doors = new Map<DoorName, Hinge>();
  const mirrors = new Map<DoorName, ReturnType<typeof mirror>>();
  let controls: ReturnType<typeof addDoorControls>;
  for (const name of DOORS) {
    const { hinge, handle, long, side } = doorPlace(name);
    const door = area.hinge({
      name: `truck_door_${name}`, parent: truck, at: hinge, axis: 'y', degrees: side * 65, handle, outward: [side, 0, 0], ghost: 'open',
      sounds: { start: 'door_open', close: 'door_shut' },
    });
    doors.set(name, door);
    const x = side * 0.8;
    const front = name.startsWith('front');
    rooms.portal(cab, rooms.outside, [x, 1.17, front ? -1.26 : -0.04], [x, 1.69, front ? -0.04 : 0.91], truck);
    rooms.portal(cab, rooms.outside, [x, 0.58, hinge[2]], [x, 1.69, hinge[2] + long], truck, () => door.value > 0);
    const panel = new Mesh(made[`panel_${name}`].clone(), leather);
    panel.name = `door_panel_${name}`;
    const skin = new Mesh(made[name], paint);
    skin.name = 'truck_finish';
    door.part.add(skin, panel);
    addLockNub(area, door, panel, name, made.nubs[name], () => mayUnlock(name));
    const pivot = pivotOf(name);
    const { long: grip } = handlePlace(panelSize(name));
    const latch = area.latch({
      name: `inner_handle_${name}`, parent: door.part, at: pivot.map((n, i) => n - hinge[i]) as V3, axis: 'y', degrees: side * -15, pull: [side * -0.045, 0, 0],
      door, unlock: () => { if (mayUnlock(name)) controls.unlock(); },
    });
    latch.part.add(new Mesh(made[`handle_${name}`], leather));
    area.block({ parent: latch.part, box: [0.04, 0.06, grip], at: [side * -0.008, 0, grip / 2 - 0.014] });
    area.block({ parent: door.part, box: [0.1, 0.63, long - 0.02], at: [side * -0.055, 0.88, long / 2] });
    if (front) {
      const addTrigger = (inside: boolean) => {
        const parent = inside ? latch.part : door.part;
        const target = area.group(inside ? [0, 0, grip / 2] : handle, 0, parent);
        const mayOpen = () => door.value < 0.05 && !door.opening && mayUnlock(name) && (inside || !door.locked);
        area.selectable({
          name: `open_${inside ? 'inner' : 'outer'}_${name}`, object: target, range: 1.8, label: 'Open door',
          aimed: (from, way) => {
            if ((truck.worldToLocal(from.clone()).x * side < 0.81) !== inside) return null;
            const gap = target.getWorldPosition(new Vector3()).sub(from);
            const distance = gap.dot(way);
            return distance > 0 && gap.addScaledVector(way, -distance).length() < 0.115 ? distance : null;
          },
          enabled: mayOpen, action: () => { if (mayOpen()) (inside ? latch : door).click(); },
        });
      };
      addTrigger(true);
      addTrigger(false);
      const glass = mirror(area, drawMirror(side).build(), side > 0 ? 0 : 0.2, side > 0 ? -0.32 : 0.14);
      glass.name = `side_mirror_${name}`;
      mirrors.set(name, glass);
      glass.position.set(side * MIRROR[0] - hinge[0], MIRROR[1] - hinge[1], MIRROR[2] - hinge[2]);
      const lamp = new Mesh(side > 0 ? made.signal_right : made.signal_left, lit);
      signals.push(lamp);
      door.part.add(glass, lamp, new Mesh(made[side > 0 ? 'logo_front_right' : 'logo_front_left'], print));
    }
    yield;
  }
  controls = addDoorControls(area, truck, doors, mirrors, made.switches, leather, mayUnlock);
  const gate = new Mesh(made.tailgate, paint);
  gate.name = 'truck_finish';
  gate.add(new Mesh(made.logo_tailgate, print));
  addTailgate(area, truck, gate, new Mesh(made.tailgate_handle, paint));
  const panel = area.group([0, 1 + DASH_UP, -0.939], 0, truck);
  panel.rotation.x = PANEL_TILT * Math.PI / 180;
  const screen = new TruckScreen(area.id === 'roadside' || area.id === 'lake-road' ? 'fields' : 'shore');
  panel.add(screen);
  area.register('truck_screen', screen);
  const speedometer = new Speedometer();
  panel.add(speedometer);
  area.register('speedometer', speedometer);
  const index = new Mesh(volumeFace(), new MeshBasicMaterial({ vertexColors: true }));
  index.name = 'volume_face';
  index.position.set(-0.03, -0.103, 0.01);
  panel.add(index);
  rooms.track(panel, cab, true);
  rearMirror(area, truck, place?.daylight);
  addHazards(area, truck, signals, hazards);
  area.surface = 'earth';
  const hood = new Mesh(made.hood, paint);
  hood.name = 'truck_finish';
  hood.add(new Mesh(made.logo_hood, print));
  return hood;
}

function addCabinStorage(area: Area, truck: Object3D, made: Parts, leather: Mesh['material'], paint: Mesh['material']) {
  const block = (box: V3, at: V3) => area.block({ parent: truck, box, at });
  const { front, rear, top, floor, half } = CONSOLE_MOUTH;
  const length = rear - front, middle = (rear + front) / 2;
  block([0.24, DECK - 0.64, 0.765], [0, (DECK + 0.64) / 2, -0.7085]);
  block([0.24, 0.23, 0.139], [0, 0.755, 0.0055]);
  block([0.24, floor - 0.64, length], [0, (floor + 0.64) / 2, middle]);
  for (const side of [-1, 1]) {
    block([0.014, top - floor, length], [side * (half + 0.007), (top + floor) / 2, middle]);
  }
  block([0.202, 0.008, 0.119], [0, 0.803, -0.263]);
  for (const side of [-1, 1]) {
    block([0.005, 0.020, 0.119], [side * 0.1, 0.817, -0.263]);
    block([0.202, 0.019, 0.005], [0, 0.816, -0.263 + side * 0.057]);
  }
  const lid = area.hinge({
    name: 'console_lid', parent: truck, at: CONSOLE_HINGE, axis: 'x', degrees: 95,
    handle: CONSOLE_HANDLE, sounds: { start: 'latch', open: 'lid', close: 'latch' },
  });
  lid.part.add(new Mesh(made.console_lid, leather));
  area.block({ parent: lid.part, box: [0.246, 0.094, 0.259], at: [0, 0.048, -0.133] });

  const glove = GLOVE_MOUTH;
  const wide = glove.right - glove.left, high = glove.top - glove.floor;
  const x = (glove.left + glove.right) / 2, y = (glove.floor + glove.top) / 2;
  block([glove.left + 0.8, 0.42 + DASH_UP, 0.24], [(glove.left - 0.8) / 2, 0.9 + DASH_UP / 2, -1.14]);
  block([0.8 - glove.right, 0.42 + DASH_UP, 0.24], [(0.8 + glove.right) / 2, 0.9 + DASH_UP / 2, -1.14]);
  block([wide, 0.062, 0.24], [x, glove.floor - 0.031, -1.067]);
  block([wide, 0.136, 0.24], [x, glove.top + 0.068, -1.067]);
  block([wide, high, 0.118], [x, y, glove.back - 0.059]);
  for (const side of [glove.left - 0.007, glove.right + 0.007]) {
    block([0.014, high, glove.front - glove.back], [side, y, (glove.front + glove.back) / 2]);
  }
  const door = area.hinge({
    name: 'glove_box', parent: truck, at: GLOVE_HINGE, axis: 'x', degrees: 60,
    handle: GLOVE_HANDLE, outward: [0, 0, 1], sounds: { start: 'drawer_open', close: 'drawer_shut' },
  });
  door.part.add(new Mesh(made.glove_box, paint));
  area.block({ parent: door.part, box: [0.518, 0.149, 0.026], at: [0, 0.079, -0.029], turn: [PANEL_TILT, 0, 0] });
  area.block({ parent: door.part, box: [0.477, 0.008, 0.015], at: [0, 0.113, -0.056], turn: [PANEL_TILT, 0, 0] });
  return [lid.part, door.part];
}

/** Where the toolbox stands in the bed, well behind the wheels. */
export const TOOLBOX_AT: V3 = [0.28, 0, 0.58];

/** The bed of the parked truck, with the toolbox. What is put in here goes along to the next area. */
export function pickupBed(area: Area, truck: Object3D): Mechanism {
  const bed = area.group(BED, 0, truck);
  const block = (box: V3, at: V3) => area.block({ parent: bed, box, at });
  area.surface = 'metal';
  block([1.76, 0.12, 1.72], [0, -0.06, 0]);
  for (const side of [-0.84, 0.84]) block([0.13, 0.5, 1.7], [side, 0.25, 0]);
  block([1.76, 0.5, 0.06], [0, 0.25, -0.84]);
  const { inner, outer, height, length } = BED_WELL;
  for (const s of [-1, 1]) {
    block([outer - inner, height, length], [s * (inner + outer) / 2, height / 2, REAR_WHEEL - BED[2]]);
  }
  area.surface = 'earth';
  return toolbox(area, bed);
}

/** The black toolbox with red corners, at the end of the bed. Its latches look at whoever stands behind the lowered tailgate. */
function toolbox(area: Area, bed: Object3D) {
  const { deep, low, lid: thick, long } = TOOLBOX;
  const box = area.group(TOOLBOX_AT, -90, bed);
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

/** The truck, parked with the hood shut, with everything the player left in its bed. Its south end is the bed. `cold` is when it has stood there for a while. */
export function parkTruck(area: Area, at: V3, turn = 0, place?: Outdoors, cold = false, moving = false) {
  return finish(parkTruckSteps(area, at, turn, place, cold, moving));
}

export function* parkTruckSteps(area: Area, at: V3, turn = 0, place?: Outdoors, cold = false, moving = false, baked?: TruckParts) {
  const truck = area.group(at, turn);
  if (moving) area.mover(truck);
  const hood = yield* truckBodySteps(area, truck, place, false, undefined, false, !moving, baked);
  hood.position.set(...HOOD);
  truck.add(hood);
  area.block({ parent: truck, box: [1.5, 0.05, 1.15], at: [0, 1.18, -1.98] });
  pickupBed(area, truck);
  yield;
  addSeats(area, truck);
  if (!cold) void area.wait(0.4).then(() => area.sound.play('engine', truck, 0.8)); // it has only just stopped
  return truck;
}
