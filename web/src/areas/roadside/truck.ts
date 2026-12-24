import { Mesh } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Prop } from '../../engine/physics';
import type { Hinge, Screw, Socket } from '../../engine/parts';
import { draw, objectPaint } from '../../objects/sheet';
import { drawPlug } from '../../objects/tools';
import { pickupBed, truckBody, type Outdoors } from '../../truck';
import { BED, HOOD } from '../../truckLook';
import { drawEngine } from './engine';
import { addSteam } from './steam';

const ENGINE_TOP = 0.94;
/** Which of the four plug holes is the bad one. */
const BAD = 2;
/** Two pulls with the wrench, about two twists by hand, and it runs out by itself. Brian found the real 7.5 turns far too many. */
export const PLUG_THREAD = { turns: 2, stiff: 0.4, tighten: 0.25, tool: 'wrench', rise: 0.02 };

export interface Truck {
  hood: Hinge;
  plugHole: Socket;
  thread: Screw;
  shake(on: boolean): void;
}

/** Wally's pickup. It looks north; the hood is at the north end and the bed at the south end. */
export function buildTruck(area: Area, at: V3, oldPlug: Prop, place: Outdoors): Truck {
  const truck = area.group(at);
  const hoodLook = truckBody(area, truck, place);
  area.block({ parent: truck, box: [0.62, 0.16, 0.88], at: [0.02, ENGINE_TOP - 0.08, -1.96] });
  const plugs = [0, 1, 2, 3].map((i): V3 => [0.18, ENGINE_TOP + 0.05, -2.26 + i * 0.2]);
  const engine = drawEngine(truck, place.daylight, ENGINE_TOP, plugs);
  pickupBed(area, truck);
  area.item('wrench', [at[0] + 0.5, 0.782, at[2] + BED[2] - 0.32], [0, 8, 0]);

  let seen = false;
  const hood = area.hinge({
    name: 'hood', parent: truck, at: HOOD, axis: 'x', degrees: 62, locked: true, heavy: 0.35,
    onLocked: () => area.remark('hood_latched'),
    onOpen: () => {
      if (seen) return;
      seen = true;
      area.note('loosen_plug', 'One spark plug is cracked. Get it out with the wrench from the toolbox.');
      void area.say('engine');
    },
  });
  hood.part.add(hoodLook);
  area.block({ parent: hood.part, box: [1.44, 0.04, 1.12], at: [0, -0.035, -0.6], turn: [5, 0, 0] });
  const latch = area.hinge({
    name: 'hood_latch', parent: truck, at: [0.24, 1.075, -2.6], axis: 'x', degrees: 60, returns: true,
    onOpen: () => {
      if (!hood.locked) return;
      hood.locked = false;
      hood.moveTo(0.12);
    },
  });
  area.solid({ parent: latch.part, box: [0.13, 0.022, 0.1], at: [0, 0, -0.05], color: 0xf03a1c });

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

  addPhone(area, at);

  let shaking = false;
  addSteam(area, truck, () => area.time < 60 && !shaking);
  area.onUpdate(() => {
    engine.visible = hood.value > 0.005;
    truck.rotation.z = shaking ? Math.sin(area.time * 60) * 0.004 : 0;
  });
  return { hood, plugHole, thread, shake: (on) => { shaking = on; } };
}

/** One ring, and the silence after it. */
export const RING = 3.5;
const PAUSE = 1.4;

/** Rings on the dashboard until Wally answers. It is silent while somebody speaks. */
function addPhone(area: Area, [x, , z]: V3) {
  const phone = area.decor({ box: [0.08, 0.02, 0.15], at: [x + 0.5, 1.185, z - 1.13], turn: [14, 0, 0], color: 0x1b1f24 });
  const screen = area.decor({ box: [0.07, 0.004, 0.13], at: [x + 0.5, 1.197, z - 1.127], turn: [14, 0, 0], color: 0x57e08a, glow: 1 });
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
