import { Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { CLOTH, METAL, type Prop } from '../../engine/physics';
import { addExamined } from './examine';

const STONE_COLOR = 0x6d6558;
const PAN: V3 = [-0.55, 0.86, -1.3];
const PAN_RADIUS = 0.3;

/** Area 16. The old beings count what Wally told them, hear him once he gives up his proof, and leave the choice to him. */
export default function build(area: Area) {
  area.ground('stone');
  area.indoors({ dark: 0x0c1210, fog: 45, light: 0.62, ambience: 'cave' });
  area.start = { at: [0, 0, 5.6], turn: 0 };
  area.room({ at: [0, 0, 0], size: [11, 4.6, 14], color: 0x514c40, floor: 0x3f3b33, gaps: [] });
  area.lamp([0, 3.8, -3], { color: 0xc8e6b0, strength: 9, reach: 10 });
  area.lamp([0, 3.4, 2.5], { strength: 7 });
  buildHall(area);

  const state = { asked: false, heard: false, chosen: '' as '' | 'send' | 'keep' };
  area.register('sanctuary', state);

  const elder = area.character({
    who: 'elder', at: [-0.9, 0, -4.4], onTalk: async () => {
      if (!state.asked) return;
      await area.say(state.heard ? 'remind_choice' : 'remind_scale');
    },
  });
  const keeper = area.character({ who: 'keeper', at: [1.3, 0, -4.1], turn: -10, onTalk: () => area.say(state.heard ? 'remind_choice' : 'remind_scale') });
  for (const being of [elder, keeper]) reptile(area, being);

  const tally = buildTally(area);
  const camera = buildThings(area);
  const scale = buildScale(area);
  const levers = [
    buildLever(area, 'lever_send', -1.3, 0xc4352b, 'SEND THE VIDEO', () => void choose('send')),
    buildLever(area, 'lever_keep', 1.3, 0x3f74c4, 'KEEP THE SECRET', () => void choose('keep')),
  ];

  // --- The audience -------------------------------------------------------------------------------------------------
  async function audience() {
    await area.say('arrive');
    area.check('roadside.pulse');
    const answer = await area.choose(['To save all of humanity!', 'I needed one good video.']);
    const how = answer === 0 ? 'tall' : 'straight';
    area.progress.tell(how, 'SAVED ALL OF HUMANITY');
    await area.say(`why_${how}`);
    await area.say('counting');
    const { tall, straight } = area.progress;
    await tally(tall, straight);
    // One answer is only the one just given.
    await area.say(tall + straight < 2 ? 'count_none' : tall > straight ? 'count_tall' : straight > tall ? 'count_straight' : 'count_even');
    await area.say('moose');
    await area.say('the_scale');
    area.note('scale', 'Put something true on the scale.');
    state.asked = true;
  }

  area.zone({ name: 'arrive', at: [0, 1, 3], size: [11, 2, 1.6], once: true, onEnter: () => void audience() });

  // --- The scale ----------------------------------------------------------------------------------------------------
  const tried = new Set<string>();
  let lying: Prop | null = null;
  area.onUpdate(() => {
    if (!state.asked || state.heard) return;
    const onPan = area.physics.props.find((p) => !p.held && Math.hypot(p.mesh.position.x - PAN[0], p.mesh.position.z - PAN[2]) < PAN_RADIUS
      && p.mesh.position.y > PAN[1] - 0.05 && p.mesh.position.y < PAN[1] + 0.2
      && (p === lying || Math.hypot(p.body.linvel().x, p.body.linvel().y, p.body.linvel().z) < 0.2)) ?? null;
    if (onPan === lying) return;
    lying = onPan;
    scale.weigh(!onPan ? 0 : onPan === camera ? 1 : 0.3);
    if (!onPan) return;
    // It clicks into the middle of the pan, and comes off again when the hand pulls.
    area.physics.moveTo(onPan, new Vector3(PAN[0], onPan.mesh.position.y, PAN[2]), onPan.mesh.quaternion.clone());
    area.physics.fix(onPan, 0.05);
    area.sound.play('click', onPan.mesh);
    if (onPan === camera) return void heard();
    const kind = onPan.tag === 'photo' ? 'photo' : onPan.tag === 'notepad' ? 'notepad' : null;
    if (!kind || tried.has(kind)) return area.sound.play('bad', onPan.mesh);
    tried.add(kind);
    void area.say(`scale_${kind}`);
  });

  async function heard() {
    state.heard = true;
    area.physics.fix(camera, Infinity);
    area.sound.play('good', camera.mesh);
    await area.say('scale_camera');
    area.check('scale');
    area.note('choose', 'Send the video, or keep the secret.');
    await area.say('offer');
    for (const lever of levers) lever.open();
  }

  // --- The choice ---------------------------------------------------------------------------------------------------
  async function choose(what: 'send' | 'keep') {
    if (state.chosen) return;
    state.chosen = what;
    for (const lever of levers) lever.shut();
    area.check('choose');
    area.sound.play('crash');
    area.set('choice.expose', what === 'send');
    await area.cutscene(async () => {
      area.sound.play('pulse');
      await area.say(`chose_${what}`);
      await area.animate(3, (part) => area.dim(1 - 0.8 * part));
      area.set('choice.made');
      await area.wait(1);
    });
    area.go('endings');
  }

  addExamined(area);
}

/** Snout, eyes, robe and tail on the engine's stand-in person. */
function reptile(area: Area, being: ReturnType<Area['character']>) {
  const head = (look: Omit<Parameters<Area['decor']>[0], 'parent'>) => area.decor({ ...look, parent: being.head });
  head({ ball: 0.155, at: [0, 0, 0], color: 0x5f8a5c });
  head({ box: [0.13, 0.09, 0.2], at: [0, -0.035, 0.18], color: 0x5f8a5c });
  for (const x of [-0.07, 0.07]) head({ ball: 0.028, at: [x, 0.05, 0.13], color: 0xe8c64a, glow: 0.8 });
  for (let i = 0; i < 3; i++) head({ box: [0.03, 0.09, 0.05], at: [0, 0.16 - i * 0.04, -0.03 - i * 0.07], color: 0xa8763a });
  area.decor({ parent: being.group, cylinder: [0.27, 1.05], at: [0, 0.54, 0], color: 0x2f3a33 });
  area.decor({ parent: being.group, box: [0.14, 0.12, 0.9], at: [0, 0.09, -0.6], color: 0x5f8a5c });
}

function buildHall(area: Area) {
  // Pillars down both sides, and the stair he came down, shut behind him.
  for (const x of [-4.3, 4.3]) {
    for (const z of [-4.5, -1, 2.5]) area.solid({ cylinder: [0.35, 4.6], at: [x, 2.3, z], color: STONE_COLOR });
  }
  area.decor({ box: [1.8, 2.6, 0.05], at: [0, 1.3, 6.9], color: 0x22201c });
  // Three seats. Two are theirs.
  for (const [x, z, size] of [[-1, -5.6, 1], [1.4, -5.6, 1], [3.6, -5.5, 1.5]]) {
    area.solid({ box: [size, 0.5, 0.7 * size], at: [x, 0.25, z], color: STONE_COLOR });
    area.decor({ box: [size, 2 * size, 0.2], at: [x, size, z - 0.45 * size], color: STONE_COLOR });
  }
  const seat = area.decor({ box: [1.1, 0.05, 0.7], at: [3.6, 0.53, -5.5], color: 0x8a5a44, glow: 0.25 });
  area.selectable({ name: 'third_seat', object: seat, label: 'Look at the third seat', range: 3.5, action: () => area.remark('third_seat') });
  // The lake, seen from underneath.
  for (let i = 0; i < 3; i++) area.decor({ cylinder: [2.6 - i * 0.8, 0.02], at: [0, 4.55 - i * 0.012, -2], color: [0x1f5a5a, 0x3b8f86, 0x86d8c4][i], glow: 0.9 });
}

/** Two piles of stones with the numbers over them. Returns how to fill them. */
function buildTally(area: Area) {
  const piles = (['TALL', 'STRAIGHT'] as const).map((name, i) => {
    const [x, z] = [-3.3, -2.6 + i * 1.3];
    area.solid({ box: [0.7, 0.5, 0.7], at: [x, 0.25, z], color: STONE_COLOR });
    const board = area.sign({ at: [x, 1.35, z], turn: 90, width: 0.8, height: 0.3, paper: '#1c241f', line: 0.11, centred: true }, name);
    const stones = Array.from({ length: 20 }, (_, n) => {
      const [layer, place] = [Math.floor(n / 5), n % 5];
      const stone = area.decor({
        ball: 0.07, at: [x + [-0.13, 0.13, 0, -0.13, 0.13][place], 0.57 + layer * 0.11, z + [-0.13, -0.13, 0, 0.13, 0.13][place]],
        color: i ? 0xd8d2bd : 0xb0603c,
      });
      stone.visible = false;
      return stone;
    });
    return { name, board, stones };
  });
  return async (...counts: number[]) => {
    for (let n = 0; n < 20; n++) {
      let dropped = false;
      piles.forEach(({ stones }, i) => {
        if (n >= counts[i]) return;
        stones[n].visible = dropped = true;
        area.sound.play('thud', stones[n]);
      });
      if (!dropped) break;
      await area.wait(0.3);
    }
    piles.forEach(({ name, board }, i) => board.write(`${name}  ${counts[i]}`));
  };
}

/** What Wally has with him, set out on a low stone table. Returns the camera. */
function buildThings(area: Area) {
  area.solid({ box: [1.5, 0.75, 0.6], at: [-2.3, 0.375, 1], color: STONE_COLOR });
  area.sign({ at: [-2.3, 0.5, 1.31], width: 0.8, height: 0.14, paper: '#1c241f', line: 0.08, centred: true }, "WALLY'S THINGS");
  const camera = area.prop({ name: 'camera', tag: 'camera', box: [0.17, 0.11, 0.09], at: [-2.75, 0.806, 1], color: 0x2a2d31, material: METAL });
  area.decor({ parent: camera.mesh, cylinder: [0.035, 0.05], at: [0, 0, 0.065], turn: [90, 0, 0], color: 0x111111 });
  area.decor({ parent: camera.mesh, ball: 0.012, at: [0.06, 0.06, 0], color: 0xff3020, glow: 1 });
  const notepad = area.prop({ name: 'notepad', tag: 'notepad', box: [0.16, 0.03, 0.22], at: [-2.3, 0.766, 1], color: 0xd8c26a, material: CLOTH });
  area.decor({ parent: notepad.mesh, box: [0.13, 0.004, 0.19], at: [0, 0.017, 0], color: 0xf0ead6 });
  area.item('picnic_photo', [-1.8, 0.85, 1], [-90, 0, 0]);
  return camera;
}

/** His pan on a pillar, theirs across the beam with one feather in it. Theirs rises as his gets truer. */
function buildScale(area: Area) {
  const [x, y, z] = PAN;
  area.solid({ cylinder: [0.09, y - 0.06], at: [x, (y - 0.06) / 2, z], color: STONE_COLOR });
  area.solid({ cylinder: [PAN_RADIUS, 0.05], at: [x, y - 0.035, z], color: 0xc9a25a });
  area.decor({ cylinder: [0.06, 1.7], at: [0, 0.85, z - 0.4], color: 0x8a6f3c });
  const beam = area.group([0, 1.7, z - 0.4]);
  area.decor({ parent: beam, box: [1.3, 0.05, 0.05], at: [0, 0, 0], color: 0xc9a25a });
  const theirs = area.group([0.6, 1.2, z - 0.4]);
  area.decor({ parent: theirs, cylinder: [0.2, 0.03], at: [0, 0, 0], color: 0xc9a25a });
  area.decor({ parent: theirs, box: [0.04, 0.01, 0.24], at: [0, 0.03, 0], turn: [0, 35, 0], color: 0xf4f4ea, glow: 0.4 });
  area.sign({ at: [x, 0.55, z + 0.11], width: 0.42, height: 0.14, paper: '#1c241f', line: 0.07, centred: true }, 'SOMETHING TRUE');
  let wish = 0;
  let tilt = 0;
  area.onUpdate((dt) => {
    tilt += Math.max(-0.5 * dt, Math.min(0.5 * dt, wish - tilt));
    beam.rotation.z = 0.3 * tilt;
    theirs.position.y = 1.2 + 0.2 * tilt;
  });
  return { weigh(part: number) { wish = part; } };
}

/** A heavy lever, pulled toward you by its knob. The hinge part squeaks and buzzes as it moves. */
function buildLever(area: Area, name: string, x: number, color: number, label: string, pulled: () => void) {
  const z = 0.2;
  area.solid({ box: [0.4, 0.85, 0.4], at: [x, 0.425, z], color: STONE_COLOR });
  area.sign({ at: [x, 0.6, z + 0.21], width: 0.38, height: 0.2, paper: '#1c241f', line: 0.06, centred: true }, label.replace(' THE ', ' THE\n'));
  const hinge = area.hinge({ name, at: [x, 0.92, z], axis: 'x', degrees: 75, heavy: 0.6, locked: true, onOpen: pulled, onLocked: () => area.remark('lever_locked') });
  area.solid({ parent: hinge.part, box: [0.05, 0.5, 0.05], at: [0, 0.25, 0], color: 0x8b9096 });
  area.solid({ parent: hinge.part, box: [0.2, 0.08, 0.08], at: [0, 0.52, 0], color });
  const lamp = area.decor({ ball: 0.04, at: [x + 0.14, 0.9, z + 0.14], color, glow: 1 });
  lamp.visible = false;
  return {
    hinge,
    open() { hinge.locked = false; lamp.visible = true; },
    shut() { if (hinge.value < 0.5) hinge.locked = true; lamp.visible = false; },
  };
}
