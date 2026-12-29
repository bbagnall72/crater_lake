import { Color, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Character, Slider } from '../../engine/parts';
import { addBed } from '../../engine/parts/bed';
import { WOOD, type Prop } from '../../engine/physics';
import { parkTruck } from '../../truck';
import { addExamined } from './examine';

/** Room 6, seen from the courtyard: the window the player looks out of, and the one across. */
const WINDOW_X = -1.2;
const WALL = 0x8d8578;
const DAY_SKY = 0x76708c;
const NIGHT_SKY = 0x131a30;
const DESK: V3 = [-8.7, 0, -1];
const HER_WINDOW: V3 = [WINDOW_X, 0, -4.3];

interface State { checkedIn: boolean; night: boolean; seen: boolean; }

/** Area 5. Marjorie checks Wally in. At night he sees her take off her hand, and nobody believes him. */
export default function build(area: Area) {
  area.ground('grass');
  const done = area.has('motel.window_seen');
  const state: State = { checkedIn: done, night: false, seen: done };
  area.outdoors({ sky: DAY_SKY, ground: 0x55594c, fog: 70, light: 0.62 });
  area.start = { at: [4, 0, -2], turn: 90 };
  parkTruck(area, [4.6, 0, -0.1], 90);
  buildSurroundings(area, state);
  const door = buildRoom(area, state);
  const lamp = buildNightstand(area, state);
  const hers = buildHerRoom(area);
  buildOffice(area);
  const { marjorie, hand } = buildMarjorie(area, state, () => door.unlock());
  buildWindowPuzzle(area, state, lamp, marjorie, hand, hers, door);
  if (done) door.unlock();
  void opening(area, done);
  addExamined(area);
}

async function opening(area: Area, done: boolean) {
  await area.wait(1.5);
  if (done) return;
  area.note('check_in', 'Check in at the motel.');
  await area.say('arrive');
}

function buildSurroundings(area: Area, state: State) {
  area.ground('stone', { at: [-2, 0, -2], box: [22, 0.4, 12] });
  area.ground('stone', { at: [8, 0, 0], box: [6, 0.4, 60] });
  area.ground('carpet', { at: [0, 0, 4], box: [4.6, 0.4, 4] });
  area.ground('carpet', { at: [WINDOW_X, 0, -5], box: [3.4, 0.4, 2.6] });
  area.ground('wood', { at: [-8, 0, -1], box: [3.4, 0.4, 3] });
  area.decor({ box: [22, 0.02, 12], at: [-2, 0, -2], color: 0x6f6a62 }); // courtyard
  area.decor({ box: [6, 0.02, 60], at: [8, 0.002, 0], color: 0x45464a }); // road
  // The other rooms are only fronts.
  for (const [x, number] of [[-4.3, '5'], [3.9, '7']] as const) {
    area.solid({ box: [3.4, 2.6, 4], at: [x, 1.3, 4], color: WALL });
    area.decor({ box: [0.9, 2, 0.03], at: [x + 0.6, 1, 1.985], color: 0x5f7f86 });
    area.sign({ at: [x + 0.6, 1.6, 1.96], turn: 180, width: 0.2, height: 0.2, paper: '#d8cdb0', ink: '#222', line: 0.13, centred: true }, number);
  }
  area.solid({ box: [0.15, 3.4, 0.15], at: [4.6, 1.7, -5], color: 0x4a4038 });
  area.sign({ at: [4.6, 3.1, -4.9], width: 2.2, height: 0.9, paper: '#7a2f4a', ink: '#ffe9b0', line: 0.24, centred: true }, 'CRATER MOTEL\nVACANCY');
  area.trees([[-13, 6], [-12, -8], [-9, -11], [-5, -13], [1, -12], [6, -11], [13, -7], [14, 3], [12, 9], [5, 10], [-2, 11], [-8, 9], [-14, -2]]);

  signpost(area, 'to_main_street', [3, 0, -6.5], 'MAIN STREET', () => area.go('main-street'));
  signpost(area, 'to_scout_camp', [-6, 0, -5.5], 'SCOUT CAMP', () => {
    if (state.seen && area.has('motel.window_seen')) area.go('scout-camp');
    else area.remark('scout_not_yet');
  });
}

function signpost(area: Area, name: string, [x, , z]: V3, text: string, action: () => void) {
  area.solid({ box: [0.1, 1.2, 0.1], at: [x, 0.6, z], color: 0x6a5a45 });
  const board = area.sign({ at: [x, 1.35, z + 0.06], width: 1.1, height: 0.35, paper: '#2d5a3c', line: 0.13, centred: true }, text);
  area.selectable({ name, object: board, label: `Go to ${text.toLowerCase()}`, range: 2.6, enabled: () => !area.game.player.locked, action });
}

/** Room 6. The window and the door are both in the north wall. */
function buildRoom(area: Area, state: State) {
  area.room({
    at: [0, 0, 4], size: [4.6, 2.6, 4], color: WALL, floor: 0x6b4f43,
    gaps: [{ side: 'north', from: 0.5, width: 1.2, low: 1, high: 1.9 }, { side: 'north', from: 3.2, width: 0.9 }],
  });
  area.sign({ at: [1.35, 2.3, 1.9], turn: 180, width: 0.3, height: 0.25, paper: '#d8cdb0', ink: '#222', line: 0.16, centred: true }, '6');
  const door = area.hinge({ name: 'door6', at: [0.9, 0, 2], axis: 'y', degrees: -100, locked: true, onLocked: () => area.remark(state.night ? 'curfew' : 'door_locked') });
  area.solid({ parent: door.part, box: [0.88, 2, 0.05], at: [0.45, 1.01, 0], color: 0x5f7f86 });
  area.decor({ parent: door.part, ball: 0.035, at: [0.78, 1, 0.06], color: 0xc9a25a });
  area.zone({ name: 'inside', at: [0.5, 1, 4], size: [3.4, 2, 3], once: true, onEnter: () => { if (!state.seen) area.remark('room'); } });
  return {
    part: door,
    unlock: () => { door.locked = false; },
    shut: () => { door.moveTo(0); door.locked = true; },
  };
}

function buildNightstand(area: Area, state: State) {
  // Bed along the east wall, with the nightstand at its head.
  area.solid({ box: [1, 0.45, 2], at: [1.7, 0.225, 4.3], color: 0x7c8a9a });
  area.decor({ box: [0.8, 0.1, 0.4], at: [1.7, 0.5, 5.05], color: 0xd8dcd6 });
  const blanket = area.slider({
    name: 'blanket', at: [1.7, 0.49, 3.8], slide: [0, 0, 0.7],
    onOpen: () => {
      if (state.checkedIn) void area.find<() => Promise<void>>('sleep')();
    },
  });
  area.solid({ parent: blanket.part, box: [1, 0.07, 1], at: [0, 0, 0], color: 0x9a4f4a });
  area.decor({ parent: blanket.part, box: [1, 0.03, 0.12], at: [0, 0.045, 0.44], color: 0xd8dcd6 });

  area.solid({ box: [0.5, 0.55, 0.45], at: [1.85, 0.275, 5.65], color: 0x5e4a36 });
  const shade = area.group([1.95, 0.82, 5.7]);
  const bright = area.decor({ parent: shade, cylinder: [0.11, 0.18], at: [0, 0, 0], color: 0xffd9a0, glow: 0.9 });
  const dull = area.decor({ parent: shade, cylinder: [0.11, 0.18], at: [0, 0, 0], color: 0x6a5a45 });
  dull.visible = false;
  area.decor({ cylinder: [0.02, 0.2], at: [1.95, 0.65, 5.7], color: 0x444444 });
  const light = area.lamp([1.5, 1.6, 4.8], { strength: 4, reach: 6 });
  const lamp = {
    on: true,
    set(on: boolean) {
      this.on = on;
      light.intensity = on ? 4 : 0;
      bright.visible = on;
      dull.visible = !on;
    },
  };
  area.register('lamp_state', lamp);
  const chain = area.slider({
    name: 'lamp_chain', at: [1.83, 0.76, 5.62], slide: [0, -0.12, 0], returns: true,
    onOpen: () => { area.sound.play('click', shade); lamp.set(!lamp.on); },
  });
  area.solid({ parent: chain.part, ball: 0.025, at: [0, -0.06, 0], color: 0xc9a25a });
  area.decor({ parent: chain.part, box: [0.006, 0.08, 0.006], at: [0, 0, 0], color: 0xc9a25a });

  // The telephone: lifting the receiver makes the call.
  area.solid({ box: [0.2, 0.06, 0.16], at: [1.72, 0.58, 5.52], color: 0x2b2622 });
  const handset = area.prop({ name: 'handset', tag: 'handset', box: [0.22, 0.05, 0.06], at: [1.72, 0.64, 5.52], color: 0x1d1a18 });
  for (const x of [-0.09, 0.09]) area.decor({ parent: handset.mesh, box: [0.05, 0.03, 0.07], at: [x, -0.02, 0], color: 0x1d1a18 });
  handset.onGrab = () => {
    if (area.has('motel.window_seen') || !state.seen) area.remark('no_call');
    else void area.find<() => Promise<void>>('call')();
  };

  // A little table in the corner, with the guestbook and a spare wrench.
  area.solid({ box: [0.7, 0.05, 0.5], at: [-1.8, 0.73, 5.6], color: 0x7a6248 });
  for (const [x, z] of [[-2.1, 5.4], [-1.5, 5.4], [-2.1, 5.8], [-1.5, 5.8]]) area.solid({ box: [0.05, 0.7, 0.05], at: [x, 0.35, z], color: 0x7a6248 });
  const book = area.page({ name: 'guestbook', at: [-1.96, 0.76, 5.6], turn: [-90, 0, 0] },
    'GUESTBOOK, ROOM 6\n\nSlept wonderfully. Woke up the same.\n\nSlept wonderfully. Woke up the same.\n\nSlept wonderfully. Woke up the same.');
  book.onGrab = () => { book.onGrab = undefined; area.remark('guestbook'); };
  area.item('wrench', [-1.6, 0.77, 5.6]);
  return lamp;
}

/** Marjorie's own room, across the courtyard, with a wide window facing room 6. */
function buildHerRoom(area: Area) {
  area.room({
    at: [WINDOW_X, 0, -5], size: [3.4, 2.6, 2.6], color: WALL, floor: 0x6b4f43,
    gaps: [{ side: 'south', from: 0.9, width: 1.6, low: 0.9, high: 2.1 }],
  });
  area.solid({ box: [1, 0.05, 0.35], at: [WINDOW_X, 0.88, -3.9], color: 0x7a6248 });
  const light = area.lamp([WINDOW_X + 0.6, 2, -4.2], { strength: 0, reach: 4 });
  const glow = area.decor({ box: [0.5, 0.35, 0.02], at: [WINDOW_X + 1, 1.7, -6.2], color: 0xffd9a0, glow: 0.8 });
  glow.visible = false;
  return { lit: (on: boolean) => { light.intensity = on ? 7 : 0; glow.visible = on; } };
}

function buildOffice(area: Area) {
  area.room({ at: [-8, 0, -1], size: [3.4, 2.6, 3], color: WALL, floor: 0x5d5244, gaps: [{ side: 'east', from: 0.9, width: 1.2 }] });
  area.solid({ box: [0.5, 1.05, 1.6], at: [-7.9, 0.525, -1.3], color: 0x7a6248 });
  area.sign({ at: [-6.21, 2.3, -1], turn: 90, width: 0.9, height: 0.25, paper: '#d8cdb0', ink: '#222', line: 0.14, centred: true }, 'OFFICE');
  area.lamp([-8, 2.2, -1], { strength: 5, reach: 5 });
}

function buildMarjorie(area: Area, state: State, checkedIn: () => void) {
  const options = {
    who: 'clerk' as const, at: DESK, turn: 90, notices: true,
    onTalk: async () => {
      if (area.has('motel.window_seen')) { await area.say('after'); return; }
      if (state.checkedIn) { await area.say('clerk_again'); return; }
      await area.say('check_in');
      state.checkedIn = true;
      checkedIn();
      area.check('check_in');
      area.note('sleep', 'Room 6. Get some sleep.');
    },
  };
  const marjorie = area.character(options);
  // The hand that comes off. It sits at the end of her right arm.
  const hand = area.group([-0.27, 0.78, 0.02], 0, marjorie.group);
  area.decor({ parent: hand, box: [0.11, 0.13, 0.07], at: [0, 0, 0], color: 0xf0d2ae, glow: 0.25 });
  for (const x of [-0.035, 0, 0.035]) area.decor({ parent: hand, box: [0.025, 0.08, 0.03], at: [x, -0.095, 0], color: 0xf0d2ae, glow: 0.25 });
  area.register('marjorie_options', options);
  return { marjorie, hand };
}

type Lamp = ReturnType<typeof buildNightstand>;

function buildWindowPuzzle(
  area: Area, state: State, lamp: Lamp, marjorie: Character, hand: ReturnType<Area['group']>,
  hers: { lit(on: boolean): void }, door: ReturnType<typeof buildRoom>,
) {
  // The dresser stands on a rug in front of the window.
  const rug = area.slider({
    name: 'rug', at: [WINDOW_X, 0, 2.95], slide: [0, 0, 1.3], locked: false, heavy: 0.7,
    onLocked: () => area.remark('chair'),
    onOpen: () => area.remark('rug_moved'),
  });
  area.solid({ parent: rug.part, box: [1.6, 0.02, 1.7], at: [0, 0.02, 0], color: 0x8c3f3a });
  area.solid({ parent: rug.part, box: [1.3, 1.95, 0.4], at: [0, 1.005, -0.55], color: 0x6d4f34 });
  for (const y of [0.4, 0.75]) area.decor({ parent: rug.part, box: [0.4, 0.04, 0.02], at: [0, y, -0.34], color: 0xc9a25a });
  area.decor({ parent: rug.part, box: [0.7, 0.8, 0.02], at: [0, 1.45, -0.34], color: 0xaac4cc });

  const chair = area.prop({ name: 'chair', tag: 'chair', box: [0.42, 0.45, 0.42], at: [WINDOW_X - 0.2, 0.265, 3.25], color: 0x9a7d59, material: WOOD });
  area.decor({ parent: chair.mesh, box: [0.42, 0.4, 0.04], at: [0, 0.42, 0.19], color: 0x9a7d59 });
  area.onUpdate(() => {
    const at = chair.mesh.position;
    const onRug = !chair.held && at.y < 0.5 && Math.abs(at.x - WINDOW_X) < 0.95 && at.z > 2.6 + rug.value * 1.3 && at.z < 3.95 + rug.value * 1.3;
    rug.locked = onRug && rug.value < 0.9;
  });

  // The shutter slides up, once the dresser is out of the way and the bolt is loose.
  const shutter = area.slider({
    name: 'shutter', at: [WINDOW_X, 1.45, 2.11], slide: [0, 0.9, 0], locked: true, heavy: 0.3,
    onLocked: () => { area.remark('jammed'); area.note('wrench', 'Shift the bolt on the shutter.'); },
  });
  area.solid({ parent: shutter.part, box: [1.3, 0.98, 0.04], at: [0, 0, 0], color: 0x4f6b5a });
  for (const y of [-0.25, 0, 0.25]) area.decor({ parent: shutter.part, box: [1.2, 0.02, 0.02], at: [0, y, 0.025], color: 0x3c5244 });
  // A bracket pins the shutter down, held by one rusty bolt in the wall beside it.
  const bracket = area.decor({ box: [0.2, 0.04, 0.015], at: [WINDOW_X + 0.68, 1.2, 2.14], color: 0x8a5a3a });
  area.screw({
    name: 'bolt', at: [WINDOW_X + 0.75, 1.2, 2.16], turn: [90, 0, 0], turns: 1.5, stiff: 0.4, tool: 'wrench',
    onStiff: () => area.remark('bolt_stiff'),
    onOut: () => {
      bracket.visible = false;
      shutter.locked = false;
      area.check('wrench');
      area.remark('bolt_done');
    },
  });
  // Light through the gap round the shutter, so that the player knows where to look.
  const crack = area.decor({ box: [1.1, 0.015, 0.01], at: [WINDOW_X, 0.99, 2.14], color: 0xffd27a, glow: 1 });
  crack.visible = false;

  const daylight = (part: number) => {
    const sky = new Color(DAY_SKY).lerp(new Color(NIGHT_SKY), 1 - part);
    area.scene.background = sky;
    area.scene.fog?.color.copy(sky);
    area.dim(0.28 + 0.72 * part);
  };

  const sleep = addBed(area, {
    parent: area.group([1.7, 0, 4.3]),
    mattress: { at: [0, 0.45, 0], size: [1, 2] },
    pillow: { at: [0, 0.55, 0.75], size: [0.8, 0.4] },
    available: () => !state.night && !state.seen,
    ready: () => state.checkedIn,
    denied: () => area.remark('door_locked'),
    beforeSleep: () => {
      door.shut();
      shutter.moveTo(0);
    },
    sleep: () => {
      daylight(0);
      area.find<Slider>('blanket').moveTo(0);
      state.night = true;
      area.find<{ notices: boolean }>('marjorie_options').notices = false;
      standFacing(marjorie, HER_WINDOW, 0, 1);
      marjorie.onTalk = undefined;
      hers.lit(true);
      crack.visible = true;
      area.check('sleep');
      area.note('see_window', 'What is that light across the courtyard?');
    },
    wake: () => area.remark('night'),
  });
  area.register('sleep', sleep);

  /** After the sheriff has gone it is soon morning, and she is back behind her desk. */
  const talk = marjorie.onTalk;
  const morning = async () => {
    await area.animate(3, (p) => daylight(Math.min(1, p)));
    state.night = false;
    hers.lit(false);
    crack.visible = false;
    standFacing(marjorie, DESK, 1, 0);
    area.find<{ notices: boolean }>('marjorie_options').notices = true;
    marjorie.onTalk = talk;
  };

  let watching = false;
  let waving = false;
  area.onUpdate(() => {
    if (state.night) crack.visible = !shutter.open;
    if (!state.night || state.seen || watching || !shutter.open) return;
    if (lamp.on) {
      if (waving) return;
      waving = true;
      void wave(area, marjorie, hand).then(async () => {
        shutter.moveTo(0);
        await area.say('waves');
        await area.until(() => !shutter.open);
        waving = false;
      });
      return;
    }
    if (waving) return;
    const eyes = area.game.player.head();
    if (eyes.z > 3.6 || eyes.z < 2 || Math.abs(eyes.x - WINDOW_X) > 1.4) return;
    watching = true;
    void area.cutscene(async () => {
      const spoken = area.say('window');
      await area.wait(3);
      await handShow(area, hand);
      await spoken;
      state.seen = true;
      area.check('see_window');
      area.note('tell', 'Tell somebody about the hand.');
    });
  });

  let calling = false;
  area.register('call', async () => {
    if (calling) return;
    calling = true;
    await area.say('phone_hello');
    const answer = await area.choose(['Her whole HEAD came off!', 'I saw her take off her hand.']);
    area.progress.tell(answer === 0 ? 'tall' : 'straight', 'WHOLE HEAD CAME OFF');
    await area.say(answer === 0 ? 'phone_tall' : 'phone_straight');
    await area.say('phone_end');
    await sheriffVisit(area, marjorie, hand, door);
    await morning();
    const handset = area.find<Prop>('handset');
    area.game.player.letGo(handset);
    area.physics.sendHome(handset);
  });
}

/** Puts someone in a new place, looking east or south. A character only turns to where it walks, so it takes a step. */
function standFacing(who: Character, [x, y, z]: V3, east: number, south: number) {
  who.group.position.set(x - east * 0.1, y, z - south * 0.1);
  void who.walkTo(x, z);
}

async function wave(area: Area, marjorie: Character, hand: ReturnType<Area['group']>) {
  const home = hand.position.clone();
  const up = new Vector3(-0.42, 1.45, 0.15);
  await area.animate(0.5, (p) => hand.position.lerpVectors(home, up, Math.min(1, p)));
  await area.animate(1.2, (p) => { hand.position.x = up.x + Math.sin(p * 18) * 0.1; });
  await area.animate(0.4, (p) => hand.position.lerpVectors(up, home, Math.min(1, p)));
  marjorie.head.rotation.z = 0;
}

/** She lifts her hand, takes it off at the wrist, polishes it, and puts it back. */
async function handShow(area: Area, hand: ReturnType<Area['group']>) {
  const home = hand.position.clone();
  const held = new Vector3(-0.45, 1.2, 0.3);
  const off = new Vector3(0.45, 1.15, 0.35);
  const move = (from: Vector3, to: Vector3, seconds: number) => area.animate(seconds, (p) => hand.position.lerpVectors(from, to, Math.min(1, p)));
  const parent = hand.parent!;
  hand.scale.setScalar(1.6);
  await move(home, held, 1.5);
  // What is left behind: a bright metal stump.
  const stump = area.decor({ parent, cylinder: [0.035, 0.1], at: [held.x, held.y + 0.02, held.z], color: 0xd8e4ee, glow: 0.7 });
  area.sound.play('click', hand);
  const cloth = area.decor({ parent, box: [0.09, 0.07, 0.05], at: [off.x, off.y, off.z + 0.07], color: 0xf4f4ea, glow: 0.4 });
  await move(held, off, 1.2);
  await area.animate(4, (p) => { cloth.position.x = off.x + Math.sin(p * 40) * 0.07; });
  cloth.removeFromParent();
  await move(off, held, 1.2);
  stump.removeFromParent();
  area.sound.play('click', hand);
  await move(held, home, 1.5);
  hand.scale.setScalar(1);
}

async function sheriffVisit(area: Area, marjorie: Character, hand: ReturnType<Area['group']>, door: ReturnType<typeof buildRoom>) {
  await area.cutscene(async () => {
    door.unlock();
    door.part.moveTo(1);
    const sheriff = area.character({ who: 'sheriff', at: [1.35, 0, 1.2], turn: 0, notices: true });
    area.sound.play('thud', door.part.part);
    await area.say('sheriff_arrives');
    const wavingBack = wave(area, marjorie, hand);
    await area.say('sheriff_looks');
    await wavingBack;
    await sheriff.walkTo(5, -1, 2);
    sheriff.group.position.set(0, -20, 0);
    await area.say('sheriff_leaves');
    area.set('motel.window_seen');
    area.check('tell');
    area.note('amos', 'Somebody in this town must know something.');
  });
}
