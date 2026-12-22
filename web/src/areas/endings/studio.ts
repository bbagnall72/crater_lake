import { Color, MeshBasicMaterial, Mesh, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { glyphWall } from '../../engine/glyphs';
import { CLOTH, METAL, WOOD } from '../../engine/physics';

/** The same three faces, over and over. */
const FACES = [
  { name: 'ED', suit: 0x8a5a44, hair: 0x2c2a28 },
  { name: 'BEA', suit: 0xb05a7a, hair: 0xd8c26a },
  { name: 'LOU', suit: 0x4f6f86, hair: 0xd9d9d9 },
];
/** On the board when he never stretched a thing: the old video that started it all. */
const STOCK = ['MOOSE MAN: REAL'];
const WINDOW: V3 = [-5.9, 1.35, 1];
const POD: V3 = [30, 0, 0];

/**
 * Ending A. A studio where everything is wonderful and everything is believed. The details repeat, and behind the
 * curtain is the glass of a pod.
 */
export function buildStudio(area: Area, state: { step: string }, close: (at: V3, size?: number) => Promise<void>) {
  area.indoors({ dark: 0x241630, fog: 60, light: 0.8, ambience: 'hum' });
  area.start = { at: [0, 0, 3.6], turn: 0 };
  area.room({ at: [0, 0, 0], size: [12, 4.2, 11], color: 0x5b3a6e, floor: 0x7a5236 });
  area.lamp([-2, 3.6, -1], { color: 0xfff0c0, strength: 10, reach: 10 });
  area.lamp([2.5, 3.6, 0.5], { color: 0xffc0e0, strength: 8, reach: 10 });
  area.sign({ at: [0, 3.55, -5.4], width: 4, height: 0.5, paper: '#c4352b', ink: '#fff6d0', line: 0.34, centred: true }, 'TRUE-ISH TALES LIVE');
  const counter = area.sign({ at: [0, 2.9, -5.4], width: 2.4, height: 0.45, paper: '#0b1114', ink: '#7dff8a', line: 0.26, centred: true }, 'VIEWERS 1');
  const board = area.sign({ at: [5.9, 2.1, -0.5], turn: -90, width: 2.6, height: 1.8, paper: '#f4eaa8', ink: '#2d2a26', line: 0.17, centred: true }, 'CONFIRMED TRUE');
  buildAudience(area);

  const host = area.character({ who: 'host', at: [-1.3, 0, -2.3], onTalk: () => area.say('a_host') });
  area.decor({ parent: host.head, box: [0.11, 0.03, 0.02], at: [0, -0.06, 0.125], color: 0xffffff, glow: 0.6 });
  const dot = area.character({ who: 'dot', at: [1.4, 0, -2.3], onTalk: () => area.say('a_dot_again') });
  for (const x of [-0.06, 0.06]) area.decor({ parent: dot.head, ball: 0.018, at: [x, -0.03, 0.125], color: 0x7fc8ff, glow: 0.8 });

  // The viewers only ever go up.
  let viewers = 1;
  let next = 0;
  area.onUpdate(() => {
    if (state.step === 'pod' || area.time < next) return;
    next = area.time + 0.5;
    viewers = Math.floor(viewers * 1.07) + 13;
    counter.write(`VIEWERS ${viewers.toLocaleString('en-US')}`);
  });

  // --- The things on the set ------------------------------------------------------------------------------------------
  area.solid({ box: [1.3, 0.75, 0.6], at: [-2.7, 0.375, 0.6], color: 0xd9d2c2 });
  area.sign({ at: [-2.7, 0.55, 0.91], width: 0.7, height: 0.16, paper: '#5a4312', line: 0.09, centred: true }, 'YOUR AWARDS');
  const awards = ['BEST TRUTH', 'MOST BELIEVED', 'NICEST PERSON'].map((words, i) => {
    const award = area.prop({ name: `award_${i + 1}`, tag: 'award', box: [0.1, 0.06, 0.1], at: [-3.1 + i * 0.4, 0.781, 0.6], color: 0x3a2a20, material: METAL });
    area.decor({ parent: award.mesh, cylinder: [0.018, 0.14], at: [0, 0.1, 0], color: 0xe8c64a, glow: 0.3 });
    area.decor({ parent: award.mesh, cylinder: [0.055, 0.09], at: [0, 0.21, 0], color: 0xe8c64a, glow: 0.3 });
    area.sign({ parent: award.mesh, at: [0, 0, 0.052], width: 0.095, height: 0.03, paper: '#e8c64a', ink: '#2d2a26', line: 0.012, centred: true }, words);
    return award;
  });

  // A campfire set, with the Peabodys' marshmallows.
  area.solid({ cylinder: [0.2, 0.8], at: [2.6, 0.4, 0.4], color: 0x6d6558 });
  area.decor({ cylinder: [0.03, 0.12], at: [2.6, 0.86, 0.4], color: 0xf0ead6 });
  const flame = area.decor({ ball: 0.045, at: [2.6, 0.97, 0.4], color: 0xffa030, glow: 1 });
  area.onUpdate(() => flame.scale.set(1, 1.5 + Math.sin(area.time * 17) * 0.25, 1));
  area.solid({ box: [0.5, 0.75, 0.6], at: [3.5, 0.375, 0.4], color: 0xd9d2c2 });
  const stick = area.prop({ name: 'marshmallow', tag: 'held_stick', box: [0.015, 0.015, 0.45], at: [3.5, 0.758, 0.4], color: 0x8a5a2b, material: WOOD });
  area.decor({ parent: stick.mesh, cylinder: [0.035, 0.06], at: [0, 0, -0.24], turn: [90, 0, 0], color: 0xfdfaf2, glow: 0.35 });
  stick.tip = new Vector3(0, 0, -0.24);
  area.toolSpot({ name: 'toast_spot', at: [2.6, 1.02, 0.4], tool: 'marshmallow', amount: 5, reach: 0.12, onDone: () => void flicker() });

  // Dot's handkerchief, on a stool.
  area.solid({ box: [0.4, 0.6, 0.4], at: [-3.9, 0.3, 2.4], color: 0xd9d2c2 });
  const cloth = area.prop({ name: 'cloth', tag: 'cloth', box: [0.2, 0.02, 0.2], at: [-3.9, 0.611, 2.4], color: 0xeef4ff, material: CLOTH });

  // --- The window behind the curtain ----------------------------------------------------------------------------------
  const [wx, wy, wz] = WINDOW;
  area.decor({ box: [0.02, 2.3, 1.5], at: [wx - 0.01, wy, wz], color: 0x0c1418 });
  for (const z of [-0.45, 0, 0.45]) {
    area.decor({ box: [0.012, 1.3, 0.3], at: [wx + 0.005, wy - 0.15, wz + z], color: 0x4f9a98, glow: 0.7 });
    area.decor({ box: [0.014, 0.22, 0.14], at: [wx + 0.01, wy + 0.05, wz + z], color: 0x10262b });
  }
  const outside = glyphWall('WALLY', 0.8, 0.2);
  outside.position.set(wx + 0.02, wy + 0.8, wz);
  outside.rotation.y = Math.PI / 2;
  area.scene.add(outside);
  outside.visible = false; // until the glass is wiped
  const mist = new MeshBasicMaterial({ color: new Color(0xaab4c4), transparent: true, opacity: 1, depthWrite: false });
  const fogged = area.decor({ box: [0.005, 2.2, 1.4], at: [wx + 0.035, wy, wz], color: 0xffffff });
  fogged.material = mist;
  const curtain = area.slider({
    name: 'curtain', at: [wx + 0.14, 0, wz], slide: [0, 0, 1.8], heavy: 0.4, locked: true,
    onOpen: () => void opened(), onLocked: () => area.remark('a_curtain_stuck'),
  });
  area.solid({ parent: curtain.part, box: [0.07, 2.7, 1.7], at: [0, 1.35, 0], color: 0x9a2a3a });
  area.solid({ parent: curtain.part, box: [0.05, 0.3, 0.06], at: [0.07, 1.2, -0.7], color: 0xe8c64a });

  // --- The story ------------------------------------------------------------------------------------------------------
  area.zone({ name: 'arrive', at: [0, 1, 3], size: [11, 2, 2.4], once: true, onEnter: () => void welcome() });

  async function welcome() {
    const { tall } = area.progress;
    await area.say('a_welcome');
    await area.say(tall === 0 ? 'a_true_none' : tall < 4 ? 'a_true_some' : 'a_true_many');
    const { boasts } = area.progress;
    board.write(['CONFIRMED TRUE', ...(boasts.length ? boasts : STOCK)].join('\n'));
    area.sound.play('good', board);
    await area.say('a_dot');
    area.note('award', 'Pick up your award.');
    state.step = 'award';
  }

  area.onUpdate(() => {
    if (state.step === 'award' && awards.some((a) => a.held)) void awarded();
  });

  async function awarded() {
    state.step = 'toast';
    area.check('award');
    area.sound.play('good', counter);
    await area.say('a_award');
    area.note('toast', 'Toast a marshmallow.');
    stick.tag = 'marshmallow';
  }

  async function flicker() {
    state.step = 'flicker';
    area.check('toast');
    await area.say('a_marshmallow');
    area.sound.play('pulse');
    await area.animate(2.5, (part) => area.dim(part < 1 && Math.sin(part * 47) > 0.2 ? 0.08 : 1));
    curtain.locked = false;
    state.step = 'curtain';
    area.sound.play('creak', curtain.part);
    area.note('curtain', 'There is light round the curtain. Pull it back.');
    await area.say('a_flicker');
  }

  async function opened() {
    if (state.step !== 'curtain') return;
    state.step = 'wipe';
    area.check('curtain');
    area.note('wipe', "Wipe the glass. Dot's handkerchief is on the stool.");
    cloth.tag = 'cloth';
    area.toolSpot({
      name: 'glass', at: [wx + 0.07, wy, wz], tool: 'cloth', motion: 'rub', amount: 3, reach: 0.14,
      onProgress: (part) => { mist.opacity = 1 - part; outside.visible = part > 0.5; }, onDone: () => void seen(),
    });
    await area.say('a_window');
  }

  async function seen() {
    state.step = 'seen';
    (fogged as Mesh).visible = false;
    area.check('wipe');
    await area.say('a_glass');
    await area.game.fade(() => {
      buildPod(area);
      area.game.player.letGoOfAll();
      area.game.player.placeAt(new Vector3(...POD), 0);
      area.game.player.locked = true;
      state.step = 'pod';
    });
    await area.say('a_inside');
    await close([POD[0], 1.17, -0.72], 0.7);
  }
}

/** Three rows behind a rail: Ed, Bea and Lou, three times over. */
function buildAudience(area: Area) {
  area.solid({ box: [11.8, 1, 0.15], at: [0, 0.5, -3.9], color: 0xc9a25a });
  for (let i = 0; i < 9; i++) {
    const face = FACES[i % 3];
    const [x, z, y] = [-4 + i, -4.5 - (i % 2) * 0.45, (i % 2) * 0.3];
    area.decor({ box: [0.45, 0.6, 0.25], at: [x, 1.05 + y, z], color: face.suit });
    area.decor({ ball: 0.16, at: [x, 1.52 + y, z], color: 0xe3c4a0 });
    area.decor({ ball: 0.14, at: [x, 1.62 + y, z - 0.04], color: face.hair });
    area.decor({ box: [0.13, 0.025, 0.02], at: [x, 1.46 + y, z + 0.155], color: 0x7a3b3b });
  }
  area.sign({ at: [0, 0.65, -3.8], width: 3.2, height: 0.24, paper: '#3a2a20', line: 0.13, centred: true }, 'FRONT ROW: ED, BEA AND LOU');
}

/** Where he has been all along: a pod, seen from inside. */
function buildPod(area: Area) {
  const [x] = POD;
  area.solid({ box: [3, 0.2, 3], at: [x, -0.1, 0], color: 0x20262c });
  for (const side of [-0.55, 0.55]) area.decor({ box: [0.1, 2.6, 1.6], at: [x + side, 1.3, 0], color: 0x8b9096 });
  area.decor({ box: [1.2, 2.6, 0.1], at: [x, 1.3, 0.8], color: 0x6f7880 });
  area.decor({ box: [1.2, 0.1, 1.6], at: [x, 2.6, 0], color: 0x8b9096 });
  // The hall outside: dark, with the other sleepers' lights.
  area.decor({ box: [9, 5, 0.1], at: [x, 1.5, -4.5], color: 0x0c1418 });
  for (const at of [-2.6, -1.3, 1.3, 2.6]) area.decor({ box: [0.6, 1.8, 0.05], at: [x + at, 1.2, -4.4], color: 0x2f6a68, glow: 0.7 });
  const label = glyphWall('WALLY', 0.62, 0.16);
  label.position.set(x, 1.92, -0.74);
  label.scale.x = -1; // the back of it
  area.scene.add(label);
  area.lamp([x, 2.3, 0], { color: 0xaedfe8, strength: 2.5, reach: 4 });
}
