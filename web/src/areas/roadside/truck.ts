import { Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { METAL, type Prop } from '../../engine/physics';
import type { Hinge, Screw, Socket } from '../../engine/parts';
import { draw, OBJECTS, objectPaint, spot } from '../../objects/sheet';
import { drawPlug } from '../../objects/tools';
import { drawHoodLever, drawHoodPlate, drawPhone, HOOD_HINGE, PHONE, WASHER_CAP } from '../../objects/truckParts';
import { pickupBed, truckBody, type Outdoors } from '../../truck';
import { BED, HOOD, HOOD_GRIP } from '../../truckLook';
import { DIPSTICK, drawEngine, RADIATOR, WASHER } from './engine';
import { addSteam } from './steam';

const ENGINE_TOP = 0.94;
/** Where the plate of the red hood lever touches the grille. */
const LEVER: V3 = [0.24, 1.05, -2.638];
/** Which of the four plug holes is the bad one. */
const BAD = 1;
/** Two pulls with the wrench, about two twists by hand, and it runs out by itself. Brian found the real 7.5 turns far too many. */
export const PLUG_THREAD = { turns: 2, stiff: 0.4, tighten: 0.25, tool: 'wrench', rise: 0.02 };

export interface Truck {
  hood: Hinge;
  plugHole: Socket;
  thread: Screw;
}

/** Wally's pickup. It looks north; the hood is at the north end and the bed at the south end. */
export function buildTruck(area: Area, at: V3, oldPlug: Prop, place: Outdoors): Truck {
  const truck = area.group(at);
  const hoodLook = truckBody(area, truck, place, true);
  area.block({ parent: truck, box: [0.62, 0.16, 0.88], at: [0.02, ENGINE_TOP - 0.08, -1.96] });
  const plugs = [0, 1, 2, 3].map((i): V3 => [0.18, ENGINE_TOP + 0.05, -2.26 + i * 0.2]);
  const engine = drawEngine(truck, place.daylight, ENGINE_TOP, plugs);
  pickupBed(area, truck);
  area.item('wrench', [at[0] + 0.5, 0.782, at[2] + BED[2] - 0.32], [0, 8, 0]);

  let seen = false;
  const hood = area.hinge({
    name: 'hood', parent: truck, at: HOOD, axis: 'x', degrees: 62, locked: true, heavy: 0.35,
    sounds: { close: 'hood_shut' },
    onLocked: () => area.remark('hood_latched'),
    onOpen: () => {
      if (seen) return;
      seen = true;
      area.note('loosen_plug', 'One spark plug is cracked. Get it out with the wrench from the toolbox.');
      void area.say('engine');
    },
  });
  hood.part.add(hoodLook);
  // The grip is a small thing high up, so the hand need not hit it exactly.
  area.block({ parent: hood.part, box: [0.24, 0.07, 0.07], at: [HOOD_GRIP[0], HOOD_GRIP[1] + 0.02, HOOD_GRIP[2]] });
  let pops = false;
  area.onUpdate(() => {
    // Shut again, the latch holds it.
    if (hood.value > 0.05) pops = false;
    else if (!pops && !hood.held && hood.value < 0.002) hood.locked = true;
  });
  area.block({ parent: hood.part, box: [1.44, 0.04, 1.12], at: [0, -0.035, -0.6], turn: [5, 0, 0] });
  const latch = area.hinge({
    name: 'hood_latch', parent: truck, at: [LEVER[0], LEVER[1], LEVER[2] - HOOD_HINGE], axis: 'x', degrees: 40, returns: true,
    // A short pull toward you. The latch clicks, and then the hood jumps up a hand's breadth.
    pull: [0, 0, -0.055], sounds: {},
    onOpen: () => {
      if (!hood.locked) return;
      area.sound.play('hood_open', latch.part);
      pops = true;
      void area.wait(0.3).then(() => { hood.locked = false; hood.moveTo(0.12); });
    },
  });
  const lever = new Mesh(drawHoodLever().build(), place.daylight.paint({ map: OBJECTS, gloss: true }));
  lever.rotation.y = Math.PI;
  latch.part.add(lever);
  area.block({ parent: latch.part, box: [0.055, 0.17, 0.04], at: [0, -0.08, -0.015] });
  const plate = new Mesh(drawHoodPlate().build(), lever.material);
  plate.position.set(...LEVER);
  plate.rotation.y = Math.PI;
  truck.add(plate);

  // Three good plugs and the hole for the fourth.
  const good = draw();
  plugs.forEach((plug, i) => {
    if (i === BAD) return;
    good.join(drawPlug(), plug, [0, i * 50, 0]);
  });
  engine.add(new Mesh(good.build(), objectPaint()));
  const hole = plugs[BAD];
  const plugHole = area.socket({
    name: 'plug_socket', parent: truck, at: hole, accepts: 'plug', reach: 0.18, holds: oldPlug,
    onEmpty: (prop) => {
      if (prop !== oldPlug) return;
      prop.tag = 'dead_plug';
      area.check('loosen_plug');
      void area.say('plug_out');
      area.note('find_plug', 'Find another spark plug. Try the house?');
    },
    onFill: () => area.remark('plug_seated'),
    onWrong: (prop) => { if (prop.tag === 'long_plug') area.remark('wrong_plug'); },
  });
  const thread = area.screw({
    name: 'plug_thread', socket: plugHole, ...PLUG_THREAD,
    onStiff: () => area.remark('plug_tight'),
    onLoose: () => area.remark('plug_loose'),
    onTight: () => {
      if (plugHole.prop === oldPlug) return;
      area.check('find_plug');
      void area.say('plug_in');
    },
  });

  addDipstick(area, truck);
  addRadiatorCap(area, truck);
  addWasherCap(area, truck);
  addPhone(area, at);

  addSteam(area, truck, () => area.time < 60);
  area.onUpdate(() => { engine.visible = hood.value > 0.005; });
  return { hood, plugHole, thread };
}

/** Puts something back in its place that has been let go of, once it has lain somewhere for a while. */
export function comesBack(area: Area, prop: Prop, home: Socket, seconds: number, lost: () => boolean = () => true) {
  prop.tethered = true; // it belongs to the truck, not in the backpack
  let since = 0;
  area.onUpdate((dt) => {
    since = prop.held || home.prop || !lost() ? 0 : since + dt;
    if (since > seconds) home.insert(prop);
  });
}

/** Pull it out, look at the oil on its end, and put it back. */
function addDipstick(area: Area, truck: Object3D) {
  const { player } = area.game;
  const stick = area.prop({ name: 'dipstick', tag: 'dipstick', dress: 'dipstick', cylinder: [0.018, 0.05], at: [0, 1, 0], color: 0xd8ad14, material: METAL });
  const tube = area.socket({
    name: 'dipstick_tube', parent: truck, at: [DIPSTICK[0], ENGINE_TOP + 0.062, DIPSTICK[1]], accepts: 'dipstick', reach: 0.09, holds: stick,
    onEmpty: () => area.sound.play('dipstick', stick.mesh),
    onFill: () => area.sound.play('dipstick', stick.mesh, 0.85, 0.7),
  });
  comesBack(area, stick, tube, 4);
  // Wally says something once its lower end is held up to the eyes.
  let looked = 0;
  area.onUpdate((dt) => {
    if (!stick.held || tube.prop) { looked = 0; return; }
    const end = stick.mesh.localToWorld(new Vector3(0, -0.28, 0)).sub(player.head());
    const near = end.length() < 0.75 && end.angleTo(player.camera.getWorldDirection(new Vector3())) < 0.45;
    if (looked < 0 || !near || area.game.dialogue.busy) return;
    looked += dt;
    if (looked < 0.7) return;
    looked = -1; // once each time it is pulled out
    area.remark(area.marked('oil') ? 'oil_again' : 'oil');
    area.mark('oil');
  });
}

/** Half a turn and it is off. Under it is the coolant. */
function addRadiatorCap(area: Area, truck: Object3D) {
  const cap = area.prop({ name: 'radiator_cap', tag: 'radiator_cap', dress: 'radiator_cap', cylinder: [0.042, 0.024], at: [0, 1, 0], color: 0xb4b7b9, material: METAL });
  const neck = area.socket({ name: 'radiator_neck', parent: truck, at: [RADIATOR[0], RADIATOR[1] + 0.009, RADIATOR[2]], accepts: 'radiator_cap', reach: 0.11, holds: cap });
  area.screw({
    name: 'radiator_thread', socket: neck, turns: 0.5, rise: 0.01, sounds: { turn: 'lid_turn', out: 'lid' },
    onOut: () => { if (area.marked('coolant')) return; area.mark('coolant'); area.remark('coolant'); },
  });
  // It may lie on the engine for as long as the player likes, but not get lost in the grass.
  comesBack(area, cap, neck, 5, () => cap.mesh.position.y < 0.5);
}

/** The washer bottle: blue, and full. It stands turned round, so its cap is on the other side. */
function addWasherCap(area: Area, truck: Object3D) {
  const cap = area.prop({ name: 'washer_cap', tag: 'washer_cap', dress: 'washer_cap', cylinder: [0.026, 0.012], at: [0, 1, 0], color: 0x1c1d1f });
  const neck = area.socket({
    name: 'washer_neck', parent: truck, at: [WASHER[0] - WASHER_CAP[0], WASHER[1] + WASHER_CAP[1] + 0.001, WASHER[2] - WASHER_CAP[2]], accepts: 'washer_cap', reach: 0.08, holds: cap,
  });
  area.screw({
    name: 'washer_thread', socket: neck, turns: 0.5, rise: 0.009, sounds: { turn: 'lid_turn', out: 'lid' },
    onOut: () => { if (area.marked('washer')) return; area.mark('washer'); area.remark('washer'); },
  });
  comesBack(area, cap, neck, 5, () => cap.mesh.position.y < 0.5);
}

/** One ring, and the silence after it. */
export const RING = 3.5;
const PAUSE = 1.4;

/** The phone on its stand on the dashboard. `at` is where the truck is, as seen from `parent`. */
export function phoneOnDash(area: Area, [x, y, z]: V3 = [0, 0, 0], parent?: Object3D) {
  const phone = area.group([x + 0.5, y + 1.212, z - 1.16], 0, parent);
  phone.rotation.set(-0.3, 0.6, 0, 'YXZ');
  phone.add(new Mesh(drawPhone().build(), objectPaint()));
  area.decor({ parent: phone, box: [0.05, 0.03, 0.035], at: [0, -0.078, -0.012], color: 0x17181a }); // its stand
  return phone;
}

/** Rings on the dashboard until Wally answers. It is silent while somebody speaks. */
function addPhone(area: Area, at: V3) {
  const phone = phoneOnDash(area, at);
  const glass = new PlaneGeometry(PHONE[0] - 0.003, PHONE[1] - 0.003);
  const { uv } = glass.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...spot('phone_lit', uv.getX(i), 1 - uv.getY(i)));
  const screen = new Mesh(glass, new MeshBasicMaterial({ map: OBJECTS }));
  screen.position.z = PHONE[2] / 2 + 0.001;
  phone.add(screen);
  const state = { ringing: false };
  area.register('phone_state', state);
  let next = 0;
  let hush = () => {};
  area.onUpdate(() => {
    screen.visible = state.ringing && Math.sin(area.time * 12) > -0.3;
    if (state.ringing && area.time > next && !area.game.dialogue.busy) {
      next = area.time + RING + PAUSE;
      hush = area.sound.play('ring', phone);
    }
  });
  area.selectable({
    name: 'phone', object: phone, label: 'Answer the phone', range: 3.5, enabled: () => state.ringing,
    action: () => {
      state.ringing = false;
      hush();
      void talkToDot(area);
    },
  });
}

async function talkToDot(area: Area) {
  await area.say('phone_hello');
  const answer = await area.choose(['"I was run off the road!"', '"The truck broke down."']);
  area.progress.tell(answer === 0 ? 'tall' : 'straight', 'RUN OFF THE ROAD');
  await area.say(answer === 0 ? 'phone_tall' : 'phone_straight');
  await area.say('phone_end');
}
