import { BackSide, InstancedMesh, DirectionalLight, IcosahedronGeometry, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, SphereGeometry } from 'three';
import type { Area, V3 } from '../../engine/area';
import { glyphWall } from '../../engine/glyphs';
import { METAL, type Prop } from '../../engine/physics';
import { addExamined } from './examine';

const STONE_WALL = 0x8f8a80;
const BRASS = 0xc9a25a;
const DARK = 0x3a3f4a;
const TABLE = 0.775; // table tops
const DOME = 6.8;
const DOME_AT: V3 = [0, 3, -6];
const TRAY = 0.9;
const CUPS = [-7, -6.5, -6, -5.5, -5];
const TERMS = ['PLANETS LIKE\nHOME', 'WHERE LIFE\nSTARTS', 'WHERE IT\nTHINKS', 'WHO CALL\nOUT', 'HOW LONG\nTHEY LAST'];
const SIZES = [
  { name: 'few', radius: 0.03, factor: 0.15, color: 0x9aa3ab },
  { name: 'some', radius: 0.048, factor: 0.5, color: 0xb98a4b },
  { name: 'plenty', radius: 0.068, factor: 1, color: 0x8a5a3a },
];
const DIALS = [
  { words: ['ABOVE', 'BENEATH', 'BEHIND', 'BESIDE'], right: 2, start: 0 },
  { words: ['SLEEPING', 'FALLING', 'SINGING', 'FROZEN'], right: 1, start: 2 },
  { words: ['WATER', 'TREE', 'DOOR', 'STONE'], right: 3, start: 0 },
];
/** How far the focus wheel has to be turned for a sharp picture. Past it blurs again, as a real one does. */
const SHARP = 0.65;
const MOST_STARS = 400;

/** Area 10. Dr. Okafor's observatory: weigh the Drake equation, wind the dome open, read the writing on the lake. */
export default function build(area: Area) {
  area.ground('stone');
  const solved = area.has('entrance.located');
  area.check('codger.road');
  const state = { evidence: solved, dome: solved, focused: solved };
  area.register('story', state);
  buildMountain(area);
  buildHouse(area);
  const dome = buildDome(area);

  const doctor = area.character({ who: 'scientist', at: [1, 0, -4.2], turn: 0 });

  // --- The way down -------------------------------------------------------------------------------------------------
  const gate = area.hinge({ name: 'trail_gate', at: [12, 0, 3], axis: 'y', degrees: 100, locked: !solved, heavy: 0.3, onLocked: () => area.remark('gate_locked') });
  area.solid({ parent: gate.part, box: [0.06, 0.9, 1.96], at: [0, 0.6, 1], color: 0x9a7a52 });
  area.zone({ name: 'to_entrance', at: [14, 1, 4], size: [1.4, 2, 2], onEnter: () => area.go('hidden-entrance') });

  // --- The Drake balance --------------------------------------------------------------------------------------------
  const tray = area.group([3.2, TRAY, -6]);
  area.mover(tray);
  area.solid({ parent: tray, box: [0.42, 0.05, 2.5], at: [0, -0.025, 0], color: BRASS });
  TERMS.forEach((term, i) => area.sign({ parent: tray, at: [-0.22, -0.13, CUPS[i] + 6], turn: -90, width: 0.46, height: 0.19, paper: '#e9dfc2', ink: '#2d2a26', line: 0.055, centred: true }, term));
  const beam = area.group([3.9, 0.62, -6]);
  area.decor({ parent: beam, box: [1.4, 0.07, 0.12], at: [0, 0, 0], color: BRASS });
  area.solid({ box: [0.16, 0.6, 0.16], at: [3.9, 0.3, -6], color: DARK });
  const us = area.group([4.6, 0.75, -6]);
  area.decor({ parent: us, ball: 0.14, at: [0, 0, 0], color: 0x5a7fb5 });
  area.sign({ parent: us, at: [-0.15, 0, 0], turn: -90, width: 0.24, height: 0.12, paper: '#e9dfc2', ink: '#2d2a26', line: 0.08, centred: true }, 'US');
  const board = area.sign({ at: [4.9, 2.1, -6], turn: -90, width: 2.4, height: 0.8, paper: '#1c222d', ink: '#f0e6c8', line: 0.13, centred: true }, '');
  area.sign({ at: [4.9, 2.72, -6], turn: -90, width: 2.4, height: 0.34, paper: '#d8cdb0', ink: '#2d2a26', line: 0.09, centred: true }, 'THE DRAKE BALANCE\nNew stars, and their planets: already counted');

  // The weights, on a table by the door: one row for each size.
  area.solid({ box: [2, 0.05, 0.7], at: [3.2, TABLE - 0.025, -2.1], color: 0x7a5f40 });
  for (const x of [2.3, 4.1]) area.solid({ box: [0.08, 0.72, 0.6], at: [x, 0.36, -2.1], color: 0x7a5f40 });
  const weights = new Map<Prop, number>();
  SIZES.forEach((size, row) => {
    const z = -2.34 + row * 0.22;
    area.sign({ at: [4.02, TABLE + 0.003, z], turn: 0, width: 0.3, height: 0.1, paper: '#d8cdb0', ink: '#2d2a26', line: 0.06, centred: true }, size.name.toUpperCase())
      .rotation.set(-Math.PI / 2, 0, Math.PI);
    for (let i = 0; i < 4; i++) {
      const at: V3 = [2.45 + i * 0.38, TABLE + 0.052, z];
      const prop = area.prop({ name: `${size.name}_${i + 1}`, tag: 'weight', cylinder: [size.radius, 0.1], at, color: size.color, material: METAL });
      weights.set(prop, size.factor);
    }
  });

  let counted = solved;
  let spoke = false;
  const cups = CUPS.map((z, i) => area.socket({
    name: `cup_${i + 1}`, parent: tray, at: [0, 0.052, z + 6], accepts: 'weight', reach: 0.17,
    onFill: () => { if (!spoke && !counted) { spoke = true; area.remark('first_weight'); } tally(); },
    onEmpty: () => tally(),
  }));
  for (const z of CUPS) area.decor({ parent: tray, cylinder: [0.09, 0.008], at: [0, 0.004, z + 6], color: DARK });

  let number = 0;
  function tally() {
    const inside = cups.flatMap((cup) => (cup.prop ? [weights.get(cup.prop)!] : []));
    number = 2000 * inside.reduce((a, b) => a * b, 1);
    const stars = inside.length ? Math.max(1, Math.min(MOST_STARS, Math.round(Math.log10(number + 1) * 130))) : 0;
    dome.stars.count = stars;
    const told = number < 1 ? 'Fewer than one.\nMaybe only us.' : `About ${Math.round(number)} stars\nwith somebody on them`;
    board.write(!inside.length ? 'WHO ELSE IS OUT THERE?\nPut a weight in each cup' : inside.length < 5 ? `${inside.length} of 5 guesses made` : told);
    if (inside.length === 5 && !counted) {
      counted = true;
      void weigh();
    }
  }

  async function weigh() {
    area.check('balance');
    await area.say(number < 20 ? 'count_few' : number < 300 ? 'count_some' : 'count_many');
    await area.say('fermi');
    const answer = await area.choose(['A lizard as tall as a church asked for me!', 'A pulse, a loose hand, lights in the lake.']);
    const how = answer === 0 ? 'tall' : 'straight';
    area.progress.tell(how, 'LIZARD AS TALL AS A CHURCH');
    await area.say(how);
    state.evidence = true;
    wheel.locked = false;
    area.note('dome', 'Wind the dome open with the wheel on the back wall.');
    await area.say('open_it');
  }

  // Weights that end up out of reach, on a wall or a cabinet, go back to the table.
  area.onUpdate(() => {
    for (const prop of weights.keys()) if (!prop.held && !prop.stuck && prop.mesh.position.y > 2.6) area.physics.sendHome(prop);
    const full = cups.filter((c) => c.prop).length;
    const low = TRAY - full * 0.03;
    tray.position.y += Math.max(-0.004, Math.min(0.004, low - tray.position.y));
    const sunk = TRAY - tray.position.y;
    beam.rotation.z = sunk * 0.8;
    us.position.y = 0.75 + sunk;
  });
  tally();

  // --- The dome -----------------------------------------------------------------------------------------------------
  const wheel = area.crank({
    name: 'dome_wheel', at: [-3.4, 1.25, -10.3], axis: 'z', turns: -1.25, heavy: 0.5, start: solved ? 1 : 0, locked: !state.evidence,
    onLocked: () => area.remark('locked_wheel'),
    onTurn: (value) => { dome.shutter.rotation.z = -value * 1.35; },
    onOpen: () => void opened(),
  });
  buildWheel(area, wheel.part, 0.28);
  dome.shutter.rotation.z = solved ? -1.35 : 0;

  async function opened() {
    if (state.dome) return;
    state.dome = true;
    focus.locked = false;
    for (const dial of dials) dial.locked = false;
    lever.locked = false;
    area.sound.play('thud', wheel.part);
    area.check('dome');
    area.note('writing', 'Find out what the telescope sees on the lake.');
    await area.say('dome_open');
  }

  // --- The telescope ------------------------------------------------------------------------------------------------
  const focus = area.crank({ name: 'focus', at: [-3.05, 1.1, -5.45], axis: 'x', turns: -1, start: solved ? SHARP : 0, locked: !state.dome, onLocked: () => area.remark('no_sky') });
  buildKnob(area, focus.part);
  area.sign({ at: [-3.04, 0.82, -5.45], turn: 90, width: 0.3, height: 0.1, paper: '#d8cdb0', ink: '#2d2a26', line: 0.07, centred: true }, 'FOCUS');
  // The view through the eyepiece, shown large above it. Three copies that come together when it is sharp.
  area.decor({ box: [0.03, 0.72, 1.06], at: [-3.55, 1.93, -6], color: BRASS });
  area.decor({ box: [0.012, 0.64, 0.98], at: [-3.53, 1.93, -6], color: 0x07141c });
  const copies = [0, 1, 2].map((i) => {
    const copy = glyphWall('BEHIND\nTHE FALLING\nSTONE', 0.92, 0.58);
    copy.position.set(-3.515 + i * 0.002, 1.93, -6);
    copy.rotation.y = Math.PI / 2;
    area.scene.add(copy);
    return copy;
  });
  area.onUpdate(() => {
    const blur = Math.abs(focus.value - SHARP);
    copies.forEach((copy, i) => {
      copy.visible = state.dome && (i === 0 || blur > 0.05);
      copy.position.y = 1.93 + (i - 1) * (i ? blur * 0.16 : 0);
      copy.position.z = -6 + (i - 1) * (i ? blur * 0.11 : 0);
      copy.material.opacity = blur > 0.05 ? 0.35 : 1;
    });
    if (state.dome && !state.focused && !focus.held && blur < 0.07) {
      state.focused = true;
      area.sound.play('click', focus.part);
      area.check('writing');
      area.note('read', 'Read the writing with the glyph sheet. Set it on the dials and pull the handle.');
      void area.say('focused');
    }
  });

  // --- The dials and the map projector ------------------------------------------------------------------------------
  const dials = DIALS.map((dial, i) => {
    const x = -1.5 + i * 1.15;
    const crank = area.crank({ name: `dial_${i + 1}`, at: [x, 1.15, -10.3], axis: 'z', turns: -0.75, start: (solved ? dial.right : dial.start) / 3, locked: !state.dome, onLocked: () => area.remark('no_sky') });
    buildWheel(area, crank.part, 0.17);
    const word = area.sign({ at: [x, 1.5, -10.36], width: 0.62, height: 0.18, paper: '#1c222d', ink: '#f0e6c8', line: 0.11, centred: true }, '');
    let shown = -1;
    area.onUpdate(() => {
      const at = Math.round(crank.value * 3);
      if (at !== shown) {
        word.write(dial.words[at]);
        if (shown >= 0) area.sound.play('click', crank.part);
        shown = at;
      }
      // Settles into the nearest notch when let go.
      if (!crank.held && Math.abs(crank.value - at / 3) > 0.002) crank.moveTo(at / 3);
    });
    return crank;
  });
  area.sign({ at: [0.8, 0.78, -10.36], width: 2.9, height: 0.14, paper: '#d8cdb0', ink: '#2d2a26', line: 0.08, centred: true }, 'WHERE IS IT?   first word · THE · second · third');

  const lever = area.hinge({ name: 'projector', at: [2.25, 1.05, -10.28], axis: 'x', degrees: 45, heavy: 0.3, returns: true, locked: !state.dome, onLocked: () => area.remark('no_sky'), onOpen: () => void project() });
  area.solid({ parent: lever.part, box: [0.05, 0.34, 0.05], at: [0, 0.17, 0], color: DARK });
  area.solid({ parent: lever.part, ball: 0.06, at: [0, 0.36, 0], color: 0xc4553f });

  // The map on the wall.
  area.decor({ box: [2.3, 0.94, 0.04], at: [0, 2.28, -10.39], color: 0xd8cdb0 });
  area.decor({ cylinder: [0.34, 0.01], at: [-0.3, 2.28, -10.36], turn: [90, 0, 0], color: 0x5a7fb5 });
  const title = area.sign({ at: [0.62, 2.28, -10.36], width: 0.9, height: 0.6, ink: '#2d2a26', line: 0.1, centred: true }, 'CRATER\nLAKE');
  const mark = area.group([0.05, 2.45, -10.34]);
  for (const turn of [45, -45]) area.decor({ parent: mark, box: [0.2, 0.04, 0.01], at: [0, 0, 0], turn: [0, 0, turn], color: 0xc4301f, glow: 0.8 });
  mark.visible = solved;
  if (solved) title.write('THE FALLING\nSTONE\nOld mine');

  async function project() {
    if (area.has('entrance.located')) return;
    if (!dials.every((dial, i) => Math.round(dial.value * 3) === DIALS[i].right)) {
      area.sound.play('thud', lever.part);
      area.remark('wrong');
      return;
    }
    mark.visible = true;
    title.write('THE FALLING\nSTONE\nOld mine');
    area.sound.play('click', mark);
    area.set('glyphs.decoded');
    area.set('entrance.located');
    area.check('read');
    gate.locked = false;
    area.note('trail', 'Take the mine trail to the falling stone.');
    await area.say('found');
  }

  // A spare sheet, for whoever left theirs behind.
  area.solid({ box: [0.8, 0.05, 0.6], at: [-2.6, TABLE - 0.025, -2.2], color: 0x7a5f40 });
  area.solid({ box: [0.12, 0.72, 0.12], at: [-2.6, 0.36, -2.2], color: 0x7a5f40 });
  area.item('glyph_sheet', [-2.6, TABLE + 0.005, -2.2], [-90, 0, 0]);

  // --- Dr. Okafor ---------------------------------------------------------------------------------------------------
  let met = solved;
  doctor.onTalk = async () => {
    if (area.has('entrance.located')) return area.say('after');
    if (!met) {
      met = true;
      await area.say('meet');
      area.note('balance', "Put a weight in each cup of Dr. Okafor's balance.");
      return;
    }
    if (!counted) return area.say('hint_balance');
    if (!state.evidence) return;
    return area.say(!state.dome ? 'open_it' : state.focused ? 'wrong' : 'dome_open');
  };
  area.zone({ name: 'arrive', at: [0, 1, 1], size: [10, 2, 3], once: true, onEnter: () => { if (!solved) area.remark('arrive'); } });
  addExamined(area);
}

/** A wheel with a knob to take hold of, facing south. */
function buildWheel(area: Area, parent: ReturnType<Area['group']>, radius: number) {
  area.solid({ parent, cylinder: [radius, 0.05], at: [0, 0, 0], turn: [90, 0, 0], color: DARK });
  area.decor({ parent, box: [radius * 1.7, 0.03, 0.02], at: [0, 0, 0.035], color: BRASS });
  area.solid({ parent, cylinder: [0.03, 0.1], at: [radius * 0.75, 0, 0.07], turn: [90, 0, 0], color: 0xc4553f });
}

/** A focus knob, facing east. */
function buildKnob(area: Area, parent: ReturnType<Area['group']>) {
  area.solid({ parent, cylinder: [0.11, 0.07], at: [0, 0, 0], turn: [0, 0, 90], color: DARK });
  area.decor({ parent, box: [0.02, 0.18, 0.03], at: [0.045, 0, 0], color: BRASS });
}

/** The mountain top, the lake far below, and the balloon Wally came in. */
function buildMountain(area: Area) {
  area.indoors({ dark: 0x42587a, fog: 260, light: 0.75, ambience: 'wind' });
  const sun = new DirectionalLight(0xffd9b0, 1.4);
  sun.position.set(-8, 10, 6);
  area.scene.add(sun);
  area.start = { at: [0, 0, 6], turn: 0 };

  area.solid({ box: [24, 4, 28], at: [0, -2, -2], color: 0x7d7a72 });
  area.ground('dirt', { at: [13.5, 0, 4], box: [3, 0.4, 3] });
  area.solid({ box: [3, 0.4, 3], at: [13.5, -0.2, 4], color: 0x8a7a62 });
  const rail = (x: number, y: number, z: number, width: number, depth: number) => area.solid({ box: [width, 1.1, depth], at: [x, y + 0.55, z], color: 0x6a5a45 });
  rail(0, 0, -16, 24, 0.1); rail(0, 0, 12, 24, 0.1); rail(-12, 0, -2, 0.1, 28);
  rail(12, 0, -6.5, 0.1, 19); rail(12, 0, 8.5, 0.1, 7);
  rail(13.5, 0, 2.55, 3, 0.1); rail(13.5, 0, 5.45, 3, 0.1); rail(15, 0, 4, 0.1, 3);
  area.sign({ at: [11.6, 1.5, 2.4], turn: -90, width: 1, height: 0.4, paper: '#d8cdb0', ink: '#2d2a26', line: 0.12, centred: true }, 'MINE TRAIL\n→');

  // Far below, to the west: the lake, perfectly round, with rings of light in it.
  area.decor({ cylinder: [46, 0.2], at: [-85, -30, -6], color: 0x1d3550 });
  for (const radius of [34, 22, 10]) {
    area.decor({ cylinder: [radius, 0.05], at: [-85, -29.85 + (34 - radius) * 0.01, -6], color: 0x4fc7b0, glow: 0.7 });
    area.decor({ cylinder: [radius - 1.2, 0.05], at: [-85, -29.84 + (34 - radius) * 0.01, -6], color: 0x1d3550 });
  }

  // The balloon, still tugging at its rope.
  for (const [x, z, width, depth] of [[0, -0.55, 1.2, 0.08], [0, 0.55, 1.2, 0.08], [-0.55, 0, 0.08, 1.02], [0.55, 0, 0.08, 1.02]]) {
    area.solid({ box: [width, 0.9, depth], at: [-4 + x, 0.45, 8 + z], color: 0x8a6d4a });
  }
  area.decor({ ball: 2.1, at: [-4, 5, 8], color: 0xc4553f });
  for (const x of [-4.5, -3.5]) area.decor({ box: [0.02, 2.3, 0.02], at: [x, 2.05, 8], color: 0xe9e2cc });
  area.trees([[-10, 10], [-9, -13], [9, -14], [10, 10], [8, 9]], { color: 0x4b5c42 });
}

/** The house under the dome, with the telescope pointing down out of the west window. */
function buildHouse(area: Area) {
  area.room({
    at: [0, 0, -6], size: [10, 3, 9], color: STONE_WALL, roof: false,
    gaps: [{ side: 'south', from: 4.3, width: 1.4 }, { side: 'west', from: 3.9, width: 1.2, low: 0.9, high: 2.4 }],
  });
  area.sign({ at: [0, 2.45, -1.4], width: 1.8, height: 0.4, paper: '#d8cdb0', ink: '#2d2a26', line: 0.11, centred: true }, 'OBSERVATORY\nPlease knock. Loudly.');

  // The telescope: eyepiece toward the room, the wide end out of the window and tipped down at the lake.
  area.solid({ box: [0.3, 1.2, 0.3], at: [-4, 0.6, -6], color: DARK });
  area.decor({ cylinder: [0.16, 2.6], at: [-4.5, 1.2, -6], turn: [0, 0, -78], color: 0xd8d4c8 });
  area.decor({ cylinder: [0.2, 0.3], at: [-5.77, 0.93, -6], turn: [0, 0, -78], color: BRASS });
  area.decor({ cylinder: [0.04, 0.2], at: [-3.18, 1.48, -6], turn: [0, 0, -78], color: BRASS });
}

/** The dome, with a slit to the west behind a shutter, and the stars that light up inside it. */
function buildDome(area: Area) {
  const slit = 0.22; // radians to each side
  const quarter = Math.PI / 2;
  const shell = (parent: ReturnType<Area['group']>, radius: number, from: number, length: number) => {
    const geometry = new SphereGeometry(radius, 32, 10, from, length, 0, quarter);
    parent.add(new Mesh(geometry, new MeshLambertMaterial({ color: 0xb9bec6 })), new Mesh(geometry.clone(), new MeshBasicMaterial({ color: 0x1b2233, side: BackSide })));
  };
  shell(area.group(DOME_AT), DOME, slit, Math.PI * 2 - slit * 2);
  const shutter = area.group(DOME_AT);
  shell(shutter, DOME + 0.04, -slit, slit * 2);

  const stars = new InstancedMesh(new IcosahedronGeometry(0.035, 0), new MeshBasicMaterial({ color: 0xffe9a8 }), MOST_STARS);
  const place = new Matrix4();
  for (let i = 0; i < MOST_STARS; i++) {
    // Spread evenly, in an order that fills the whole dome however many are lit. None sits on the slit.
    let around = (i * 2.39996) % (Math.PI * 2);
    if (around < 0.5 || around > Math.PI * 2 - 0.5) around += 1.1;
    const up = 0.08 + ((i * 0.754878) % 1) * 0.85;
    const flat = Math.sqrt(1 - up * up) * (DOME - 0.12);
    stars.setMatrixAt(i, place.makeTranslation(DOME_AT[0] - Math.cos(around) * flat, DOME_AT[1] + up * (DOME - 0.12), DOME_AT[2] + Math.sin(around) * flat));
  }
  stars.count = 0;
  stars.frustumCulled = false;
  area.scene.add(stars);
  return { shutter, stars };
}
