import { Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { AreaId, StoryFlag } from '../../story';
import { WOOD } from '../../engine/physics';
import { parkTruck } from '../../truck';
import { addExamined } from './examine';

/** Area 4. A spotless 1950s street where everybody has an answer, and a town clock that has stopped. */
export default function build(area: Area) {
  area.ground('grass');
  area.outdoors({ sky: 0x8fc4e0, ground: 0x6f8a5a, fog: 110, light: 1 });
  area.start = { at: [0, 0, 7.5], turn: 0 };
  parkTruck(area, [-1.9, 0, 8.3]);
  buildStreet(area);
  const carts = buildCarts(area);
  const walker = buildPeople(area);
  buildClock(area, carts, walker);
  buildSignpost(area);

  // The photo, when Wally left it behind, is on the bench by the start.
  area.solid({ box: [1.1, 0.08, 0.4], at: [-3.4, 0.45, 4], color: 0x8a6a45 });
  for (const x of [-3.85, -2.95]) area.solid({ box: [0.08, 0.41, 0.36], at: [x, 0.205, 4], color: 0x4a4f57 });
  area.item('picnic_photo', [-3.4, 0.497, 4], [-90, 0, 0]);

  if (!area.has('town.explored')) void arrive(area);
  addExamined(area);
}

const done = (area: Area, id: string) => area.progress.notes.some((n) => n.id === `main-street.${id}` && n.done);

async function arrive(area: Area) {
  await area.wait(1.5);
  area.note('light', 'What was the light?');
  area.note('who', 'Who are "they"?');
  area.note('old', 'Why is nobody old?');
  await area.say('arrive');
}

/** One of the three questions has had its bad answer. */
async function answered(area: Area, id: 'light' | 'who' | 'old') {
  area.check(id);
  if (area.has('town.explored') || !['light', 'who', 'old'].every((q) => done(area, q))) return;
  area.set('town.explored');
  await area.say('explored');
}

function buildPeople(area: Area) {
  // The notes may not be written yet when somebody is quick to talk.
  const ask = (id: string, text: string) => area.note(id, text);

  area.character({ who: 'waitress', at: [-5.1, 0, -1], turn: 90, onTalk: async () => {
    if (done(area, 'light')) return area.say('peggy_again');
    ask('light', 'What was the light?');
    await area.say('peggy_light');
    await answered(area, 'light');
  } });
  area.toolSpot({ name: 'show_peggy', at: [-4.65, 1.3, -1], tool: 'photo', reach: 0.18, seconds: 1, onDone: () => {
    void area.say('peggy_photo');
    area.note('grandmother', 'Peggy was at the 1958 picnic. Or her "grandmother".');
  } });

  area.character({ who: 'grocer', at: [-5.1, 0, -7], turn: 90, onTalk: async () => {
    if (done(area, 'who')) return area.say('grocer_again');
    ask('who', 'Who are "they"?');
    await area.say('grocer_who');
    await answered(area, 'who');
  } });

  area.character({ who: 'sheriff', at: [5.1, 0, -4], turn: -90, onTalk: async () => {
    if (done(area, 'old')) return area.say('sheriff_again');
    ask('old', 'Why is nobody old?');
    await area.say('sheriff_old');
    const answer = await area.choose(['I am with a major network.', 'I run a small channel.']);
    area.progress.tell(answer === 0 ? 'tall' : 'straight', 'WORKS FOR A MAJOR NETWORK');
    await area.say(answer === 0 ? 'sheriff_tall' : 'sheriff_straight');
    await area.say('sheriff_answer');
    await answered(area, 'old');
  } });

  const walker = area.character({ who: 'local', at: [4.2, 0, 2], notices: false, onTalk: () => area.say('local_hello') });
  return walker;
}

const BEAT: [number, number][] = [[4.2, -9], [4.2, 2]];

function buildStreet(area: Area) {
  area.ground('stone', { at: [0, 0, -5], box: [11.6, 0.4, 40] });
  area.decor({ box: [6, 0.02, 40], at: [0, 0, -5], color: 0x55585c });
  for (let z = 10; z > -12; z -= 2.5) area.decor({ box: [0.12, 0.01, 1.2], at: [0, 0.012, z], color: 0xe8d98a });
  for (const x of [-4.4, 4.4]) area.decor({ box: [2.8, 0.02, 40], at: [x, 0.004, -5], color: 0xb9b4a8 });

  shop(area, -1, -1, 0xd9707a, 'DINER\nPie all day', 0xf2e6e0);
  shop(area, -1, -7, 0x7fa66a, 'LINDQVIST\nGROCERY', 0xe8e4cf);
  shop(area, 1, -4, 0x8b7d63, 'SHERIFF', 0xd8d2c0);
  shop(area, 1, 2.5, 0x6f93b5, 'BARBER', 0xdfe6ea);
  shop(area, -1, 5, 0xc9a45c, 'HARDWARE', 0xeee3c8);

  // Fruit stand, all exactly ripe.
  area.solid({ box: [0.6, 0.7, 1.4], at: [-5.6, 0.35, -8.6], color: 0x8a6a45 });
  for (let i = 0; i < 12; i++) area.decor({ ball: 0.07, at: [-5.75 + (i % 3) * 0.15, 0.76, -9.15 + Math.floor(i / 3) * 0.35], color: 0xf0a060 });

  area.solid({ box: [0.1, 1.4, 0.1], at: [-3.4, 0.7, 8], color: 0x6a5a45 });
  area.sign({ at: [-3.4, 1.6, 8.07], width: 1.8, height: 0.6, paper: '#2d5a3c', line: 0.13, centred: true }, 'CRATER LAKE\nPop. 312 and holding');

  area.trees([[-12, 6], [-13, -2], [-12, -11], [-9, -18], [-3, -21], [4, -20], [10, -17], [13, -9], [12, 1], [13, 8], [8, 13], [-8, 13]]);
}

/** A shop front on the west (-1) or east (1) side of the street. */
function shop(area: Area, side: -1 | 1, z: number, color: number, name: string, trim: number) {
  area.solid({ box: [3, 3.2, 4.6], at: [side * 7.5, 1.6, z], color });
  area.decor({ box: [0.9, 0.08, 4.4], at: [side * 5.6, 2.45, z], color: trim });
  area.decor({ box: [0.04, 2.05, 0.9], at: [side * 5.98, 1.02, z + 1.2], color: 0x5a4636 });
  area.decor({ box: [0.04, 1.2, 2], at: [side * 5.98, 1.45, z - 0.8], color: 0xbfe0ea, glow: 0.2 });
  area.sign({ at: [side * 5.9, 2.9, z], turn: -side * 90, width: 2.4, height: 0.55, paper: '#f4efdf', ink: '#3a2a22', line: 0.2, centred: true }, name);
}

/** Two golf carts go round and round. They are only for looking at, so they cannot block anybody. */
function buildCarts(area: Area) {
  const state = { running: true };
  const carts = [0, 0.5].map((offset) => {
    const cart = area.group();
    area.decor({ parent: cart, box: [0.9, 0.35, 1.5], at: [0, 0.45, 0], color: 0xf5f1e6 });
    area.decor({ parent: cart, box: [1, 0.06, 1.3], at: [0, 1.7, 0], color: 0x6fb0a8 });
    for (const x of [-0.42, 0.42]) for (const z of [-0.6, 0.6]) {
      area.decor({ parent: cart, ball: 0.18, at: [x, 0.18, z], color: 0x333333 });
      area.decor({ parent: cart, box: [0.04, 1.1, 0.04], at: [x, 1.15, z], color: 0x999999 });
    }
    area.decor({ parent: cart, ball: 0.14, at: [0, 1.3, 0], color: 0xe3c4a0 });
    area.decor({ parent: cart, box: [0.4, 0.5, 0.25], at: [0, 0.9, 0], color: 0x8fa0c0 });
    return { cart, along: offset };
  });
  // A long loop: up the right-hand lane, across, down the left and across again.
  const [x, north, south] = [2, -10, 10];
  const corners = [new Vector3(x, 0, south), new Vector3(x, 0, north), new Vector3(-x, 0, north), new Vector3(-x, 0, south)];
  const legs = corners.map((from, i) => ({ from, to: corners[(i + 1) % 4], length: from.distanceTo(corners[(i + 1) % 4]) }));
  const round = legs.reduce((sum, l) => sum + l.length, 0);
  const place = (c: { cart: ReturnType<Area['group']>; along: number }) => {
    let left = (c.along % 1) * round;
    const leg = legs.find((l) => (left < l.length ? true : ((left -= l.length), false))) ?? legs[0];
    c.cart.position.lerpVectors(leg.from, leg.to, left / leg.length);
    c.cart.rotation.y = Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
  };
  carts.forEach(place);
  area.onUpdate((dt) => {
    if (!state.running) return;
    for (const c of carts) {
      c.along += (dt * 2) / round;
      place(c);
    }
  });
  return state;
}

/** The town clock has stopped. Its big hand is stuck, above the reach of anybody without a broom. */
function buildClock(area: Area, carts: { running: boolean }, walker: ReturnType<Area['character']>) {
  area.solid({ box: [2.4, 4.4, 1.2], at: [0, 2.2, -14], color: 0xb5655a });
  area.decor({ box: [2.8, 0.25, 1.6], at: [0, 4.5, -14], color: 0xe8e4cf });
  area.decor({ cylinder: [0.62, 0.04], at: [0, 2.6, -13.38], turn: [90, 0, 0], color: 0xf7f3e6 });
  const hand = (length: number, width: number, angle: number, z: number) => {
    const pivot = area.group([0, 2.6, z]);
    pivot.rotation.z = angle;
    area.decor({ parent: pivot, box: [width, length, 0.015], at: [0, length / 2, 0], color: 0x222222 });
    return pivot;
  };
  hand(0.32, 0.05, (-118 * Math.PI) / 180, -13.34); // the hour hand, near four
  const minute = hand(0.5, 0.035, (-330 * Math.PI) / 180, -13.32); // five to

  area.solid({ box: [0.1, 1, 0.1], at: [1.6, 0.5, -12.6], color: 0x6a5a45 });
  area.sign({ at: [1.6, 1.15, -12.53], width: 0.8, height: 0.35, paper: '#f4efdf', ink: '#3a2a22', line: 0.07, centred: true }, 'OUR TOWN CLOCK\nAlways on time');

  // The broom stands by the grocer's door.
  const broom = area.prop({ name: 'broom', tag: 'broom', cylinder: [0.018, 1.6], at: [-5.7, 0.802, -5.9], color: 0xb08a55, material: WOOD });
  area.decor({ parent: broom.mesh, box: [0.3, 0.14, 0.07], at: [0, 0.83, 0], color: 0xd9c070 });
  broom.tip = new Vector3(0, 0.83, 0); // the brush end does the hitting
  area.physics.fix(broom, 0.1);

  let running = done(area, 'clock');
  let ticked = 0;
  area.onUpdate((dt) => {
    if (!running) return;
    minute.rotation.z -= dt * 0.105;
    ticked += dt;
    if (ticked > 1) { ticked -= 1; area.sound.play('tick', minute); }
  });

  if (running) void walker.patrol(BEAT);
  else {
    void walker.patrol(BEAT);
    area.note('clock', 'Get the town clock going.');
    area.zone({ name: 'square', at: [0, 1, -11.5], size: [5, 2, 3], once: true, onEnter: () => area.remark('clock_look') });
    const stuck = minute.rotation.z;
    // Three good whacks. It jolts and squeaks a little further each time.
    area.toolSpot({
      name: 'clock_hand', at: [0.2, 2.95, -13.22], tool: 'broom', reach: 0.2, motion: 'strike', amount: 3,
      onProgress: (part) => {
        area.sound.play('squeak', minute, 0.9 + part * 0.4);
        void area.animate(0.4, (t) => { minute.rotation.z = stuck - part * 0.15 + Math.sin(t * 25) * 0.08 * (1 - t); });
      },
      onDone: () => void start(),
    });
  }

  async function start() {
    area.check('clock');
    // For one second, the whole town stops with it.
    await area.wait(0.5); // the last jolt
    carts.running = false;
    walker.stop();
    area.sound.ambience('none');
    await area.wait(1);
    carts.running = true;
    running = true;
    void walker.patrol(BEAT);
    area.sound.ambience('wind');
    await area.say('clock_go');
    await area.say('clock_after');
  }
}

/** The way out. A sign gets a tick once something has been done there. */
function buildSignpost(area: Area) {
  const at: [number, number] = [3.3, 5];
  area.solid({ box: [0.1, 2.1, 0.1], at: [at[0], 1.05, at[1]], color: 0x6a5a45 });
  const ways: [AreaId, string, StoryFlag][] = [
    ['motel', 'MOTEL', 'motel.window_seen'],
    ['campground', 'CAMPGROUND', 'campers.odd'],
    ['scout-camp', 'SCOUT CAMP', 'scout.cache_open'],
    ['fire-tower', 'FIRE TOWER', 'lake.anomaly_seen'],
    ['codger', "AMOS'S PLACE", 'codger.trusts'],
  ];
  ways.forEach(([id, name, flag], i) => {
    const sign = area.sign({ at: [at[0], 1.95 - i * 0.22, at[1] + 0.07], width: 0.9, height: 0.19, paper: '#d8cdb0', ink: '#2d2a26', line: 0.085, centred: true }, area.has(flag) ? `${name} ✓` : name);
    area.selectable({
      name: `to_${id}`, object: sign, label: `Go: ${name.toLowerCase()}`, range: 2.8,
      action: () => {
        if (id === 'motel' && !area.has('town.explored')) area.remark('no_motel');
        else area.go(id);
      },
    });
  });
}
