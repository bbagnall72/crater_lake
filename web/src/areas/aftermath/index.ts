import { Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Character, Who } from '../../engine/parts/character';
import { addExamined } from './examine';

/** Area 15. Dawn on main street, after the switch: find out who was a person, and lay Peggy to rest. */
export default function build(area: Area) {
  area.ground('grass');
  area.outdoors({ sky: 0xd9a48c, ground: 0x6f7a5c, fog: 100, light: 0.75, ambience: 'none' });
  area.start = { at: [0, 0, 7], turn: 0 };
  buildStreet(area);

  // Who has been looked in on. The lake waits for all of them, and for Theo.
  const seen = new Set<string>();
  const state = { theo: false, lit: area.has('robots.known') };
  const lake = buildLake(area, state.lit);

  const finish = async () => {
    if (state.lit || !state.theo) return;
    if (seen.size < EVERYBODY.length) return area.remark('more_to_see');
    state.lit = true;
    lake.open();
    area.set('robots.known');
    area.check('count');
    await area.say('lake');
  };
  const count = (id: string, verdict: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    area.note(id, verdict);
    area.check(id);
    if (seen.size === EVERYBODY.length) void finish();
  };

  buildShutDown(area, count);
  buildPeggy(area, count, () => void theoReturns());

  async function theoReturns() {
    const theo = area.character({ who: 'camper', at: [0, -1.9, -21.5], turn: 0, onTalk: async () => {
      if (state.theo) return area.say('theo_again');
      await area.say('theo_ask');
      const answer = await area.choose(['I fought forty robots!', 'You were asleep. I flipped a switch.']);
      area.progress.tell(answer === 0 ? 'tall' : 'straight', 'FOUGHT FORTY ROBOTS');
      await area.say(answer === 0 ? 'theo_tall' : 'theo_straight');
      state.theo = true;
      count('theo', 'Theo: a person.');
      await finish();
    } });
    area.sound.play('splash', theo.group);
    await area.animate(2, (p) => { theo.group.position.y = -1.9 * (1 - p); });
    await theo.walkTo(0, -17, 0.9);
    await theo.walkTo(-1.6, -12, 1.2);
    await area.say('theo_back');
  }

  if (!state.lit) {
    area.note('count', 'Walk the street. Who was a robot, and who is a person?');
    void area.wait(2).then(() => area.say('arrive'));
  }
  addExamined(area);
}

const EVERYBODY = ['amos', 'peggy', 'grocer', 'sheriff', 'clerk', 'peabodys', 'deputy', 'okafor', 'theo'];
type Count = (id: string, verdict: string) => void;

function buildShutDown(area: Area, count: Count) {
  const still = (who: Who, at: V3, turn: number, name?: string): Character => {
    const person = area.character({ who, name, at, turn, notices: false });
    person.shutDown();
    return person;
  };
  const look = (name: string, label: string, object: Object3D, id: string, verdict: string) => {
    area.selectable({ name, object, label: `Look at ${label}`, range: 2.8, action: () => {
      void area.say(name).then(() => count(id, verdict));
    } });
  };

  const grocer = still('grocer', [-5.1, 0, -7], 90);
  area.decor({ parent: grocer.group, ball: 0.07, at: [-0.28, 0.9, 0.2], color: 0xf0a060 });
  look('look_grocer', 'Mr. Lindqvist', grocer.head, 'grocer', 'Mr. Lindqvist: a robot.');

  const sheriff = still('sheriff', [5.1, 0, -4], -90);
  look('look_sheriff', 'the sheriff', sheriff.head, 'sheriff', 'Sheriff Hale: a robot.');

  const clerk = still('clerk', [5, 0, 3], -100);
  area.decor({ parent: clerk.group, box: [0.09, 0.05, 0.16], at: [0.08, 0.78, 0.2], color: 0xe3c4a0 });
  look('look_clerk', 'Marjorie', clerk.head, 'clerk', 'Marjorie: a robot.');

  area.solid({ box: [0.5, 0.36, 2], at: [5.3, 0.18, -8], color: 0x7a5533 });
  for (const [who, z] of [['camper_dad', -8.5], ['camper_mom', -7.5]] as const) {
    const person = still(who, [5.1, -0.36, z], -90);
    area.decor({ parent: person.group, box: [0.02, 0.02, 1], at: [-0.2, 1.05, 0.55], color: 0x5a4330 });
    area.decor({ parent: person.group, cylinder: [0.035, 0.07], at: [-0.2, 1.05, 1.07], color: 0xfbfaf5 });
    if (who === 'camper_dad') look('look_peabodys', 'the Peabodys', person.head, 'peabodys', 'The Peabodys: robots, both.');
  }

  const deputy = still('local', [2.4, 0, -2], 160, 'deputy');
  look('look_deputy', 'the deputy', deputy.head, 'deputy', 'The deputy: a robot.');

  // The observatory calls on the sheriff's radio.
  area.solid({ box: [0.5, 0.8, 0.5], at: [5, 0.4, -5.4], color: 0x6a5a45 });
  const radio = area.decor({ box: [0.12, 0.22, 0.07], at: [5, 0.91, -5.4], color: 0x2f3331 });
  area.decor({ parent: radio, cylinder: [0.008, 0.18], at: [0.03, 0.2, 0], color: 0x999999 });
  area.decor({ parent: radio, ball: 0.012, at: [-0.03, 0.08, 0.04], color: 0xff5040, glow: 1 });
  let answered = false;
  area.selectable({ name: 'radio', object: radio, label: 'Answer the radio', range: 2.8, enabled: () => !answered, action: () => {
    answered = true;
    void area.say('radio').then(() => count('okafor', 'Dr. Okafor: a person.'));
  } });
}

/** Peggy, stopped while pouring. Her body is moved by hand: take the pot, bring the chair, sit her down, close her eyes. */
function buildPeggy(area: Area, count: Count, onRested: () => void) {
  const at: V3 = [-4.4, 0, -1];
  const DRESS = 0xe0a0b0;
  const SKIN = 0xe3c4a0;
  let potTaken = false;
  let rested = false;
  let asked = false;

  const sit = area.slider({ name: 'sit', at, turn: 90, slide: [0, -0.3, 0], locked: true, heavy: 0.6,
    onLocked: () => area.remark(potTaken ? 'chair_first' : 'pot_first'),
    onOpen: () => {
      sit.locked = true;
      chair.locked = true;
      eyes.locked = false;
      area.remark('sat');
    } });
  const body = sit.part;
  area.solid({ parent: body, box: [0.38, 0.63, 0.22], at: [0, 1.05, 0], color: DRESS });
  for (const x of [-0.25, 0.25]) area.decor({ parent: body, box: [0.09, 0.45, 0.1], at: [x, 1.13, 0], color: DRESS });
  area.decor({ parent: body, box: [0.09, 0.09, 0.3], at: [-0.25, 0.95, 0.14], color: SKIN });
  area.decor({ parent: body, ball: 0.13, at: [0, 1.52, 0], color: SKIN });
  area.decor({ parent: body, ball: 0.135, at: [0, 1.55, -0.04], color: 0x8a5a35 });
  for (const x of [-0.045, 0.045]) area.decor({ parent: body, ball: 0.018, at: [x, 1.55, 0.12], color: 0x1c1c1c });
  const lids = [-0.045, 0.045].map((x) => area.decor({ parent: body, box: [0.045, 0.045, 0.012], at: [x, 1.57, 0.137], color: 0xd3ad86 }));
  area.selectable({ name: 'look_peggy', object: body.children[4], label: 'Look at Peggy', range: 2.8, enabled: () => !rested, action: () => area.remark('look_peggy') });

  // Legs: straight when she stands, bent when she sits.
  const figure = area.group(at, 90);
  const shins = [-0.1, 0.1].map((x) => area.decor({ parent: figure, box: [0.13, 0.74, 0.14], at: [x, 0.37, 0], color: SKIN }));
  const thighs = [-0.1, 0.1].map((x) => area.decor({ parent: figure, box: [0.14, 0.13, 0.42], at: [x, 0.47, 0.18], color: DRESS }));

  // The hand draws down over her face. The part it holds cannot be seen; the lids follow it.
  const eyes = area.slider({ name: 'eyes', parent: body, at: [0, 1.57, 0.19], slide: [0, -0.12, 0], locked: true,
    onLocked: () => area.remark('sit_first'),
    onOpen: () => void rest() });
  const touch = new Object3D();
  eyes.part.add(touch);
  area.makeSolid(touch, { box: [0.14, 0.03, 0.02] });

  area.onUpdate(() => {
    const down = sit.value;
    for (const shin of shins) {
      shin.scale.y = 1 - 0.4 * down;
      shin.position.set(shin.position.x, 0.37 * shin.scale.y, 0.36 * down);
    }
    for (const thigh of thighs) thigh.visible = down > 0.5;
    const shut = rested ? 1 : eyes.value;
    for (const lid of lids) {
      lid.scale.y = Math.max(0.01, shut);
      lid.position.y = 1.57 - 0.022 * shut;
      lid.visible = shut > 0.02;
    }
  });

  // The chair waits by the diner wall and slides out behind her.
  const chair = area.slider({ name: 'chair', at: [-5.45, 0, -1], slide: [0.9, 0, 0], heavy: 0.3, onOpen: () => ready(), onClose: () => ready() });
  area.solid({ parent: chair.part, box: [0.42, 0.06, 0.42], at: [0, 0.4, 0], color: 0x8a6a45 });
  area.solid({ parent: chair.part, box: [0.05, 0.55, 0.42], at: [-0.21, 0.7, 0], color: 0x8a6a45 });
  for (const x of [-0.17, 0.17]) for (const z of [-0.17, 0.17]) area.decor({ parent: chair.part, box: [0.04, 0.37, 0.04], at: [x, 0.185, z], color: 0x5a4636 });

  // The pot, tipped over in her hand.
  const pot = area.prop({ name: 'pot', tag: 'pot', cylinder: [0.07, 0.17], at: [-4.1, 1.5, -1], color: 0x444a50 });
  area.decor({ parent: pot.mesh, box: [0.03, 0.11, 0.04], at: [0, 0, 0.09], color: 0x222222 });
  area.socket({ name: 'peggy_hand', parent: body, at: [-0.25, 0.95, 0.34], turn: [0, 0, 65], accepts: 'pot', reach: 0.08, holds: pot,
    onEmpty: () => { potTaken = true; ready(); },
    onFill: () => { potTaken = false; ready(); } });
  area.solid({ box: [0.6, 0.05, 0.6], at: [-5.3, 0.725, 0.55], color: 0xd8d2c0 });
  area.solid({ box: [0.08, 0.7, 0.08], at: [-5.3, 0.35, 0.55], color: 0x4a4f57 });
  area.decor({ cylinder: [0.04, 0.09], at: [-5.15, 0.8, 0.45], color: 0xf4efdf });

  function ready() {
    if (!sit.open) sit.locked = !(potTaken && chair.value > 0.9);
  }

  async function rest() {
    rested = true;
    eyes.locked = true;
    area.check('peggy_rest');
    count('peggy', 'Peggy: a robot. The real Peggy died in 1961.');
    await area.say('rested');
    onRested();
  }

  area.character({ who: 'codger', at: [-3.7, 0, -2.2], turn: -20, onTalk: async () => {
    if (rested) return area.say('amos_after');
    if (asked) return area.say('amos_wait');
    asked = true;
    await area.say('amos_ask');
    area.note('peggy_rest', 'Help Amos sit Peggy down and close her eyes.');
    count('amos', 'Amos: a person.');
  } });
}

function buildStreet(area: Area) {
  area.ground('stone', { at: [0, 0, -2], box: [11.6, 0.4, 24] });
  area.decor({ box: [6, 0.02, 24], at: [0, 0, -2], color: 0x55585c });
  for (let z = 9; z > -12; z -= 2.5) area.decor({ box: [0.12, 0.01, 1.2], at: [0, 0.012, z], color: 0xe8d98a });
  for (const x of [-4.4, 4.4]) area.decor({ box: [2.8, 0.02, 24], at: [x, 0.004, -2], color: 0xb9b4a8 });

  shop(area, -1, -1, 0xd9707a, 'DINER\nPie all day');
  shop(area, -1, -7, 0x7fa66a, 'LINDQVIST\nGROCERY');
  shop(area, 1, -4, 0x8b7d63, 'SHERIFF');
  shop(area, 1, 2.5, 0x6f93b5, 'BARBER');
  shop(area, -1, 5, 0xc9a45c, 'HARDWARE');

  // Golf carts, rolling to a stop.
  for (const [x, from, to] of [[1.9, 5.5, 2.5], [-1.9, -9, -7]]) {
    const cart = area.group([x, 0, from]);
    area.decor({ parent: cart, box: [0.9, 0.35, 1.5], at: [0, 0.45, 0], color: 0xf5f1e6 });
    area.decor({ parent: cart, box: [1, 0.06, 1.3], at: [0, 1.7, 0], color: 0x6fb0a8 });
    for (const sx of [-0.42, 0.42]) for (const sz of [-0.6, 0.6]) {
      area.decor({ parent: cart, ball: 0.18, at: [sx, 0.18, sz], color: 0x333333 });
      area.decor({ parent: cart, box: [0.04, 1.1, 0.04], at: [sx, 1.15, sz], color: 0x999999 });
    }
    void area.animate(5, (p) => { cart.position.z = from + (to - from) * (1 - (1 - p) ** 2); });
  }

  area.trees([[-12, 6], [-13, -2], [-12, -11], [13, -9], [12, 1], [13, 8], [8, 13], [-8, 13], [-11, -15], [11, -15]]);
}

/** A shop front on the west (-1) or east (1) side of the street. */
function shop(area: Area, side: -1 | 1, z: number, color: number, name: string) {
  area.solid({ box: [3, 3.2, 4.6], at: [side * 7.5, 1.6, z], color });
  area.decor({ box: [0.9, 0.08, 4.4], at: [side * 5.6, 2.45, z], color: 0xe8e4cf });
  area.decor({ box: [0.04, 2.05, 0.9], at: [side * 5.98, 1.02, z + 1.2], color: 0x5a4636 });
  area.sign({ at: [side * 5.9, 2.9, z], turn: -side * 90, width: 2.4, height: 0.55, paper: '#f4efdf', ink: '#3a2a22', line: 0.2, centred: true }, name);
}

/** The lake at the end of the street. At the end it lights up and a stair opens in the dock. */
function buildLake(area: Area, open: boolean) {
  area.ground('wood', { at: [0, 0.02, -18], box: [2.4, 0.4, 8] });
  area.decor({ box: [80, 0.02, 40], at: [0, 0.008, -34], color: 0x4d6673 });
  area.decor({ box: [2.4, 0.03, 8], at: [0, 0.02, -18], color: 0x8a6a45 });
  // Nobody walks on the water.
  const wall = (width: number, depth: number, x: number, z: number) => area.makeSolid(area.group([x, 0.6, z]), { box: [width, 1.2, depth] });
  for (const side of [-1, 1]) {
    wall(12, 0.1, side * 7.3, -14);
    wall(0.1, 8, side * 1.3, -18);
    for (let z = -14; z >= -22; z -= 2) area.decor({ box: [0.14, 0.7, 0.14], at: [side * 1.27, 0.35, z], color: 0x6a5a45 });
  }
  wall(2.6, 0.1, 0, -22);

  const lights = area.group();
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2;
    area.decor({ parent: lights, box: [2.4, 0.02, 0.5], at: [Math.sin(angle) * 9, 0.03, -34 + Math.cos(angle) * 9], turn: [0, (angle * 180) / Math.PI, 0], color: 0x6ff0d0, glow: 1 });
  }
  const stair = area.group([0, 0, -20]);
  area.decor({ parent: stair, box: [1.5, 0.02, 1.8], at: [0, 0.045, 0], color: 0x0a1416 });
  for (let i = 0; i < 4; i++) area.decor({ parent: stair, box: [1.3 - i * 0.15, 0.01, 0.16], at: [0, 0.062, 0.65 - i * 0.4], color: 0x6ff0d0, glow: 1 - i * 0.2 });
  const lid = area.decor({ box: [1.6, 0.05, 1.9], at: [0, 0.075, -20], color: 0x9a7850 });

  let leaving = false;
  let isOpen = false;
  area.zone({ name: 'stair', at: [0, 1, -20], size: [1.6, 2, 1.6], onEnter: () => {
    if (!isOpen || leaving) return;
    leaving = true;
    area.go('sanctuary');
  } });

  const show = (on: boolean) => { lights.visible = stair.visible = on; };
  const reveal = () => {
    isOpen = true;
    show(true);
    area.sound.play('pulse', stair);
    void area.animate(3, (p) => { lid.position.x = p * 1.9; lid.position.y = 0.075 - p * 0.05; }).then(() => { lid.visible = false; });
  };
  show(false);
  if (open) reveal();
  return { open: reveal };
}
