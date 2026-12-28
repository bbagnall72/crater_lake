import type { Area, V3 } from '../../engine/area';
import type { Prop } from '../../engine/physics';
import { TwoHandLever } from './lever';
import { addExamined } from './examine';

/** In the order they were replaced. Amos never was, so he is last. */
const FOLK = [
  { id: 'sheriff', name: 'SHERIFF HALE', year: '1958', color: 0x8a7a5c, hat: 0x5c4c32, tall: 0.44 },
  { id: 'waitress', name: 'PEGGY', year: '1961', color: 0xe0a0b0, hat: 0xf4f0e6, tall: 0.4 },
  { id: 'grocer', name: 'MR. LINDQVIST', year: '1967', color: 0x9db58a, hat: 0xd9d9d0, tall: 0.42 },
  { id: 'clerk', name: 'MARJORIE', year: '1974', color: 0x7fa7c9, hat: 0x6b3b2a, tall: 0.4 },
  { id: 'amos', name: 'AMOS', year: '', color: 0x7d6a58, hat: 0xc4553f, tall: 0.3 },
] as const;
type Folk = (typeof FOLK)[number];

const STAND_TOP = 0.75;
const SINK = 0.03;
const LAMP = { off: 0x3a3f45, on: 0xf1ead2, wrong: 0xe09a2b, right: 0x55d67a };

/** Area 14. Put the five townspeople back in the order they were taken, then pull the plug on the town with both hands. */
export default function build(area: Area) {
  area.ground('metal');
  area.indoors({ dark: 0x0e1416, fog: 40, light: 0.75, ambience: 'hum' });
  area.start = { at: [0, 0, 3.4], turn: 0 };
  area.room({ at: [0, 0, 0], size: [10, 3.4, 9], color: 0x56636a, floor: 0x444b50, gaps: [] });
  area.lamp([0, 3, 0], { color: 0xbfe8e2 });
  const eye = buildCore(area);
  buildPainting(area);

  const state = { wrong: 0, solved: false, off: false };
  area.register('shutdown', state);

  const stands = FOLK.map((_, i) => buildStand(area, i));
  // They wait on a bench in no particular order.
  area.solid({ box: [0.5, 0.6, 2.7], at: [4.2, 0.3, 0.5], color: 0x6b6f73 });
  [4, 2, 0, 3, 1].forEach((who, place) => buildFigure(area, FOLK[who], [4.15, 0.6, -0.5 + place * 0.5]));

  // --- The lever ----------------------------------------------------------------------------------------------------
  const pit = area.group([0, -1.7, -1.6]);
  area.decor({ box: [1.3, 0.02, 0.7], at: [0, 0.01, -1.6], color: 0x20262a });
  area.decor({ parent: pit, box: [0.3, 0.9, 0.25], at: [0, 0.45, -0.05], color: 0x444c54 });
  let scolded = 0;
  const lever = new TwoHandLever(area, {
    parent: pit, at: [0, 0.9, 0],
    onOneHand: () => { if (area.time > scolded) { scolded = area.time + 8; area.remark('one_hand'); } },
    onDone: () => void shutDown(),
  });
  area.register('lever', lever);

  // --- The stands ---------------------------------------------------------------------------------------------------
  function judge() {
    const full = stands.every((s) => s.socket.prop);
    const right = stands.filter((s, i) => s.socket.prop?.name === `figure_${FOLK[i].id}`).length;
    const solved = right === FOLK.length;
    for (const s of stands) s.light(!s.socket.prop ? 'off' : solved ? 'right' : full ? 'wrong' : 'on');
    if (!full) return;
    if (solved) return void solve();
    area.sound.play('bad', eye);
    state.wrong++;
    // The first miss only says so. After that the machine counts, and then Wally works out where Amos goes.
    if (state.wrong === 1) void area.say('wrong');
    else void area.say(`right_${right}`).then(() => { if (state.wrong === 3) area.remark('amos_hint'); });
  }

  stands.forEach((stand, i) => {
    stand.socket.options.onFill = (prop: Prop) => {
      stand.sink(true);
      area.sound.play('thud', stand.disc);
      area.remark(`seat_${prop.name.replace('figure_', '')}`);
      judge();
    };
    stand.socket.options.onEmpty = () => { stand.sink(false); judge(); };
    area.register(`lamp_${i + 1}`, stand);
  });

  async function solve() {
    state.solved = true;
    for (const s of stands) s.socket.locked = true;
    area.sound.play('good', eye);
    area.check('order');
    area.note('lever', 'Pull the shutdown lever, with both hands.');
    area.sound.play('engine', pit);
    await area.animate(2, (part) => { pit.position.y = -1.7 * (1 - part); });
    await area.say('solved');
    const answer = await area.choose(['That a giant evil brain ate the town!', 'What really happened here.']);
    const how = answer === 0 ? 'tall' : 'straight';
    area.progress.tell(how, 'GIANT EVIL BRAIN');
    await area.say(how);
    lever.locked = false;
  }

  async function shutDown() {
    state.off = true;
    area.check('pods.core');
    area.check('lever');
    await area.cutscene(async () => {
      await area.say('goodbye');
      area.sound.play('pulse', eye);
      area.sound.ambience('none');
      await area.animate(3, (part) => {
        area.dim(1 - 0.8 * part);
        eye.scale.setScalar(1 - 0.95 * part);
      });
      area.set('androids.off');
      await area.wait(1);
    });
    area.go('aftermath');
  }

  // --- The voice ----------------------------------------------------------------------------------------------------
  area.selectable({
    name: 'core.talk', object: eye, label: 'Speak to it', range: 6,
    enabled: () => !area.game.dialogue.busy && !state.off,
    action: () => void area.say(state.solved ? 'talk_lever' : 'talk_order'),
  });

  area.zone({
    name: 'arrive', at: [0, 1, 2], size: [10, 2, 1.6], once: true,
    onEnter: () => {
      if (area.has('androids.off')) return;
      area.note('order', 'Put the five back on their stands, in the order they were taken.');
      void area.say('arrive');
    },
  });
  addExamined(area);
}

/** The machine: a drum against the north wall with one big screen. */
function buildCore(area: Area) {
  area.solid({ box: [3, 3.4, 1.2], at: [0, 1.7, -3.9], color: 0x2e393f });
  for (const x of [-1.2, 1.2]) area.decor({ cylinder: [0.18, 3.4], at: [x, 1.7, -3.25], color: 0x3d4c52 });
  for (let i = 0; i < 14; i++) {
    area.decor({ box: [0.08, 0.08, 0.02], at: [-0.91 + i * 0.14, 1.05, -3.28], color: i % 3 ? 0x66c2b8 : 0xe0c26a, glow: 0.9 });
  }
  const eye = area.group([0, 2.15, -3.25]);
  area.decor({ parent: eye, ball: 0.42, at: [0, 0, -0.2], color: 0x66c2b8, glow: 0.8 });
  area.decor({ parent: eye, ball: 0.13, at: [0, 0, 0.2], color: 0x0f2b2a });
  // The way in, shut behind him.
  area.decor({ box: [1.6, 2.4, 0.04], at: [0, 1.2, 4.4], color: 0x2e393f });
  return eye;
}

/** The painting on the west wall: who was taken, and when. */
function buildPainting(area: Area) {
  const wall = area.group([-4.91, 0, 0], 90);
  area.decor({ parent: wall, box: [4.4, 1.7, 0.03], at: [0, 1.6, 0], color: 0xbfae8a });
  area.sign({ parent: wall, at: [0, 2.3, 0.03], width: 3.4, height: 0.22, ink: '#2d2a26', line: 0.13, centred: true }, 'THE ONES WE LOOK AFTER');
  // Not in order of the years, so they have to be read.
  [2, 4, 3, 0, 1].forEach((who, place) => {
    const { name, year, color, hat, tall } = FOLK[who];
    const x = -1.72 + place * 0.86;
    const size = tall * 1.5;
    area.decor({ parent: wall, box: [0.28, size * 0.65, 0.01], at: [x, 1.25 + size * 0.32, 0.02], color });
    area.decor({ parent: wall, ball: 0.09, at: [x, 1.25 + size * 0.65 + 0.09, 0.02], color: 0xe3c4a0 });
    area.decor({ parent: wall, box: [0.2, 0.05, 0.03], at: [x, 1.25 + size * 0.65 + 0.18, 0.08], color: hat });
    area.sign({ parent: wall, at: [x, 1.07, 0.03], width: 0.82, height: 0.3, ink: '#2d2a26', line: 0.1, centred: true }, `${name}\n${year || '- - - -'}`);
  });
}

/** One of the five places, numbered from the left. */
function buildStand(area: Area, i: number) {
  const [x, z] = [-1.8 + i * 0.9, 0];
  area.solid({ box: [0.36, STAND_TOP - 0.06, 0.36], at: [x, (STAND_TOP - 0.06) / 2, z], color: 0x39434a });
  const disc = area.decor({ cylinder: [0.16, 0.06], at: [x, STAND_TOP - 0.03, z], color: 0x8b9096 });
  const number = ['1  FIRST', '2', '3', '4', '5  LAST'][i];
  area.sign({ at: [x, 0.5, z + 0.19], width: 0.32, height: 0.12, paper: '#16242b', line: 0.07, centred: true }, number);
  const lamps = Object.fromEntries(Object.entries(LAMP).map(([name, color]) => {
    const lamp = area.decor({ ball: 0.035, at: [x, 0.68, z + 0.19], color, glow: name === 'off' ? 0 : 1 });
    lamp.visible = name === 'off';
    return [name, lamp];
  }));
  const socket = area.socket({ name: `stand_${i + 1}`, at: [x, STAND_TOP, z], accepts: 'figure', reach: 0.3 });
  // A figure's middle is half its height above the disc, and each is as tall as it is.
  let down = 0;
  area.onUpdate((dt) => {
    disc.position.y += Math.max(-0.2 * dt, Math.min(0.2 * dt, STAND_TOP - 0.03 - down - disc.position.y));
    const tall = FOLK.find((f) => `figure_${f.id}` === socket.prop?.name)?.tall ?? FOLK[0].tall;
    socket.place.position.y = disc.position.y + 0.03 + tall / 2;
  });
  return {
    socket, disc,
    colour: 'off' as keyof typeof LAMP,
    light(colour: keyof typeof LAMP) {
      this.colour = colour;
      for (const [name, lamp] of Object.entries(lamps)) lamp.visible = name === colour;
    },
    sink(on: boolean) { down = on ? SINK : 0; },
  };
}

/** A weight in the shape of a townsperson. `at` is under its feet. */
function buildFigure(area: Area, { id, color, hat, tall }: Folk, at: V3) {
  const figure = area.prop({ name: `figure_${id}`, tag: 'figure', box: [0.16, tall, 0.12], at: [at[0], at[1] + tall / 2, at[2]], turn: [0, -90, 0], color });
  const part = (look: Omit<Parameters<Area['decor']>[0], 'parent'>) => area.decor({ ...look, parent: figure.mesh });
  part({ ball: 0.065, at: [0, tall / 2 + 0.05, 0], color: 0xe3c4a0 });
  part({ box: [0.11, 0.035, 0.11], at: [0, tall / 2 + 0.11, 0], color: hat });
  for (const x of [-0.025, 0.025]) part({ ball: 0.01, at: [x, tall / 2 + 0.06, 0.062], color: 0x1c1c1c });
  return figure;
}
