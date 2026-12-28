import { Object3D, Quaternion, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import { WOOD, type Prop } from '../../engine/physics';
import { addExamined } from './examine';

const ROCK = 0x6f6a62;
const DIRT = 0x7b7060;
const TIMBER = 0x8a6d4a;
const IRON = 0x4a4d52;
/** 300 kg in a ball a metre across. */
const BOULDER = { density: 573, bounce: 0.05, friction: 0.9 };
const BOULDER_HOME: V3 = [0, 1.701, 3.7];
const WEDGE_HOME: V3 = [0, 1.291, 3.08];
const PLANK: V3 = [0.55, 0.08, 2.4];
const CART_Z = 6.05;
/** Where the cart stops, against the boulder. */
const CART_END = 4.65;

/** Area 11. Roll a boulder through a humming wall. The pit in front of it has to be bridged first. */
export default function build(area: Area) {
  area.ground('stone');
  buildPlace(area);
  addExamined(area);
}

function buildPlace(area: Area) {
  const open = area.has('entrance.open');
  area.check('observatory.trail');
  area.indoors({ dark: 0x2a3142, fog: 55, light: 0.8, ambience: 'wind' });
  area.start = { at: [0, 0, 8.8], turn: 0 };
  buildCutting(area);
  buildCorridor(area);
  buildSkeleton(area);
  area.zone({ name: 'inside', at: [0, 1, -10.8], size: [3, 2, 1], once: true, onEnter: () => area.go('ring-hub') });
  if (open) return;

  area.zone({
    name: 'arrive', at: [0, 1, 8], size: [8, 2, 3], once: true,
    onEnter: () => { area.note('open', 'Break into the mine wall that hums.'); area.remark('arrive'); },
  });
  area.zone({ name: 'near_wall', at: [0, 1, -5.3], size: [3, 2, 1.2], once: true, onEnter: () => area.remark('hum') });
  area.breakable({
    name: 'wall', look: { box: [2, 2.4, 0.25], at: [0, 1.2, -6], color: 0x8fa3a0 }, strength: 600,
    onBreak: () => void broken(),
  });

  // --- The boulder and the three ways to free it --------------------------------------------------------------------
  const boulder = area.prop({ name: 'boulder', ball: 0.5, at: BOULDER_HOME, color: 0x8d857a, material: BOULDER, heavy: true });
  area.physics.fix(boulder, Infinity);
  const wedge = area.prop({ name: 'wedge', tag: 'wedge', box: [0.4, 0.18, 0.14], at: WEDGE_HOME, color: 0xc4553f, material: WOOD });
  area.physics.fix(wedge, Infinity);
  wedge.onRefuse = () => area.remark('wedge_tight');
  const beam = area.prop({ name: 'beam', tag: 'beam', box: [0.09, 0.09, 1.5], at: [-1.35, 1.246, 4.8], color: TIMBER, material: WOOD });
  beam.tip = new Vector3(0, 0, -0.75);

  const state = { home: true, hauling: false, fell: false };
  area.register('boulder_state', state);

  const release = (speed: number) => {
    if (!state.home) return;
    state.home = false;
    winch.moveTo(0); // the drum pays out as the boulder goes; it stays locked until it has stopped
    if (wedge.stuck) {
      // Whatever else moved the boulder, the wedge pops out of the way.
      area.physics.free(wedge);
      area.physics.moveTo(wedge, new Vector3(1.1, 1.35, 3.1));
    }
    area.physics.free(boulder);
    boulder.body.setLinvel(new Vector3(0, 0, -speed), true);
    area.sound.play('thud', boulder.mesh);
  };
  wedge.onFree = () => release(1.2);

  // The boulder leans on the wedge, so it takes the crowbar: claw on top of it, handle down.
  const pryWedge = area.pry({ name: 'wedge_spot', at: [0.1, 1.33, 2.98], axis: [1, 0, 0], tool: 'crowbar', onDone: () => area.physics.free(wedge) });
  area.item('crowbar', [-2.45, 0.93, 4.45], [0, 20, 0]);

  // Fit the end of the beam under the boulder, then heave on the other end.
  const lever = area.pry({
    name: 'lever_spot', at: [0, 1.27, 4.08], axis: [1, 0, 0], tool: 'beam', degrees: 30,
    onPush: (part) => {
      if (state.home) area.physics.moveTo(boulder, new Vector3(BOULDER_HOME[0], BOULDER_HOME[1], BOULDER_HOME[2] - 0.05 * part));
    },
    onDone: () => release(1.2),
  });

  const cart = area.group([0, 1.2, CART_Z]);
  area.mover(cart);
  area.solid({ parent: cart, box: [0.8, 0.45, 0.8], at: [0, 0.36, 0], color: IRON });
  for (const x of [-0.36, 0.36]) {
    for (const z of [-0.28, 0.28]) area.decor({ parent: cart, cylinder: [0.12, 0.08], at: [x, 0.13, z], turn: [0, 0, 90], color: 0x2b2d30 });
  }
  for (const [x, z] of [[-0.15, -0.1], [0.18, 0.12], [0, 0.2]]) area.decor({ parent: cart, ball: 0.17, at: [x, 0.62, z], color: ROCK });

  const brake = area.hinge({ name: 'brake', at: [1, 1.2, 5.6], axis: 'x', degrees: -55, heavy: 0.6, onOpen: () => void roll() });
  area.solid({ parent: brake.part, box: [0.06, 0.7, 0.06], at: [0, 0.35, 0], color: IRON });
  area.solid({ parent: brake.part, box: [0.1, 0.14, 0.1], at: [0, 0.75, 0], color: 0xc4553f });

  async function roll() {
    const from = cart.position.z;
    await area.animate(0.7, (part) => { cart.position.z = from + (CART_END - from) * part * part; });
    release(2);
  }

  // --- The winch, which puts everything back ------------------------------------------------------------------------
  const winch = area.crank({
    name: 'winch', at: [-2.77, 0.85, 4.5], axis: 'x', turns: 2, heavy: 0.5, start: 1, locked: true, onTurn: haul,
    onLocked: () => { if (state.home) area.remark('winch_idle'); },
  });
  area.solid({ parent: winch.part, cylinder: [0.26, 0.06], at: [0, 0, 0], turn: [0, 0, 90], color: IRON });
  area.decor({ parent: winch.part, box: [0.02, 0.48, 0.07], at: [-0.035, 0, 0], color: 0xc4553f });
  area.solid({ parent: winch.part, box: [0.2, 0.07, 0.07], at: [-0.13, 0.2, 0], color: 0x3d5a78 });
  area.solid({ box: [0.4, 0.9, 0.5], at: [-2.5, 0.45, 4.5], color: TIMBER });
  area.sign({ at: [-2.5, 0.6, 4.76], width: 0.36, height: 0.16, paper: '#d8cdb0', ink: '#2d2a26', line: 0.06, centred: true }, 'WINCH');

  /** Where the boulder was when the rope took hold of it. */
  const from = new Vector3();

  /** Each turn of the winch drags the boulder a bit further: up, across, and down into its cradle. */
  function haul(value: number) {
    if (state.home || winch.locked || (!state.hauling && value < 0.01)) return;
    if (!state.hauling) {
      state.hauling = true;
      area.remark('winch');
      area.physics.fix(boulder, Infinity);
      from.copy(boulder.mesh.position);
    }
    const home = new Vector3(...BOULDER_HOME);
    const top = Math.max(from.y, home.y) + 1.6;
    const path = [from, from.clone().setY(top), home.clone().setY(top), home];
    const along = Math.min(3, value * 3);
    const leg = Math.min(2, Math.floor(along));
    area.physics.moveTo(boulder, path[leg].clone().lerp(path[leg + 1], along - leg));
    if (value < 0.999) return;
    winch.locked = true;
    reset(wedge, WEDGE_HOME);
    cart.position.z = CART_Z;
    brake.moveTo(0);
    lever.reset();
    pryWedge.reset();
    state.home = true;
    state.hauling = false;
    state.fell = false;
  }

  function reset(prop: Prop, at: V3) {
    area.game.player.letGo(prop);
    area.physics.takeAway(prop);
    area.physics.moveTo(prop, new Vector3(...at), new Quaternion());
    area.physics.fix(prop, Infinity);
  }

  area.onUpdate(() => {
    // The winch can be turned again once the drum has stopped, unless the wall is already down.
    if (!state.home && winch.locked && winch.value < 0.001 && !area.has('entrance.open')) winch.locked = false;
    if (state.home || state.hauling || state.fell || boulder.mesh.position.y > -0.4) return;
    state.fell = true;
    area.note('pit', 'The boulder fell in the pit. Winch it back and bridge the hole.');
    area.remark('pit');
  });

  // --- The two planks over the pit ----------------------------------------------------------------------------------
  const plank = (name: string, at: V3) =>
    area.prop({ name, tag: 'plank', box: PLANK, at, color: 0xb08a55, material: WOOD });
  plank('plank_a', [-3.4, 0.041, -1]);
  // The second one is nailed up across the door of the powder shed.
  const nailed = plank('plank_b', [4.2, 1.1, -0.6]);
  area.physics.fix(nailed, Infinity);
  nailed.onRefuse = () => area.remark('nailed');
  area.pry({
    name: 'nails', at: [3.93, 1.11, 0.1], axis: [0, 0, 1], tool: 'crowbar',
    onPush: (part) => { if (nailed.stuck) area.physics.moveTo(nailed, new Vector3(4.2 - 0.06 * part, 1.1, -0.6)); },
    onDone: () => { nailed.onRefuse = undefined; area.physics.free(nailed); },
  });
  for (const [name, x] of [['plank_left', -0.29], ['plank_right', 0.29]] as const) {
    // Loose things do not hold the player up, so a laid plank gets a solid twin until it is pulled out again.
    const twin = new Object3D();
    twin.position.set(x, -0.041, -3.7);
    area.ground('wood', { at: [x, 0, -3.7], box: [PLANK[0], 0.23, PLANK[2]] });
    let floor: ReturnType<Area['makeSolid']> | null = null;
    area.socket({
      name, at: [x, -0.041, -3.7], accepts: 'plank', reach: 0.4,
      onFill: () => { floor = area.makeSolid(twin, { box: PLANK }); },
      onEmpty: () => { if (floor) area.physics.removeCollider(floor); floor = null; },
    });
  }

  async function broken() {
    area.set('entrance.open');
    for (const id of ['open', 'pit']) area.check(id);
    await area.wait(1.5);
    await area.say('broke');
    const answer = await area.choose(['I punched through ten feet of steel!', 'I rolled a rock at it. It fell down.']);
    const how = answer === 0 ? 'tall' : 'straight';
    area.progress.tell(how, 'PUNCHED THROUGH TEN FEET OF STEEL');
    await area.say(how);
  }
}

/** The open cutting in front of the mine: ground with a pit in it, rock all round, the ledge and its slope. */
function buildCutting(area: Area) {
  const ground = (box: V3, at: V3, color = DIRT) => area.solid({ box, at, color });
  ground([16, 2, 14.8], [0, -1, 4.6]);
  ground([16, 2, 9.4], [0, -1, -9.3]);
  for (const x of [-4.75, 4.75]) ground([6.5, 2, 1.8], [x, -1, -3.7]);
  ground([3, 1, 1.8], [0, -1.7, -3.7], 0x2e2a26);
  // Steps out of the pit, on the east side.
  for (let i = 0; i < 3; i++) ground([0.3, 0.3 * (i + 1), 1.8], [0.75 + i * 0.3, -1.2 + 0.15 * (i + 1), -3.7], ROCK);
  area.sign({ at: [-2.1, 0.7, -2.7], width: 0.7, height: 0.35, paper: '#d8cdb0', ink: '#7a1f14', line: 0.11, centred: true }, 'DANGER\nDEEP HOLE');
  area.solid({ box: [0.08, 0.6, 0.08], at: [-2.1, 0.3, -2.73], color: TIMBER });

  // Ledge, the steps up to it, and the slope down toward the wall.
  area.solid({ box: [3.6, 1.2, 3.6], at: [0, 0.6, 4.8], color: ROCK });
  for (let i = 0; i < 3; i++) area.solid({ box: [0.5, 0.3 * (i + 1), 1.2], at: [3.05 - i * 0.5, 0.15 * (i + 1), 4.8], color: ROCK });
  const [run, rise] = [3.8, 1.2];
  const tilt = Math.atan2(rise, run);
  const length = Math.hypot(run, rise);
  const [up, along] = [Math.cos(tilt), -Math.sin(tilt)];
  const turn: V3 = [(-tilt * 180) / Math.PI, 0, 0];
  area.solid({ box: [1.4, 0.2, length], at: [0, rise / 2 - 0.1 * up, 3 - run / 2 - 0.1 * along], turn, color: 0xa89572 });
  for (const x of [-0.75, 0.75]) area.solid({ box: [0.1, 0.2, length], at: [x, rise / 2 + 0.1 * up, 3 - run / 2 + 0.1 * along], turn, color: IRON });
  for (const x of [-0.28, 0.28]) area.decor({ box: [0.05, 0.02, 3.4], at: [x, 1.21, 4.8], color: IRON });

  // Rock all round. The north face has the humming wall in the middle.
  for (const x of [-7.5, 7.5]) area.solid({ box: [1, 4.5, 19], at: [x, 2.25, 3], color: ROCK });
  area.solid({ box: [16, 4.5, 1], at: [0, 2.25, 11.8], color: ROCK });
  for (const x of [-4.5, 4.5]) area.solid({ box: [7, 4.5, 0.6], at: [x, 2.25, -6.1], color: ROCK });
  area.solid({ box: [2, 2.1, 0.6], at: [0, 3.45, -6.1], color: ROCK });
  for (const x of [-1.15, 1.15]) area.decor({ box: [0.25, 2.5, 0.25], at: [x, 1.25, -5.75], color: TIMBER });
  area.decor({ box: [2.8, 0.25, 0.3], at: [0, 2.55, -5.75], color: TIMBER });
  area.sign({ at: [0, 2.95, -5.75], width: 1.4, height: 0.35, paper: '#4b3b28', ink: '#e9e2cc', line: 0.12, centred: true }, 'LUCKY STRIKE No. 2');

  // The powder shed, which the second plank is nailed to.
  area.solid({ box: [1.6, 2.2, 2.2], at: [5.05, 1.1, -0.6], color: 0x6d553c });
  area.decor({ box: [0.04, 1.8, 0.8], at: [4.24, 0.9, -0.6], color: 0x3f3124 });

  area.lamp([2.5, 3, 5], { strength: 9, reach: 10 });
  area.lamp([-2, 2.8, -3], { strength: 8, reach: 9 });
}

/** The clean passage behind the wall, with soft light. */
function buildCorridor(area: Area) {
  area.ground('metal', { at: [0, 0, -9.2], box: [2.8, 0.36, 5.6] });
  const clean = 0xcfd8d6;
  for (const x of [-1.5, 1.5]) area.solid({ box: [0.2, 2.6, 5.6], at: [x, 1.3, -9.2], color: clean });
  area.solid({ box: [3.2, 0.2, 5.6], at: [0, 2.7, -9.2], color: clean });
  area.solid({ box: [3.2, 2.6, 0.2], at: [0, 1.3, -12.1], color: clean });
  area.decor({ box: [2.8, 0.02, 5.6], at: [0, 0.005, -9.2], color: 0xb9c4c4 });
  for (const x of [-1.38, 1.38]) area.decor({ box: [0.03, 0.08, 5.4], at: [x, 2.2, -9.2], color: 0xbfeee6, glow: 0.9 });
  area.decor({ box: [1.4, 2.1, 0.05], at: [0, 1.05, -11.97], color: 0xbfeee6, glow: 0.7 });
  area.lamp([0, 2.3, -9.5], { color: 0xc8f0e8, strength: 5, reach: 7 });
}

/** A scout leader who got here first, and their last note. */
function buildSkeleton(area: Area) {
  const bone = 0xe6dfcb;
  const at = area.group([-4, 0, 7], 90);
  area.decor({ parent: at, box: [0.42, 0.55, 0.2], at: [0, 0.45, -0.1], turn: [-15, 0, 0], color: 0x8c7b4f });
  area.decor({ parent: at, box: [0.2, 0.1, 0.22], at: [0, 0.69, -0.1], color: 0xc4553f });
  area.decor({ parent: at, ball: 0.13, at: [0, 0.87, -0.12], color: bone });
  for (const x of [-0.045, 0.045]) area.decor({ parent: at, ball: 0.028, at: [x, 0.89, -0.01], color: 0x1c1c1c });
  area.decor({ parent: at, cylinder: [0.22, 0.025], at: [0, 0.98, -0.12], color: 0x6b5a35 });
  area.decor({ parent: at, cylinder: [0.12, 0.12], at: [0, 1.04, -0.12], color: 0x6b5a35 });
  for (const x of [-0.13, 0.13]) area.decor({ parent: at, box: [0.08, 0.08, 0.75], at: [x, 0.08, 0.3], color: bone });
  for (const x of [-0.29, 0.29]) area.decor({ parent: at, box: [0.06, 0.5, 0.06], at: [x, 0.4, -0.02], turn: [-30, 0, 0], color: bone });
  area.solid({ box: [0.5, 0.4, 0.5], at: [-3, 0.2, 7], color: ROCK });
  const note = area.page(
    { name: 'scout_note', at: [-3, 0.405, 7], turn: [-90, 90, 0] },
    'TROOP 9 LOG\n\nThe boulder is the way in.\nDay 1: boulder went in the hole.\nDay 2: boulder went in the hole.\nHave not tried planks. Planks are not in the handbook.\n\nTell no one about the humming.',
  );
  note.onGrab = () => area.remark('skeleton');
}
