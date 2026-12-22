import { Object3D, Vector3, type Mesh } from 'three';
import type { Area, V3 } from '../../engine/area';
import { STONE, WOOD, type Prop } from '../../engine/physics';
import { buildCab, SEAT } from './truck';
import { buildRoad, crows, lake, signPost } from './scenery';

/** Metres a second with the lever right forward. Steady and straight, so that nobody gets sick. */
const SPEED = 3.6;
const ACCELERATION = 1.4;
const START = 140;
const TREE = -20;
/** Where the truck pulls up: at the tree, and by the man at the lake. */
const AT_TREE = TREE + 7;
const AT_LAKE = -115;
const BARK = 0x57432f;
const CUT = 0xe3c58f;

/** Area 2. The drive into town, which would rather Wally did not. A fallen tree has to be levered off the road. */
export default function build(area: Area) {
  area.outdoors({ sky: 0x3d4466, ground: 0x4f5848, fog: 75, light: 0.5 });
  area.start = { at: [SEAT, 0, START], turn: 0 };
  buildRoad(area);
  const clearFog = lake(area);
  const cab = buildCab(area, [0, 0, START]);
  const truck = cab.group;
  const state = { speed: 0, stopAt: AT_TREE, stopped: false };
  area.register('drive', state);

  // --- Things on the way --------------------------------------------------------------------------------------------
  const signs = [
    signPost(area, 118, 'CRATER LAKE\n3 MILES', 'TURN\nBACK'),
    signPost(area, 84, 'CRATER LAKE\n3 MILES', 'TURN\nBACK'),
    signPost(area, 18, 'TURN\nBACK', 'WELCOME!'),
  ];
  let watching = false;
  crows(area, 58, () => (watching ? truck.position : null));

  // The radio comes on by itself, and turning it off makes no difference.
  const radio = area.crank({ name: 'radio_knob', parent: truck, at: [0.24, 0.87, -0.62], axis: 'z', turns: 0.5, onOpen: () => void area.say('radio_off') });
  area.solid({ parent: radio.part, cylinder: [0.028, 0.035], at: [0, 0, 0], turn: [90, 0, 0], color: 0xd9d9d9 });
  area.decor({ parent: radio.part, box: [0.008, 0.025, 0.008], at: [0, 0.015, 0.02], color: 0x9c2f22 });

  const events: [z: number, run: () => void][] = [
    [116, () => { signs[0].flip(); area.remark('sign_first'); }],
    [103, () => void area.say('whisper_home')],
    [82, () => { void area.say('sign_second'); signs[1].flip(); }],
    [68, () => { watching = true; void area.say('crows'); }],
    [40, () => void area.say('weather')],
    [16, () => { signs[2].flip(); void area.say('sign_third'); }],
    [-55, () => { clearFog(); area.sound.ambience('water'); void area.say('lake'); }],
  ];

  // --- Driving ------------------------------------------------------------------------------------------------------
  let chug = 0;
  let idle = 0;
  area.onUpdate((dt) => {
    if (state.stopped) return;
    // Taken hold of again every frame, before the truck moves: the player is placed only after the area is built, and
    // placed again when the headset goes on, and both of those end a ride.
    area.game.player.ride(truck);
    const left = truck.position.z - state.stopAt;
    const wish = Math.min(cab.gas.value * SPEED, Math.sqrt(2 * ACCELERATION * Math.max(0, left)));
    state.speed += Math.max(-ACCELERATION * 1.5 * dt, Math.min(ACCELERATION * dt, wish - state.speed));
    const moved = Math.min(left, state.speed * dt);
    // What lies in the bed rides along. What is dropped in the cab goes in the backpack, or it would lie on the road.
    for (const prop of [...area.physics.props]) {
      if (prop.held) continue;
      if (area.game.things.onTruck(prop)) area.physics.moveTo(prop, prop.mesh.position.clone().setZ(prop.mesh.position.z - moved));
      else if (prop.item && prop.taken && prop.mesh.position.distanceTo(area.game.player.feet()) < 1.5) area.game.sack.stow(prop);
    }
    truck.position.z -= moved;
    chug -= dt * (0.4 + state.speed / SPEED);
    if (chug < 0) {
      chug = 1.2;
      area.sound.play('engine', truck, 0.9 + state.speed / 12);
    }
    idle = state.speed > 0.1 ? 0 : idle + dt;
    if (idle > 14) {
      idle = 0;
      area.remark('gas');
    }
    while (events.length && truck.position.z < events[0][0]) events.shift()![1]();
    if (left < 0.05) void arrive();
  });

  async function arrive() {
    state.stopped = true;
    state.speed = 0;
    cab.gas.locked = true;
    cab.gas.moveTo(0);
    if (state.stopAt === AT_LAKE) return atTheLake();
    area.game.player.ride(null); // free to get out and walk
    cab.door.locked = false;
    area.note('tree', 'A tree blocks the road. Find a way to move it.');
    await area.say('tree');
  }

  async function atTheLake() {
    area.set('town.reached');
    area.check('town');
    await area.wait(1);
    await area.say('welcome');
    await area.wait(2);
    area.go('campground');
  }

  buildBlockage(area, async () => {
    // Back to the wheel once the road is clear.
    await area.say('rolled');
    await area.until(() => area.game.player.feet().distanceTo(new Vector3(SEAT, 0, AT_TREE)) < 0.5);
    await area.game.fade(() => area.game.player.placeAt(new Vector3(SEAT, 0, AT_TREE), 0));
    cab.door.moveTo(0);
    cab.door.locked = true;
    cab.gas.locked = false;
    state.stopAt = AT_LAKE;
    state.stopped = false;
  });

  // --- The cheerful man by the lake ---------------------------------------------------------------------------------
  const man = area.character({ who: 'local', at: [2.4, 0, AT_LAKE - 3], turn: -25 });
  man.group.traverse((part) => { if ((part as Mesh).isMesh && part.position.x > 0.26) part.visible = false; });
  const arm = area.group([0.27, 1.42, 0], 0, man.group);
  area.decor({ parent: arm, box: [0.1, 0.62, 0.12], at: [0, 0.3, 0], color: 0xa9b4bd });
  area.decor({ parent: arm, ball: 0.07, at: [0, 0.65, 0], color: 0xe3c4a0 });
  // He never stops.
  area.onUpdate(() => { arm.rotation.z = -0.5 + 0.35 * Math.sin(area.time * 5); });

  area.note('town', 'Get to Crater Lake.');
  void area.wait(1.5).then(() => area.say('start'));
}

/** The sawn tree, the sign that points the wrong way, and what it takes to roll the trunk off the road. */
function buildBlockage(area: Area, cleared: () => void) {
  // The trunk lies across the road. The group swings it aside, the log inside it rolls.
  const trunk = area.group([0, 0.42, TREE]);
  area.mover(trunk);
  const log = area.group([0, 0, 0], 0, trunk);
  area.decor({ parent: log, cylinder: [0.34, 9], at: [0, 0, 0], turn: [0, 0, 90], color: BARK });
  area.decor({ parent: log, cylinder: [0.3, 0.03], at: [4.51, 0, 0], turn: [0, 0, 90], color: CUT });
  for (const [x, lean] of [[-3, 35], [-1.6, -30], [2.4, 40]]) area.decor({ parent: log, cylinder: [0.07, 0.9], at: [x, 0.35, -0.25], turn: [-lean, 0, 20], color: BARK });
  // Nobody climbs over, and nothing gets thrown past by accident.
  const stop = new Object3D();
  stop.position.set(0, 1.5, TREE);
  const barrier = area.makeSolid(stop, { box: [10, 3, 0.7] });
  // Nor walks off back down the road.
  const behind = new Object3D();
  behind.position.set(0, 1.5, AT_TREE + 9);
  area.makeSolid(behind, { box: [10, 3, 0.4] });

  // The stump it was cut from.
  area.solid({ cylinder: [0.34, 0.55], at: [4.55, 0.27, TREE + 0.75], color: BARK });
  const face = area.decor({ cylinder: [0.31, 0.03], at: [4.55, 0.56, TREE + 0.75], color: CUT });
  area.decor({ cylinder: [0.6, 0.01], at: [4.3, 0.02, TREE + 1.2], color: 0xd2b27c });
  let looked = false;
  area.selectable({
    name: 'stump', object: face, label: 'Look at the stump',
    action: () => {
      if (looked) return;
      looked = true;
      area.note('sawn', 'Who sawed down the tree?');
      void area.say('sawn');
    },
  });

  // A detour sign that points into the rock. Turned by hand, it swings straight back.
  area.decor({ box: [0.1, 1.4, 0.1], at: [-3.4, 0.7, TREE + 3], color: 0x6a5a45 });
  const detour = area.hinge({ name: 'detour', at: [-3.4, 1.45, TREE + 3], axis: 'y', degrees: 160, returns: true, onOpen: () => area.remark('detour') });
  area.solid({ parent: detour.part, box: [0.8, 0.34, 0.04], at: [0, 0, 0.06], color: 0xd9a62e });
  area.sign({ parent: detour.part, at: [0, 0, 0.09], width: 0.74, height: 0.28, paper: '#d9a62e', ink: '#1b1b1b', line: 0.09, centred: true }, '←  DETOUR');

  // The branch that broke off, and a rock to rest it on.
  const rockHome: V3 = [2.6, 0.112, TREE + 2.6];
  const rock = area.prop({ name: 'rock', tag: 'rock', box: [0.24, 0.22, 0.24], at: rockHome, color: 0x8d857a, material: STONE });
  const branch = area.prop({ name: 'branch', tag: 'branch', box: [0.09, 0.09, 1.7], at: [-1.7, 0.047, TREE + 2.3], color: 0x7a5b3a, material: WOOD });
  branch.tip = new Vector3(0, 0, -0.85);
  branch.onGrab = () => area.remark('branch');

  const lever = area.pry({
    name: 'lever_spot', at: [0, 0.31, TREE + 0.45], axis: [1, 0, 0], tool: 'branch', degrees: 30,
    onPush: (part) => { trunk.position.y = 0.42 + 0.14 * part; },
    onDone: () => void roll(),
  });
  lever.done = true; // nothing to push against until the rock is there
  const pivot = area.socket({
    name: 'pivot', at: [0, rockHome[1], TREE + 0.55], accepts: 'rock', reach: 0.35,
    onFill: () => {
      pivot.locked = true;
      lever.done = false;
      area.remark('rock_set');
    },
  });
  // A scuff on the road shows where the trunk can be got at.
  area.decor({ box: [0.5, 0.005, 0.5], at: [0, 0.018, TREE + 0.55], color: 0x2f2d2a });
  area.zone({
    name: 'at_trunk', at: [0, 1, TREE + 1.2], size: [6, 2, 1.6],
    onEnter: () => { if (lever.done && area.game.player.held.includes(branch)) area.remark('branch_early'); },
  });

  // Nothing can be lost: whatever ends up past the tree or over the bank comes back.
  area.onUpdate(() => {
    for (const prop of [rock, branch] as Prop[]) {
      const { x, z } = prop.mesh.position;
      if (!prop.held && (z < TREE - 0.3 || z > AT_TREE + 8.8 || Math.abs(x) > 5)) area.physics.moveTo(prop, prop.home, prop.homeTurn);
    }
  });

  async function roll() {
    area.physics.removeCollider(barrier);
    area.sound.play('crash', trunk);
    area.check('tree');
    // It rolls off the lever, then swings round to lie along the left bank.
    await area.animate(2.5, (part) => {
      const eased = part * part * (3 - 2 * part);
      trunk.position.set(-4.3 * eased, 0.56 - 0.22 * eased, TREE - 6 * eased);
      trunk.rotation.y = (eased * Math.PI) / 2;
      log.rotation.x = -eased * Math.PI * 3;
    });
    area.sound.play('thud', trunk);
    area.sound.play('good');
    cleared();
  }
}
