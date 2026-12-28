import { Quaternion, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { CLOTH, WOOD } from '../../engine/physics';
import { parkTruck } from '../../truck';
import { addExamined } from './examine';

const PLANK = 0x9a7a52;
const CRATE_AT: V3 = [2, 0, 0.95]; // the hinge line, at the far side from the path
const CRATE = 1.1;
const STICK_HOME: V3 = [-6, 0.526, 1];
const STICK_UP: V3 = [2.45, 0.29, 1.88];
const BAIT: V3 = [2, 0.02, 1.5];
const POST: V3 = [5, 1.0, 4.5];
const PATH_Z = 2.5;
/** Seconds a crate that nobody holds and nothing props stays in the air. */
const CRATE_FALLS = 12;

/** Area 8. Amos will not talk while the deputy walks by, so Wally catches the deputy in a crate. */
export default function build(area: Area) {
  area.ground('grass');
  const trusted = area.has('codger.trusts');
  area.outdoors({ sky: 0x87a5b8, ground: 0x6d7359, fog: 70, light: 0.85 });
  area.start = { at: [0, 0, 6.5], turn: 0 };
  parkTruck(area, [-2.2, 0, 5.9]);
  buildYard(area);

  const amos = area.character({ who: 'codger', at: [-3.5, 0, -2], turn: 20 });
  const deputy = area.character({ who: 'local', name: 'deputy', at: [9.5, 0, PATH_Z], turn: -90, notices: false });
  const state = { atBait: false, caught: false, met: false };
  area.register('trap', state);

  // --- The back gate to the balloon, and the way back to town -------------------------------------------------------
  const gate = area.hinge({ name: 'north_gate', at: [4, 0, -8], axis: 'y', degrees: 100, locked: true, heavy: 0.3, onLocked: () => area.remark('gate_locked') });
  area.solid({ parent: gate.part, box: [1.96, 0.9, 0.06], at: [1, 0.6, 0], color: PLANK });
  area.zone({ name: 'to_balloon', at: [5, 1, -9.6], size: [2, 2, 1.2], onEnter: () => area.go('balloon') });
  area.zone({ name: 'to_town', at: [0, 1, 9.6], size: [3, 2, 1.2], onEnter: () => area.go('main-street') });
  area.sign({ at: [6.6, 1.5, -7.9], width: 0.9, height: 0.35, paper: '#d8cdb0', ink: '#2d2a26', line: 0.12, centred: true }, 'BALLOON\nRIDES');

  if (trusted) {
    deputy.group.position.set(CRATE_AT[0], -0.75, CRATE_AT[2] + CRATE / 2);
    deputy.group.rotation.y = 0;
    buildCrate(area, 0);
    gate.locked = false;
    area.item('glyph_sheet', [-2.2, 0.756, -2.2], [-90, 0, 0]);
    deputy.onTalk = () => area.say('deputy_after');
    amos.onTalk = () => area.say('after');
    addExamined(area);
    return;
  }

  // --- The trap -----------------------------------------------------------------------------------------------------
  const crate = buildCrate(area, 0);
  const stick = area.prop({ name: 'stick', tag: 'stick_idle', box: [0.05, 0.58, 0.05], at: STICK_HOME, turn: [0, 0, 90], color: 0xc9a25a, material: WOOD });
  const string = area.prop({ name: 'string', tag: 'string', cylinder: [0.06, 0.08], at: [-2.2, 0.791, -2.2], color: 0xe9e2cc, material: CLOTH });
  const ticket = area.page({ name: 'ticket', at: [1.6, 1.104, 6.2], turn: [-90, 0, 0], size: [0.14, 0.22], handwritten: false }, 'PARKING TICKET\n\nExpired meter\n$2.00\n\nThank you and have a nice day!');
  ticket.tag = 'ticket';
  area.physics.fix(ticket, 0.1); // tucked under the mailbox clip: it has to be pulled out

  const line = area.group();
  cord(area, line, [STICK_UP[0], 0.5, STICK_UP[2]], POST);
  line.visible = false;
  let tied = false;
  let propped = false;

  const prop = area.socket({
    name: 'stick_spot', at: STICK_UP, accepts: 'stick', reach: 0.22,
    onWrong: (wrong) => { if (wrong === stick) area.remark('lift_first'); },
    onFill: () => {
      propped = true;
      prop.locked = true;
      knot.visible = true;
      crate.locked = true;
      crate.moveTo(1);
      line.visible = tied;
      area.remark('propped');
    },
  });

  // The string's end goes round the stick twice. It is a rope end only while the stick holds the crate up.
  const knot = area.group();
  area.tie({
    name: 'knot', parent: knot, at: [STICK_UP[0], 0.35, STICK_UP[2]], radius: 0.03, rope: 'rope', turns: 2,
    onTied: () => {
      tied = true;
      line.visible = true;
      pull.locked = false;
      handle.visible = true;
      area.remark('tied');
      void area.wait(0.6).then(() => area.remove(string));
    },
  });
  string.onGrab = () => area.remark(propped ? 'wind' : 'no_stick');

  area.socket({ name: 'bait_spot', at: BAIT, turn: [-90, 0, 0], accepts: 'ticket', reach: 0.3, onFill: () => area.remark('baited') });
  const baited = () => ticket.stuck > 0 && ticket.mesh.position.distanceTo(new Vector3(...BAIT)) < 0.05;

  const pull = area.slider({ name: 'string_pull', at: POST, slide: [0, 0, 0.4], locked: true, returns: true, onOpen: () => void spring() });
  const handle = area.solid({ parent: pull.part, box: [0.22, 0.06, 0.06], at: [0, 0, 0.06], color: 0xc4553f });
  handle.visible = false;

  async function spring() {
    if (!propped) return;
    propped = false;
    prop.locked = false;
    area.physics.free(stick);
    area.physics.moveTo(stick, new Vector3(...STICK_HOME), new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2));
    line.visible = false;
    knot.visible = false; // the knot goes with the stick
    crate.locked = false;
    crate.moveTo(0);
    area.sound.play('crash', crate.part);
    if (!state.atBait) { area.remark('missed'); return; }
    await caught();
  }

  // The crate is heavy. Left in the air with nothing under it, it comes down again.
  let loose = 0;
  area.onUpdate((dt) => {
    if (stick.stuck !== Infinity) stick.tag = crate.value > 0.6 ? 'stick' : 'stick_idle';
    string.tag = propped ? 'rope' : 'string';
    loose = !propped && !crate.held && crate.value > 0.05 ? loose + dt : 0;
    if (loose > CRATE_FALLS) { loose = 0; crate.moveTo(0); area.remark('crate_heavy'); }
  });

  // --- The deputy's round -------------------------------------------------------------------------------------------
  async function patrol() {
    const walk = async (x: number, z: number) => { await deputy.walkTo(x, z, 1.3); };
    for (let east = true; !state.caught; east = !east) {
      await area.wait(5);
      await walk(CRATE_AT[0], PATH_Z);
      if (state.caught) return;
      if (propped && baited()) {
        await walk(CRATE_AT[0], 2.2);
        deputy.group.rotation.y = Math.PI;
        await area.animate(0.8, (part) => { if (!state.caught) deputy.group.position.y = -0.55 * part; });
        state.atBait = propped;
        if (state.atBait) {
          await area.say('coming');
          if (state.caught) return;
          area.remark('now');
          await area.wait(5);
        }
        if (state.caught) return;
        state.atBait = false;
        deputy.group.position.y = 0;
        await walk(CRATE_AT[0], PATH_Z);
      }
      await walk(east ? -9.5 : 9.5, PATH_Z);
    }
  }

  async function caught() {
    state.atBait = false;
    state.caught = true;
    deputy.stop();
    deputy.group.position.set(CRATE_AT[0], -0.75, CRATE_AT[2] + CRATE / 2);
    deputy.group.rotation.y = 0;
    amos.onTalk = undefined;
    area.check('trap');
    if (!state.met) await meet();
    await area.say('caught');
    // He only asks about the motel if Wally has been there and seen it: main street leads here without it.
    if (area.has('motel.window_seen')) {
      await area.say('motel_ask');
      const answer = await area.choose(['She unscrewed her own head and winked at me with it!', 'She took off her hand, cleaned it, and put it back.']);
      const how = answer === 0 ? 'tall' : 'straight';
      area.progress.tell(how, 'HEAD UNSCREWED AND WINKED');
      await area.say(how);
    }
    await area.say('sheet');
    const sheet = area.item('glyph_sheet', [-2.2, 0.756, -2.2], [-90, 0, 0]);
    area.set('codger.trusts');
    area.check('amos');
    area.check('motel.amos');
    area.note('road', 'Take the balloon to the observatory. It is out of the back gate.');
    await area.say('road');
    // The gate opens once the sheet has been picked up, so that it is not left behind by accident.
    await area.until(() => !sheet || !!sheet.taken || area.progress.sack.includes('glyph_sheet'));
    gate.locked = false;
    deputy.onTalk = () => area.say('deputy_after');
    amos.onTalk = () => area.say('after');
  }

  async function meet() {
    if (state.met) return;
    state.met = true;
    await area.say('meet');
  }

  amos.onTalk = async () => {
    if (deputy.group.position.distanceTo(amos.group.position) < 6) return area.say('shh');
    if (state.met) return area.say('hint');
    await meet();
    await area.say('plan');
    area.note('trap', 'Trap the deputy: prop the crate on a stick, tie a string, bait it, pull.');
  };

  area.zone({
    name: 'arrive', at: [0, 1, 4], size: [16, 2, 3], once: true,
    onEnter: () => { area.note('amos', 'Get the old man to talk.'); area.remark('greet'); },
  });
  void patrol();
  addExamined(area);
}

/** A slatted crate, open underneath, that tips up about its far bottom edge. */
function buildCrate(area: Area, start: number) {
  const crate = area.hinge({ name: 'crate', at: CRATE_AT, axis: 'x', degrees: -32, heavy: 0.6, start });
  const part = crate.part;
  const [size, height, half] = [CRATE, 1.05, CRATE / 2];
  area.solid({ parent: part, box: [size, 0.05, size], at: [0, height, half], color: PLANK });
  for (const y of [0.12, 0.45, 0.78]) {
    for (const x of [-half + 0.02, half - 0.02]) area.solid({ parent: part, box: [0.04, 0.16, size], at: [x, y, half], color: PLANK });
    area.solid({ parent: part, box: [size, 0.16, 0.04], at: [0, y, 0.02], color: PLANK });
  }
  // The front has only a top rail, so that the trap has a mouth.
  area.solid({ parent: part, box: [size, 0.16, 0.04], at: [0, 0.95, size - 0.02], color: PLANK });
  for (const x of [-half + 0.04, half - 0.04]) {
    for (const z of [0.04, size - 0.04]) area.decor({ parent: part, box: [0.08, height, 0.08], at: [x, height / 2, z], color: 0x7a5f40 });
  }
  return crate;
}

/** A string from one point to another. */
function cord(area: Area, parent: ReturnType<Area['group']>, from: V3, to: V3) {
  const [a, b] = [new Vector3(...from), new Vector3(...to)];
  const mesh = area.decor({ parent, box: [0.012, 0.012, a.distanceTo(b)], at: a.clone().add(b).multiplyScalar(0.5).toArray(), color: 0xf3eedd });
  mesh.lookAt(b);
}

function buildYard(area: Area) {
  area.ground('dirt', { at: [0, 0, PATH_Z], box: [22, 0.4, 1] });
  const fence = (x: number, z: number, width: number, depth: number) => area.solid({ box: [width, 1.1, depth], at: [x, 0.55, z], color: 0x6a5a45 });
  // South: a gap for the way back to town.
  fence(-4.75, 8, 6.5, 0.1); fence(4.75, 8, 6.5, 0.1);
  // North: a gate at x 4 to 6.
  fence(-2, -8, 12, 0.1); fence(7, -8, 2, 0.1);
  // East and west, with a gap where the public footpath crosses, to Amos's great annoyance.
  for (const x of [-8, 8]) { fence(x, -3.1, 0.1, 9.8); fence(x, 5.6, 0.1, 4.8); }
  area.decor({ box: [22, 0.02, 1], at: [0, 0, PATH_Z], color: 0x857a66 });
  area.decor({ box: [2, 0.02, 7], at: [0, 0.002, 6.5], color: 0x857a66 });

  // Cabin with a shut door, a boarded window and garlic everywhere.
  area.room({ at: [-4, 0, -4.6], size: [4, 2.6, 3.2], color: 0x75583d, gaps: [] });
  area.decor({ box: [4.6, 0.12, 3.8], at: [-4, 2.78, -4.6], color: 0x4a3a2c });
  area.decor({ box: [0.9, 2, 0.04], at: [-4.6, 1, -2.9], color: 0x4f3b28 });
  area.decor({ box: [0.9, 0.7, 0.04], at: [-2.9, 1.5, -2.9], color: 0x2b2f33 });
  for (const turn of [20, -20]) area.decor({ box: [1.1, 0.12, 0.03], at: [-2.9, 1.5, -2.86], turn: [0, 0, turn], color: PLANK });
  for (let i = 0; i < 9; i++) {
    const x = -5.8 + i * 0.45;
    area.decor({ box: [0.01, 0.2, 0.01], at: [x, 2.35, -2.88], color: 0x8a8f70 });
    for (const [dx, y] of [[0, 2.24], [-0.05, 2.17], [0.05, 2.15]]) area.decor({ ball: 0.045, at: [x + dx, y, -2.88], color: 0xeae6d8 });
  }
  area.sign({ at: [-3.75, 1.5, -2.9], width: 0.6, height: 0.4, paper: '#d8cdb0', ink: '#7a1f14', line: 0.09, handwritten: true, centred: true }, 'NO DEPUTIES\nNO SALESMEN\nNO VAMPIRES');

  // Table, chopping block, woodpile, mailbox and the post the string runs to.
  area.solid({ box: [0.8, 0.05, 0.6], at: [-2.2, 0.725, -2.2], color: PLANK });
  area.solid({ box: [0.12, 0.7, 0.12], at: [-2.2, 0.35, -2.2], color: PLANK });
  area.solid({ box: [0.7, 0.5, 0.4], at: [-6, 0.25, 1], color: 0x7a5f40 });
  for (let i = 0; i < 9; i++) area.solid({ cylinder: [0.14, 0.9], at: [3.9 + (i % 5) * 0.29 + (i > 4 ? 0.14 : 0), i > 4 ? 0.39 : 0.14, 3.7], turn: [90, 0, 0], color: 0x8a6d4a });
  area.solid({ box: [0.1, 0.9, 0.1], at: [1.6, 0.45, 6.2], color: 0x6a5a45 });
  area.solid({ box: [0.3, 0.2, 0.4], at: [1.6, 1, 6.2], color: 0x3d5a78 });
  area.decor({ box: [0.16, 0.012, 0.02], at: [1.6, 1.112, 6.12], color: 0x9aa3ab });
  area.solid({ box: [0.1, 0.95, 0.1], at: [POST[0], 0.47, POST[2] - 0.08], color: 0x6a5a45 });

  const trees: [number, number][] = [];
  for (let i = 0; i < 80; i++) {
    const [x, z] = [-30 + ((i * 17.3) % 60), -30 + ((i * 11.7) % 60)];
    if ((Math.abs(x) > 11 || Math.abs(z) > 11) && Math.abs(z - PATH_Z) > 2 && !(Math.abs(x - 5) < 3 && z < 0) && !(Math.abs(x) < 3 && z > 0)) trees.push([x, z]);
  }
  area.trees(trees, { color: 0x4b5c42 });
}
