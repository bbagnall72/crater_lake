import type { Area, V3 } from '../../engine/area';
import type { Prop } from '../../engine/physics';
import type { Hinge, Screw, Socket } from '../../engine/parts';

const RED = 0x9c4a35;
const DARK = 0x3a3a3c;
const ENGINE_TOP = 0.86;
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

/** Wally's old pickup. It looks north; the hood is at the north end and the bed at the south end. */
export function buildTruck(area: Area, at: V3, oldPlug: Prop): Truck {
  const truck = area.group(at);
  const solid = (box: V3, place: V3, color = RED) => area.solid({ parent: truck, box, at: place, color });
  const decor = (box: V3, place: V3, color: number, glow = 0) => area.decor({ parent: truck, box, at: place, color, glow });

  // Engine bay: a tub with an engine block in it, open at the top.
  solid([1.7, 0.3, 1.5], [0, 0.55, -1.75], DARK);
  for (const side of [-0.82, 0.82]) solid([0.08, 0.42, 1.5], [side, 0.8, -1.75]);
  solid([1.7, 0.42, 0.08], [0, 0.8, -2.48]);
  solid([0.6, 0.16, 0.9], [0, ENGINE_TOP - 0.08, -1.95], 0x6d7276);
  for (const side of [-0.6, 0.6]) decor([0.24, 0.18, 0.04], [side, 0.82, -2.54], 0xf2e6b8, 0.5);
  // Cab and bed.
  solid([1.7, 0.6, 1.5], [0, 0.7, -0.25]);
  for (const side of [-0.8, 0.8]) for (const end of [-0.95, 0.45]) solid([0.08, 0.6, 0.08], [side, 1.3, end]);
  solid([1.7, 0.08, 1.5], [0, 1.62, -0.25]);
  decor([1.3, 0.12, 0.45], [0, 1.03, 0.2], 0x5a4632);
  solid([1.7, 0.1, 2], [0, 0.72, 1.5]);
  for (const side of [-0.81, 0.81]) solid([0.08, 0.4, 2], [side, 0.9, 1.5]);
  solid([1.7, 0.4, 0.08], [0, 0.9, 2.46]);
  for (const side of [-0.85, 0.85]) for (const end of [-1.7, 1.6]) area.decor({ parent: truck, cylinder: [0.36, 0.24], at: [side, 0.36, end], turn: [0, 0, 90], color: 0x26272a });
  decor([0.03, 0.5, 1.1], [0.87, 0.72, -0.2], 0xb0553d);
  decor([0.03, 0.04, 0.14], [0.9, 0.85, 0.2], 0xd9d9d9);

  let seen = false;
  const hood = area.hinge({
    name: 'hood', parent: truck, at: [0, 1.03, -1.02], axis: 'x', degrees: 62, locked: true, heavy: 0.35,
    onLocked: () => area.remark('hood_latched'),
    onOpen: () => {
      if (seen) return;
      seen = true;
      area.note('loosen_plug', 'One spark plug is cracked. Get it out with the wrench from the toolbox.');
      void area.say('engine');
    },
  });
  area.solid({ parent: hood.part, box: [1.72, 0.04, 1.52], at: [0, 0, -0.76], color: RED });
  const latch = area.hinge({
    name: 'hood_latch', parent: truck, at: [0.3, 0.86, -2.54], axis: 'x', degrees: 60, returns: true,
    onOpen: () => {
      if (!hood.locked) return;
      hood.locked = false;
      hood.moveTo(0.12);
    },
  });
  area.solid({ parent: latch.part, box: [0.16, 0.05, 0.14], at: [0, 0, -0.07], color: 0xe0261a });

  // Three good plugs and the hole for the fourth.
  for (let i = 0; i < 4; i++) {
    if (i !== BAD) area.decor({ parent: truck, cylinder: [0.016, 0.11], at: [0.18, ENGINE_TOP + 0.05, -2.3 + i * 0.2], color: 0xe8e4d4 });
  }
  const hole: V3 = [0.18, ENGINE_TOP + 0.05, -2.3 + BAD * 0.2];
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

  addToolbox(area, at);
  addPhone(area, at);

  // Steam from the hot engine.
  const puffs = [0, 1, 2, 3].map(() => area.decor({ parent: truck, ball: 0.14, at: [0, 1, -2], color: 0xc9d2d6 }));
  let shaking = false;
  area.onUpdate(() => {
    puffs.forEach((puff, i) => {
      const age = (area.time * 0.35 + i / 4) % 1;
      puff.visible = area.time < 60 && !shaking;
      puff.position.set(-0.4 + i * 0.2, 1.05 + age * 1.3, -2.3 + age * 0.3);
      puff.scale.setScalar(0.3 + age);
    });
    truck.rotation.z = shaking ? Math.sin(area.time * 60) * 0.004 : 0;
  });
  return { hood, plugHole, thread, shake: (on) => { shaking = on; } };
}

/** In the truck bed, with the wrench in it. */
function addToolbox(area: Area, [x, , z]: V3) {
  const box = area.group([x + 0.5, 0.77, z + 1.2]);
  for (const side of [-0.23, 0.23]) area.solid({ parent: box, box: [0.02, 0.18, 0.3], at: [side, 0.1, 0], color: 0x355a8a });
  for (const end of [-0.15, 0.15]) area.solid({ parent: box, box: [0.48, 0.18, 0.02], at: [0, 0.1, end], color: 0x355a8a });
  const lid = area.hinge({ name: 'toolbox', parent: box, at: [-0.24, 0.2, 0], axis: 'z', degrees: 110 });
  area.solid({ parent: lid.part, box: [0.48, 0.02, 0.32], at: [0.24, 0, 0], color: 0x4a75ad });
  area.item('wrench', [x + 0.5, 0.782, z + 1.2], [0, 90, 0]);
}

/** Rings on the dashboard until Wally answers. */
function addPhone(area: Area, [x, , z]: V3) {
  const phone = area.decor({ box: [0.08, 0.02, 0.15], at: [x + 0.55, 1.03, z - 0.72], color: 0x1b1f24 });
  const screen = area.decor({ box: [0.07, 0.004, 0.13], at: [x + 0.55, 1.042, z - 0.72], color: 0x57e08a, glow: 1 });
  const state = { ringing: false };
  area.register('phone_state', state);
  let next = 0;
  area.onUpdate(() => {
    screen.visible = state.ringing && Math.sin(area.time * 12) > -0.3;
    if (state.ringing && area.time > next) {
      next = area.time + 2;
      area.sound.play('ring', phone);
    }
  });
  area.selectable({
    name: 'phone', object: phone, label: 'Answer the phone', range: 3.5, enabled: () => state.ringing,
    action: () => {
      state.ringing = false;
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
