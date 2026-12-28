import { Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { glyphWall } from '../../engine/glyphs';
import { Feel } from '../../engine/parts/motion';
import { STONE, WOOD, type Prop } from '../../engine/physics';
import { addExamined } from './examine';

const WALL = 0x5d6a70;
const FLOOR = 0x3f474c;
const TRIM = 0x6fd8c4;
const METAL_GREY = 0x8d989e;
const HIGH = 3.6;
const WIDE = 6;
const BALL_HOME: V3 = [-2.25, 0.982, -2.52];
const STAFF_HOME: V3 = [-1.2, 0.817, -1.1];
const STANDS = [2.2, 3.4, 4.6];
/** The order in which life left the lake, west to east. */
const ORDER = ['fish', 'frog', 'deer'] as const;
type Animal = (typeof ORDER)[number];

/** Area 12. A ball poked into a bucket lifts the west gate; three totems twisted home in the right order lift the east one. */
export default function build(area: Area) {
  area.ground('metal');
  area.indoors({ dark: 0x0d1215, fog: 45, light: 0.6, ambience: 'hum' });
  area.start = { at: [0, 0, 1.6], turn: 0 };
  buildHub(area);
  const west = buildArm(area, -1);
  const east = buildArm(area, 1);
  area.zone({ name: 'to_pods', at: west.beyond, size: [1.8, 2, 1.8], onEnter: () => area.go('pods') });
  area.zone({ name: 'to_core', at: east.beyond, size: [1.8, 2, 1.8], onEnter: () => area.go('core') });
  area.sign({ at: [-6.2, 2.7, -2.9], width: 1.1, height: 0.3, paper: '#16262a', ink: '#8ff0dc', line: 0.14, centred: true }, '<  SLEEPERS');
  area.sign({ at: [5.6, 2.7, -2.9], width: 1.1, height: 0.3, paper: '#16262a', ink: '#8ff0dc', line: 0.14, centred: true }, 'CONTROL  >');
  buildMender(area);
  buildBall(area, west.open);
  buildTotems(area, east.open);
  buildStory(area);
  addExamined(area);
}

function buildHub(area: Area) {
  area.solid({ box: [12, 0.4, WIDE], at: [0, -0.2, 0], color: FLOOR });
  area.solid({ box: [12, 0.3, WIDE], at: [0, HIGH + 0.15, 0], color: WALL });
  for (const z of [-3.15, 3.15]) {
    area.solid({ box: [12.3, HIGH, 0.3], at: [0, HIGH / 2, z], color: WALL });
    area.decor({ box: [12, 0.06, 0.02], at: [0, 3.1, z - Math.sign(z) * 0.16], color: TRIM, glow: 0.8 });
  }
  // The hatch the player came through, shut again.
  area.decor({ box: [1.4, 2.4, 0.06], at: [0, 1.2, 2.98], color: 0x2c3438 });
  area.decor({ ball: 0.07, at: [0.55, 1.2, 2.93], color: 0xc4553f, glow: 0.6 });
  area.lamp([0, 3.1, 0], { color: 0xcfeee6, strength: 9, reach: 12 });
  area.lamp([-3.3, 2.6, -1.2], { color: 0xbfe6ff, strength: 4, reach: 6 });
  area.lamp([3.4, 2.6, -1.2], { color: 0xffe2b0, strength: 4, reach: 6 });
}

/** One side of the ring: it bends away southwards to a gate, with a little more tunnel behind it. `side` is -1 west. */
function buildArm(area: Area, side: -1 | 1) {
  const length = 2.8;
  let [x, z] = [side * 6, 0];
  let gate!: ReturnType<Area['slider']>;
  let beyond: V3 = [0, 0, 0];
  [5, 15, 25, 35, 40].forEach((bend, i) => {
    const angle = (bend * Math.PI) / 180;
    const [dx, dz] = [side * Math.cos(angle), Math.sin(angle)];
    const [mx, mz] = [x + (dx * length) / 2, z + (dz * length) / 2];
    const turn: V3 = [0, -side * bend, 0];
    if (i === 4) {
      // The gate stands across the start of the last piece.
      gate = area.slider({
        name: side < 0 ? 'gate_pods' : 'gate_core', at: [x, 0, z], turn: turn[1], slide: [0, HIGH - 0.1, 0], locked: true,
        onLocked: () => area.remark('gate'),
      });
      area.solid({ parent: gate.part, box: [0.24, HIGH, WIDE], at: [0, HIGH / 2, 0], color: METAL_GREY });
      for (const y of [0.9, 1.8, 2.7]) area.decor({ parent: gate.part, box: [0.26, 0.05, WIDE - 0.8], at: [0, y, 0], color: TRIM, glow: 0.5 });
      beyond = [x + dx * 1.7, 1, z + dz * 1.7];
      area.solid({ box: [0.3, HIGH, WIDE], at: [x + dx * length, HIGH / 2, z + dz * length], turn, color: 0x1a2226 });
    }
    const long = length + 0.55;
    area.solid({ box: [long, 0.4, WIDE], at: [mx, -0.201, mz], turn, color: FLOOR });
    area.solid({ box: [long, 0.3, WIDE], at: [mx, HIGH + 0.151, mz], turn, color: WALL });
    for (const out of [-1, 1]) {
      const [ox, oz] = [-dz * out, dx * out];
      area.solid({ box: [long, HIGH, 0.3], at: [mx + ox * 3.15, HIGH / 2, mz + oz * 3.15], turn, color: WALL });
      area.decor({ box: [length, 0.06, 0.02], at: [mx + ox * 2.98, 3.1, mz + oz * 2.98], turn, color: TRIM, glow: 0.8 });
    }
    [x, z] = [x + dx * length, z + dz * length];
  });
  return { beyond, open: () => gate.moveTo(1) };
}

/** A machine that mends the south wall and takes no notice of anyone. */
function buildMender(area: Area) {
  const cart = area.group([-4, 0, 2.55]);
  area.decor({ parent: cart, box: [0.6, 0.4, 0.4], at: [0, 0.3, 0], color: 0xb9c2c6 });
  for (const x of [-0.22, 0.22]) area.decor({ parent: cart, ball: 0.1, at: [x, 0.1, 0], color: 0x2c3438 });
  area.decor({ parent: cart, ball: 0.06, at: [0, 0.55, -0.1], color: TRIM, glow: 1 });
  const arm = area.decor({ parent: cart, box: [0.05, 0.05, 0.4], at: [0.15, 0.75, 0.15], color: METAL_GREY });
  area.selectable({ name: 'mender', object: cart, label: 'Talk to the machine', action: () => area.remark('mender') });
  area.onUpdate(() => {
    cart.position.x = -4 * Math.cos(area.time * 0.12);
    arm.position.y = 0.75 + Math.sin(area.time * 5) * 0.06;
  });
}

/** Puzzle 1: a stone ball in a caged trough. Reach in through the slot with the staff and roll it into the bucket. */
function buildBall(area: Area, open: () => void) {
  const solved = area.has('hub.ball_solved');
  const bar = (x: number, low: number, high: number) => area.solid({ box: [0.022, high - low, 0.022], at: [x, (low + high) / 2, -2.4], color: METAL_GREY });
  // Trough, with a small lip that holds the ball where it starts.
  area.solid({ box: [2.65, 0.06, 0.24], at: [-3.275, 0.87, -2.52], color: METAL_GREY });
  area.solid({ box: [0.02, 0.012, 0.2], at: [-2.4, 0.906, -2.52], color: TRIM });
  // A step behind the ball, so that it can never end up against the end wall with no room for the staff behind it.
  area.solid({ box: [0.31, 0.06, 0.2], at: [-2.005, 0.93, -2.52], color: METAL_GREY });
  // The cage: solid under the trough, bars by the bucket and above, and a slot along the trough for the staff.
  area.solid({ box: [2.72, 0.95, 0.04], at: [-3.19, 0.475, -2.4], color: 0x4b565c });
  area.solid({ box: [3.3, 0.03, 0.04], at: [-3.5, 1.105, -2.4], color: TRIM });
  for (let i = 0; i < 6; i++) bar(-5.12 + i * 0.11, 0, 1.09);
  for (let i = 0; i < 29; i++) bar(-5.12 + i * 0.115, 1.12, 1.7);
  area.solid({ box: [3.35, 0.05, 0.62], at: [-3.5, 1.72, -2.69], color: 0x4b565c });
  area.solid({ box: [3.3, 1.7, 0.04], at: [-3.5, 0.85, -2.64], color: 0x39444a });
  for (const x of [-5.17, -1.83]) area.solid({ box: [0.05, 1.7, 0.6], at: [x, 0.85, -2.69], color: 0x4b565c });

  // The bucket hangs on a chain that runs up to the gate.
  const bucket = area.group([-4.85, 0.35, -2.52]);
  area.decor({ parent: bucket, box: [0.34, 0.03, 0.2], at: [0, 0, 0], color: 0x8a6d4a });
  for (const x of [-0.17, 0.17]) area.decor({ parent: bucket, box: [0.02, 0.26, 0.2], at: [x, 0.13, 0], color: 0x8a6d4a });
  area.decor({ parent: bucket, box: [0.012, 1.4, 0.012], at: [0, 0.96, -0.09], color: 0x2c3438 });
  area.decor({ box: [1.9, 0.015, 0.015], at: [-5.8, 2.3, -2.9], color: 0x2c3438 });

  const ball = area.prop({ name: 'ball', tag: 'ball', ball: 0.08, at: BALL_HOME, color: 0xd9a441, material: STONE, heavy: true });
  const staff = area.prop({ name: 'staff', tag: 'staff', box: [0.03, 0.03, 1.1], at: STAFF_HOME, color: 0xc9a25a, material: WOOD });
  for (const z of [-1.5, -0.7]) area.solid({ box: [0.12, 0.8, 0.06], at: [STAFF_HOME[0], 0.4, z], color: 0x4b565c });
  staff.onGrab = () => { if (!area.has('hub.ball_solved')) area.remark('staff'); };
  area.physics.onTouch(ball.collider, ({ other }) => {
    if (other !== staff) return;
    area.sound.play('click', ball.mesh);
    area.game.player.pulse(area.physics.handOf(staff), 0.6, 40);
  });
  const rolling = new Feel(area, ball.mesh, 'tick', 0.12); // one tick for every 12 cm it rolls
  const was = new Vector3(...BALL_HOME);

  let caught = false;
  const catchBall = (sink: number) => {
    bucket.position.y = 0.35 - sink;
    area.physics.moveTo(ball, new Vector3(-4.85, bucket.position.y + 0.1, -2.52));
  };
  const settle = () => {
    caught = true;
    area.physics.fix(ball, Infinity);
  };
  if (solved) {
    settle();
    catchBall(0.25);
    open();
  }
  area.onUpdate(() => {
    // The staff goes back to its rack if it ends up inside the cage.
    if (!staff.held && staff.mesh.position.z < -2.42) area.physics.sendHome(staff);
    if (caught) return;
    const at = ball.mesh.position;
    rolling.moved(at.x - was.x, staff.held ? area.physics.handOf(staff) : null);
    was.copy(at);
    // A slow ball drops almost straight down off the end of the trough, so the bucket takes anything that falls there.
    if (at.x < -4.45 && at.y < 0.8) {
      settle();
      area.sound.play('thud', bucket);
      void area.animate(1.4, (part) => catchBall(0.25 * part)).then(async () => {
        area.set('hub.ball_solved');
        area.check('pods_gate');
        area.sound.play('good', bucket);
        open();
        await area.say('ball_in');
      });
    } else if (at.y < 0.7) area.physics.sendHome(ball); // fell out of the trough the wrong way
  });
}

/** Puzzle 2: put the fish, the frog and the deer on their stands in the order written above them. */
function buildTotems(area: Area, open: () => void) {
  const solved = area.has('hub.totems_solved');
  const homes: Record<Animal, V3> = { fish: [7.4, 0.862, 1.6], frog: [-3.6, 0.862, 2.5], deer: [4.6, 0.862, 2.5] };
  const totems = {} as Record<Animal, Prop>;
  for (const animal of ORDER) {
    const [x, , z] = homes[animal];
    area.solid({ box: [0.4, 0.75, 0.4], at: [x, 0.375, z], color: 0x4b565c });
    totems[animal] = buildTotem(area, animal, solved ? [STANDS[ORDER.indexOf(animal)], 1.112, -2.4] : homes[animal]);
  }
  let done = solved;
  let wasFull = false;
  let fitted = false;
  const stands = STANDS.map((x, i) => {
    area.solid({ cylinder: [0.14, 1], at: [x, 0.5, -2.4], color: METAL_GREY });
    const word = glyphWall(ORDER[i].toUpperCase(), 0.8, 0.22);
    word.position.set(x, 2, -2.98);
    area.scene.add(word);
    // Turned about, so that the animal faces the player once it has been twisted half a turn home.
    const socket = area.socket({
      name: `stand_${i + 1}`, at: [x, 1.112, -2.4], turn: [0, 180, 0], accepts: 'totem',
      holds: solved ? totems[ORDER[i]] : undefined,
      onFill: () => {
        if (!fitted) area.remark('wiggles');
        fitted = true;
      },
    });
    // It clicks on loose, and is seated by twisting it clockwise. Twisting it back frees it again.
    const thread = area.screw({ name: `seat_${i + 1}`, socket, turns: 0.5, rise: 0.035 });
    return { socket, thread };
  });
  if (solved) open();
  area.onUpdate(() => {
    const full = stands.every((s) => s.socket.prop && s.thread.tight);
    if (full && !wasFull && !done) {
      if (stands.every((s, i) => s.socket.prop === totems[ORDER[i]])) {
        done = true;
        area.set('hub.totems_solved');
        area.check('core_gate');
        area.sound.play('good', totems.frog.mesh);
        open();
        area.remark('totems_in');
      } else {
        area.sound.play('bad', totems.frog.mesh);
        area.remark('wrong_order');
      }
    }
    wasFull = full;
  });
}

function buildTotem(area: Area, animal: Animal, at: V3): Prop {
  const color = { fish: 0x6f9fc0, frog: 0x7fa85f, deer: 0xb08a62 }[animal];
  const totem = area.prop({ name: animal, tag: 'totem', cylinder: [0.07, 0.22], at, color: 0x9a9384, material: STONE });
  const parent = totem.mesh;
  const piece = (look: { box?: V3; ball?: number; at: V3; turn?: V3 }) => area.decor({ parent, color, ...look });
  if (animal === 'fish') {
    piece({ box: [0.17, 0.08, 0.04], at: [0, 0.155, 0] });
    piece({ box: [0.06, 0.06, 0.02], at: [-0.1, 0.155, 0], turn: [0, 0, 45] });
    piece({ ball: 0.012, at: [0.05, 0.17, 0.025] });
  } else if (animal === 'frog') {
    piece({ box: [0.13, 0.06, 0.11], at: [0, 0.14, 0] });
    for (const x of [-0.04, 0.04]) piece({ ball: 0.028, at: [x, 0.19, 0.03] });
  } else {
    piece({ box: [0.06, 0.1, 0.06], at: [0, 0.16, 0] });
    for (const side of [-1, 1]) {
      piece({ box: [0.012, 0.13, 0.012], at: [side * 0.045, 0.26, 0], turn: [0, 0, -side * 30] });
      piece({ box: [0.012, 0.06, 0.012], at: [side * 0.085, 0.27, 0], turn: [0, 0, side * 40] });
    }
  }
  return totem;
}

/** The pictures on the wall, the arrival and the one conversation. */
function buildStory(area: Area) {
  const pictures = ['A MONK\n1250', 'A TRAPPER\n1790', 'A LADY\n1887', 'PICNICKERS\n1958'];
  pictures.forEach((text, i) => {
    area.sign({ at: [-1.4 + i * 0.6, 1.6, -2.98], width: 0.52, height: 0.62, paper: '#b9ad8c', ink: '#2d2a26', line: 0.07, centred: true, handwritten: true }, text);
  });
  const blank = area.decor({ box: [0.52, 0.62, 0.02], at: [1, 1.6, -2.98], color: 0xe9e2cc, glow: 0.35 });
  let told = false;
  area.selectable({
    name: 'blank', object: blank, label: 'Look at the blank picture', range: 3, enabled: () => !told,
    action: async () => {
      told = true;
      await area.say('mural');
      const answer = await area.choose(['"Hundreds of aliens, and they all knew my name!"', '"Somebody has been keeping pictures of us."']);
      const how = answer === 0 ? 'tall' : 'straight';
      area.progress.tell(how, 'ALIENS KNEW HIS NAME');
      await area.say(how);
    },
  });

  // A spare sheet of glyphs, for anyone who left theirs behind.
  area.solid({ box: [0.4, 0.75, 0.3], at: [1.3, 0.375, -1.9], color: 0x4b565c });
  area.item('glyph_sheet', [1.3, 0.756, -1.9], [-90, 0, 0]);

  area.zone({
    name: 'arrive', at: [0, 1, 0.8], size: [6, 2, 2.4], once: true,
    onEnter: () => {
      if (!area.has('hub.ball_solved')) area.note('pods_gate', 'Open the gate marked SLEEPERS.');
      if (!area.has('hub.totems_solved')) area.note('core_gate', 'Open the gate marked CONTROL.');
      if (!area.has('hub.ball_solved') && !area.has('hub.totems_solved')) area.remark('arrive');
    },
  });
}
