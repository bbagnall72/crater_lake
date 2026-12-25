import { DirectionalLight, Vector3, type Fog, type Mesh } from 'three';
import type { Area } from '../../engine/area';
import { Daylight } from '../../engine/paint';
import { buildBlockage } from './blockage';
import { addCrows } from './crows';
import { addForest, addForestWall, Grove } from './forest';
import { addGorge } from './gorge';
import { addGround } from './ground';
import { addLake } from './lake';
import { AT_LAKE, AT_TREE, HAZE, START, SUN, TREE, WEATHER } from './layout';
import { addNature } from './nature';
import { makePaints } from './paints';
import { addSign } from './signs';
import { addSky } from './sky';
import { Pickup } from './truck';

/** Metres a second with the lever right forward. Steady and straight, so that nobody gets sick. */
const SPEED = 3.6;
const ACCELERATION = 1.4;
/** Seconds for the door to swing open before the player goes through it. */
const DOOR = 0.6;
/** The middle of the fence with the crows. */
const CROWS = 58;

/** What `build` puts in the scene is drawn only from this place on: before it, the forest and the fog hide it. */
function shownFrom<T>(area: Area, z: number, build: () => T): T {
  const before = new Set(area.scene.children);
  const made = build();
  const added = area.scene.children.filter((object) => !before.has(object));
  area.onUpdate(() => { for (const object of added) object.visible = area.game.player.head().z < z; });
  return made;
}

/** Area 2. The drive into town, which would rather Wally did not. A fallen tree has to be levered off the road and over a cliff. */
export default function build(area: Area) {
  area.indoors({ dark: HAZE, light: 0.85 });
  const fog = area.scene.fog as Fog;
  [fog.near, fog.far] = [14, 165];
  const sun = new DirectionalLight(0xfff6e8, 1.1);
  sun.position.set(...SUN).multiplyScalar(20);
  area.scene.add(sun);
  area.start = { at: [-0.47, 0, START - 0.17], turn: 0 };

  const daylight = new Daylight(1, new Vector3(...SUN));
  const paints = makePaints(area, daylight);
  const grove = new Grove();
  addGround(area, paints);
  addForest(grove);
  addForestWall(area, daylight);
  shownFrom(area, 100, () => addGorge(area, daylight, grove, paints));
  const clearFog = shownFrom(area, TREE - 8, () => addLake(area, grove, daylight, paints));
  addSky(area, daylight);

  const truck = new Pickup(area, [0, 0, START], { daylight, sun: SUN, weather: WEATHER }, () => void area.say('radio_off'));
  const state = { speed: 0, stopAt: AT_TREE, stopped: false };
  area.register('drive', state);
  area.register('pickup', truck);

  // --- Things on the way --------------------------------------------------------------------------------------------
  const signs = [
    addSign(area, daylight, 118, 'CRATER LAKE\n3 MILES', 'TURN\nBACK'),
    addSign(area, daylight, 84, 'CRATER LAKE\n3 MILES', 'TURN\nBACK'),
    addSign(area, daylight, 14, 'TURN\nBACK', 'WELCOME!'),
  ];
  let watching = false;
  const flock = addCrows(area, daylight, CROWS, () => (watching ? truck.group.position : null));
  const nature = addNature(area, () => (state.stopped ? 0 : 0.4 + (0.6 * state.speed) / SPEED));

  // The second and the third sign change right in front of the truck. The first one only when it is behind it.
  const events: [z: number, run: () => void][] = [
    [120, () => area.remark('sign_first')],
    [115, () => signs[0].flip()],
    [103, () => void area.say('whisper_home')],
    [91.5, () => { signs[1].flip(); void area.say('sign_second'); }],
    [77, () => area.sound.play('crows', flock, 1, 0.7, 9)],
    [70, () => { watching = true; void area.say('crows'); }],
    [CROWS + 2, () => { area.sound.play('crow_3', flock, 0.95, 0.7, 8); }],
    [42, () => void area.say('weather')],
    [21.5, () => { signs[2].flip(); void area.say('sign_third'); }],
    [-55, () => { clearFog(); void area.say('lake'); }],
  ];

  // --- Driving ------------------------------------------------------------------------------------------------------
  const motor = area.loop('engine_idle', truck.group, 3);
  const tyres = area.loop('tyres_dirt');
  let idle = 0;
  area.onUpdate((dt) => {
    truck.carry(dt);
    const part = state.speed / SPEED;
    motor.set(state.stopped ? 0 : 0.28 + 0.2 * truck.gas.value, 0.9 + 0.45 * part + 0.12 * truck.gas.value);
    tyres.set(0.4 * Math.min(1, part * 1.2), 0.75 + 0.3 * part);
    if (state.stopped) return;
    const left = truck.group.position.z - state.stopAt;
    const wish = Math.min(truck.gas.value * SPEED, Math.sqrt(2 * ACCELERATION * Math.max(0, left)));
    state.speed += Math.max(-ACCELERATION * 1.5 * dt, Math.min(ACCELERATION * dt, wish - state.speed));
    const moved = Math.min(left, state.speed * dt);
    // What lies in the bed rides along. What is dropped in the cab goes in the backpack, or it would lie on the road.
    for (const prop of [...area.physics.props]) {
      if (prop.held) continue;
      if (area.game.things.onTruck(prop)) area.physics.moveTo(prop, prop.mesh.position.clone().setZ(prop.mesh.position.z - moved));
      else if (prop.item && prop.taken && prop.mesh.position.distanceTo(area.game.player.feet()) < 1.5) area.game.sack.stow(prop);
    }
    truck.group.position.z -= moved;
    idle = state.speed > 0.1 ? 0 : idle + dt;
    if (idle > 14) {
      idle = 0;
      area.remark('gas');
    }
    while (events.length && truck.group.position.z < events[0][0]) events.shift()![1]();
    if (left < 0.05) void arrive();
  });

  async function arrive() {
    state.stopped = true;
    state.speed = 0;
    truck.gas.locked = true;
    truck.gas.moveTo(0);
    if (state.stopAt === AT_LAKE) return atTheLake();
    truck.driver.locked = false;
    area.note('tree', 'A tree blocks the road. Find a way to move it.');
    void area.until(() => truck.driver.value > 0.25).then(() => area.wait(DOOR)).then(() => truck.getOut()).then(() => truck.lock(false));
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

  buildBlockage(area, daylight, grove, async () => {
    nature.startle([4, 9, TREE - 6]);
    await area.say('rolled');
    // Back to the wheel by the driver's door.
    await area.until(() => truck.boarding);
    await area.wait(DOOR);
    await truck.getIn();
    truck.gas.locked = false;
    state.stopAt = AT_LAKE;
    state.stopped = false;
  });
  grove.finish(area, daylight, paints);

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
