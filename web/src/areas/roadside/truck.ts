import { Matrix4, Mesh, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { METAL, type Prop } from '../../engine/physics';
import type { Hinge, Screw, Socket } from '../../engine/parts';
import { draw, OBJECTS, objectPaint } from '../../objects/sheet';
import { drawPlug } from '../../objects/tools';
import { drawHoodLever, drawHoodRelease, HOOD_LEVER, WASHER_CAP } from '../../objects/truckParts';
import { pickupBed, TOOLBOX_AT, truckBody, type Outdoors } from '../../truck';
import { BED, HOOD } from '../../truck/shape';
import { HOOD_GRIP } from '../../truck/hood';
import { DIPSTICK, drawEngine, RADIATOR, WASHER } from './engine';
import { addPhone } from './phone';
import { addSteam } from './steam';

const ENGINE_TOP = 0.94;
/** The end of the red lever that it swings about, from the hinge line of the hood. It lies sideways under the front edge. */
const LEVER: V3 = [0.1, -0.19, -1.178];
/** The release under the dashboard, by the driver's left knee. */
const RELEASE: V3 = [-0.6, 0.86, -0.9];
/** How far open the hood is once the release has let it go, and once the red lever has: a finger, and a hand. */
const [AJAR, UP] = [0.036, 0.1];
/** Which of the four plug holes is the bad one. */
const BAD = 1;
/** Two pulls with the wrench, about two twists by hand, and it runs out by itself. Brian found the real 7.5 turns far too many. */
export const PLUG_THREAD = { turns: 2, stiff: 0.4, tighten: 0.25, tool: 'wrench', rise: 0.007 };

export interface Truck {
  group: Object3D;
  hood: Hinge;
  plugHole: Socket;
  thread: Screw;
}

/** Wally's pickup. It looks north; the hood is at the north end and the bed at the south end. */
export function buildTruck(area: Area, at: V3, oldPlug: Prop, place: Outdoors): Truck {
  const truck = area.group(at);
  const hoodLook = truckBody(area, truck, place, true);
  area.block({ parent: truck, box: [0.62, 0.16, 0.88], at: [0.02, ENGINE_TOP - 0.08, -1.96] });
  // What a tool can be put down on: the radiator, the battery, the washer bottle, and a floor under the pipes and hoses, so
  // that nothing drops out of reach between them.
  const rest = (box: V3, place: V3, turn: V3 = [0, 0, 0]) => area.block({ parent: truck, box, at: place, turn });
  rest([1.08, 0.36, 0.09], [0, 0.932, -2.41]);
  rest([1.5, 0.1, 1.02], [0, 0.79, -1.94]);
  rest([0.27, 0.18, 0.14], [0.56, 0.935, -1.66]);
  rest([0.16, 0.19, 0.09], [-0.6, 0.96, -2.2]);
  rest([0.22, 0.06, 0.8], [-0.46, ENGINE_TOP - 0.085, -1.945], [0, 0, 32]);
  rest([0.3, 0.1, 0.7], [-0.135, 0.945, -1.93]);
  rest([0.23, 0.22, 0.2], [-0.48, 0.98, -1.56]);
  rest([1.56, 0.6, 0.12], [0, 0.88, -1.4]); // the firewall
  const plugs = [0, 1, 2, 3].map((i): V3 => [0.18, ENGINE_TOP + 0.05, -2.26 + i * 0.2]);
  const engine = drawEngine(truck, place.daylight, ENGINE_TOP, plugs);
  pickupBed(area, truck);
  // In the toolbox: the wrench in front, the crowbar behind it.
  const inBox = (x: number, z: number): V3 => [at[0] + BED[0] + TOOLBOX_AT[0] + x, BED[1] + 0.013, at[2] + BED[2] + TOOLBOX_AT[2] + z];
  area.item('wrench', inBox(-0.06, 0.07), [0, 82, 0]);
  const bar = area.item('crowbar', inBox(0, -0.04), [0, 90, 90]);
  if (bar) bar.onGrab = () => { bar.onGrab = undefined; area.remark('crowbar'); };

  let seen = false;
  /** Shut, let go by the release in the cab, or free of the red lever too. */
  let held: 'shut' | 'ajar' | 'free' = 'shut';
  const hood = area.hinge({
    name: 'hood', parent: truck, at: HOOD, axis: 'x', degrees: 62, locked: true, heavy: 0.35,
    sounds: { close: 'hood_shut' },
    onLocked: () => area.remark(held === 'ajar' ? 'hood_latched' : 'hood_release'),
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
  let rose = false;
  area.onUpdate(() => {
    if (hood.value > AJAR / 2) rose = true;
    else if (rose && !hood.held && hood.value < 0.002) {
      // Shut again, both catches hold it.
      [held, rose] = ['shut', false];
      hood.locked = true;
    }
    red.part.visible = held !== 'shut' || hood.value > 0.01;
  });
  area.block({ parent: hood.part, box: [1.44, 0.04, 1.12], at: [0, -0.035, -0.6], turn: [5, 0, 0] });
  const steel = place.daylight.paint({ map: OBJECTS, gloss: true });
  // The release in the cab: a pull toward the driver, and the hood jumps up a finger's breadth.
  const release = area.hinge({
    name: 'hood_release', parent: truck, at: RELEASE, axis: 'x', degrees: -32, returns: true, pull: [0, -0.012, 0.05], sounds: {},
    onOpen: () => {
      area.sound.play('latch', release.part, 0.8, 0.9);
      if (held !== 'shut') return;
      held = 'ajar';
      area.sound.play('hood_open', hood.part, 0.9);
      hood.moveTo(AJAR);
      void area.wait(0.5).then(() => { if (held === 'ajar') area.remark('hood_popped'); });
    },
  });
  const { lever: pull, bracket } = drawHoodRelease();
  release.part.add(new Mesh(pull.build(), steel));
  area.block({ parent: release.part, box: [0.11, 0.05, 0.07], at: [0, -0.02, 0.03] });
  const mount = new Mesh(bracket.build(), steel);
  mount.position.set(...RELEASE);
  truck.add(mount);
  // The red lever under the edge of the hood. It is out of sight and out of reach until there is a gap.
  const red = area.hinge({
    name: 'hood_latch', parent: hood.part, at: LEVER, axis: 'y', degrees: 32, returns: true, pull: [0, 0, -0.05], sounds: {},
    onOpen: () => {
      if (held !== 'ajar') return;
      held = 'free';
      area.sound.play('hood_open', red.part);
      void area.wait(0.15).then(() => { hood.locked = false; hood.moveTo(UP); });
    },
  });
  const lever = new Mesh(drawHoodLever().build(), steel);
  // It hangs down in its own terms: turned so that it lies to the right and faces the front.
  lever.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, -1, 0), new Vector3(-1, 0, 0), new Vector3(0, 0, -1)));
  red.part.add(lever);
  area.block({ parent: red.part, box: [HOOD_LEVER, 0.05, 0.05], at: [HOOD_LEVER / 2, 0, -0.015] });
  const reachable = red.distance.bind(red);
  red.distance = (at) => (held === 'shut' ? Infinity : reachable(at));
  // While the red lever still holds the hood, a hand at the edge of it means the lever.
  const liftable = hood.distance.bind(hood);
  hood.distance = (at) => liftable(at) + (held === 'ajar' ? 0.12 : 0);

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
  return { group: truck, hood, plugHole, thread };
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
