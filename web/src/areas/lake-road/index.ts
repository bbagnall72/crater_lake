import { DirectionalLight, Vector3, type Fog } from 'three';
import type { Area } from '../../engine/area';
import { roadMirrors } from '../../engine/mirror';
import { Daylight } from '../../engine/paint';
import { PICTURES as TREES } from '../../nature/pictures';
import { PICTURES as FIELDS } from '../roadside/pictures';
import { skyPulse } from '../roadside/pulse';
import { buildBlockage } from './blockage';
import { addCrows } from './crows';
import { addExamined } from './examine';
import { addForest, addForestWall, addGorgeForest, Grove } from './forest';
import { addGorge } from './gorge';
import { addGround } from './ground';
import type { Speedometer } from '../../truck/speedometer';
import type { TruckScreen } from '../../truck/screen';
import { addLake } from './lake';
import { AT_LAKE, AT_TREE, dropAt, FOREST, GORGE_ZONE, HAZE, LAKE_ZONE, LOOP, SHACK, START, START_X, SUN, TREE, TREE_APPROACH, WEATHER } from './layout';
import { MADE, RoadLoop } from './loop';
import { Motor } from './motor';
import { addNature } from './nature';
import { addEyes, addPuddle, addRockfall } from './omens';
import { makePaints } from './paints';
import { PICTURES } from './pictures';
import { addFireBoard, addGauge, addSign } from './signs';
import { addSky } from './sky';
import { Radio } from './radio';
import { HEAD, KEY_OFF, Pickup } from './truck';
import { wavingMan } from './wavingMan';
import { Fields } from './wheat';
import { vehicleRoad, type RoadObstacle } from './vehicleRoad';

/** Metres a second with the lever right forward: 22 miles an hour, as the speedometer says too. Steady, so that nobody gets sick. */
const SPEED = 10;
const ACCELERATION = 2;
/** Seconds for the door to swing open before the player goes through it. */
const DOOR = 0.6;
/** Metres from the tree's stopping place at which Wally speaks of getting out right away. Further off he gives it time: perhaps one only wants to look. */
const CLOSE = 12;
/** From here on, where the whole lake can be seen, stopping the truck is arriving. */
const LAKE_VIEW = AT_LAKE + 45;
/** The middle of the fence with the crows. */
const CROWS = 1076;
/** Where the road may flood, and where rocks fall. */
const [FLOOD, ROCKS] = [-152, 206];

/** What `build` puts in the scene is drawn only between these places: elsewhere the forest and the fog hide it. */
function shownBetween<T>(area: Area, south: number, north: number, build: () => T): T {
  const before = new Set(area.scene.children);
  const made = build();
  const added = area.scene.children.filter((object) => !before.has(object));
  let shown: boolean | null = null;
  area.onUpdate(() => {
    const { z } = area.game.player.head();
    const now = z < south && z > north;
    if (now !== shown) for (const object of added) object.visible = now;
    shown = now;
  });
  return made;
}

/**
 * Area 2. It starts on the same spot where area 1 ended, in the cab, and goes in one drive through the wheat into the forest.
 * The drive into town, which would rather Wally did not. The road is made of repeating stretches, and on each of them
 * something is wrong. In the middle a fallen tree has to be levered off the road and over a cliff. After that it gets dark.
 */
export default function build(area: Area) {
  area.indoors({ dark: HAZE, light: 0.85, ambience: 'none' });
  const fog = area.scene.fog as Fog;
  [fog.near, fog.far] = [14, 165];
  const sun = new DirectionalLight(0xfff6e8, 1.1);
  sun.position.set(...SUN).multiplyScalar(20);
  area.scene.add(sun);
  area.start = { at: [START_X + HEAD[0], 0, START + HEAD[2]], turn: 0 };

  const daylight = new Daylight(1, new Vector3(...SUN));
  const paints = makePaints(area, daylight);
  // The plain road, and the forests of its own that it has at the gorge and at the lake.
  const loop = new RoadLoop(area);
  addGround(area, paints, loop);
  addForestWall(area, paints, loop);
  const grove = new Grove();
  addForest(grove, MADE + LOOP, MADE);
  grove.finish(area, paints, loop);
  const gorgeGrove = new Grove(23);
  addForest(gorgeGrove, ...GORGE_ZONE);
  addGorgeForest(gorgeGrove);
  const gorgeObstacles: RoadObstacle[] = [];
  shownBetween(area, 250, -290, () => addGorge(area, daylight, gorgeGrove, paints, gorgeObstacles));
  const lakeGrove = new Grove(31);
  addForest(lakeGrove, LAKE_ZONE[0], AT_LAKE + 8);
  const lake = shownBetween(area, LAKE_ZONE[0] + 90, -1e4, () => addLake(area, lakeGrove, daylight, paints));
  addSky(area, paints);
  const fields = new Fields(area, paints, daylight);

  const eye = new Vector3(START_X + HEAD[0], HEAD[1], START + HEAD[2]);
  const level = { value: 0 };
  roadMirrors(area, {
    road: PICTURES.road, trees: TREES.forest, wheat: FIELDS.plants, forestAt: FOREST, eye, level, haze: fog.color, light: paints.day,
  });
  let cleared = false;
  const truck = new Pickup(area, [START_X, 0, START], { daylight, sun: SUN, weather: WEATHER }, () => void turnOn(), () => turnOff(), (volume) => radio.setVolume(volume), vehicleRoad(area, gorgeObstacles, () => cleared, () => rocks.positions()));
  truck.gas.locked = true;
  /**
   * `engine`: it runs, and that is up to whoever holds the key. `stopped`: the truck cannot be driven, because nobody sits in it
   * or something else goes on. `evening`: how late it is, from 0 to 1. It stays 0 until the tree is gone.
   */
  const state = { speed: 0, stopAt: AT_TREE, stopped: true, engine: false, evening: 0 };
  area.register('drive', state);
  area.register('pickup', truck);

  // --- One strange thing on every stretch ---------------------------------------------------------------------------
  addSign(area, paints, 1270, ['miles']);
  addSign(area, paints, 1174, ['miles']);
  let watching = false;
  const flock = shownBetween(area, CROWS + 165, CROWS - 100, () => addCrows(area, daylight, paints, CROWS, () => (watching ? truck.group.position : null)));
  addSign(area, paints, 984, ['bear'], { high: 1.75, scale: 0.9 });
  const fire = addFireBoard(area, paints, 494);
  const back = addSign(area, paints, 406, ['miles', 'back']);
  addSign(area, paints, ROCKS + 41, ['rocks'], { high: 1.8 });
  const rocks = addRockfall(area, paints, ROCKS, SPEED, () => void area.say('rocks'));
  addSign(area, paints, FLOOD + 14, ['flood'], { high: 1.8 });
  addGauge(area, paints, FLOOD + 3);
  addPuddle(area, paints, FLOOD, 15);
  const speed = addSign(area, paints, -246, ['speed', 'zero'], { high: 1.8, scale: 1.25 });
  addSign(area, paints, -344, ['miles']);
  addEyes(area, -350);
  const welcome = addSign(area, paints, -430, ['back', 'welcome']);
  const nature = addNature(area, () => (state.stopped ? 0 : 0.4 + (0.6 * state.speed) / SPEED), () => paints.dusk.value > 0.45, () => truck.group.position.z > FOREST);

  const { sound } = area;
  const screen = area.find<TruckScreen>('truck_screen');
  const speedometer = area.find<Speedometer>('speedometer');
  const radio = new Radio(area, screen);
  const events: [z: number, run: () => void][] = [
    [FOREST, () => screen.moveTo('forest')],
    [1284, () => area.remark('sign_first')],
    [1244, () => void area.say('whisper_home')],
    [1194, () => void area.say('sign_second')],
    [CROWS + 32, () => sound.play('crows', flock, 1, 0.7, 9)],
    [CROWS + 22, () => { watching = true; void area.say('crows'); }],
    [CROWS + 4, () => sound.play('crow_3', flock, 0.95, 0.7, 8)],
    [1000, () => void area.say('bears')],
    [938, () => void radio.retune()],
    [514, () => void area.say('fire')],
    [508.6, () => { sound.play('squeak', fire.group, 0.8); void fire.rise(); }],
    [420, () => { back.turn(); sound.play('squeak', back.group, 0.7, 0.5); void area.say('sign_back'); }],
    [FLOOD + 34, () => void area.say('flood')],
    [FLOOD + 9, () => sound.play('log_splash', truck.group, 1.45, 0.5, 6)],
    [-222, () => void area.say('speed')],
    [-237, () => { speed.turn(); sound.play('squeak', speed.group, 0.9, 0.5); }],
    [-326, () => void area.say('eyes')],
    [-415, () => { welcome.turn(); sound.play('squeak', welcome.group, 0.75, 0.5); void area.say('sign_third'); }],
    [-440, () => { lake.clear(); screen.moveTo('shore'); }],
    [-466, () => void area.say('lake')],
  ];
  events.sort(([a], [b]) => b - a);

  // --- Driving ------------------------------------------------------------------------------------------------------
  area.recordings('lake-road');
  const motor = new Motor(area, truck.group);
  area.register('motor', motor);
  const tyres = area.loop('tyres_dirt');
  const skidding = area.loop('tyres_dirt', truck.group, 8);
  let idle = 0;
  let verge = 0;
  let boarding = false;
  let [seated, trying, begun, seen] = [false, false, false, false];
  area.onUpdate((dt) => {
    // While the screen is still black, or it would go black once more for whoever is tall.
    if (!seated) truck.sit();
    seated = true;
    truck.carry(dt);
    truck.shake(trying ? area.time : null);
    const part = state.speed / SPEED;
    motor.update(dt, state.speed, state.engine ? (area.game.dialogue.busy ? 0.65 : 1) : 0, ACCELERATION, truck.motion.slip ? 0.95 : truck.power * Math.max(0, -truck.group.rotation.x) * 3);
    const fade = state.stopAt === AT_LAKE ? Math.min(1, Math.max(0, (truck.group.position.z - AT_LAKE) / 20)) : 1;
    // By the fallen tree one hears it from the cab.
    radio.update(state.engine, fade, truck.riding);
    tyres.set(Math.min(1, part * 1.2) * (0.4 + 0.4 * verge), 0.75 + 0.3 * part - 0.12 * verge);
    skidding.set(state.engine && truck.motion.slip && !state.stopped ? 1 : 0, 1.65);
    const { position } = truck.group;
    if (state.evening) state.evening = Math.max(state.evening, Math.min(1, 0.3 + (0.7 * (AT_TREE - position.z)) / 400));
    paints.evening(state.evening, position.x, position.z - 2.6, truck.heading);
    sun.intensity = 1.1 * (1 - 0.8 * state.evening);
    speedometer.show(state.speed, truck.parked && state.speed === 0);
    if (state.stopped) {
      if (truck.stepThroughDoor(dt, !truck.riding && !boarding)) boarding = true;
      return;
    }
    const before = position.z;
    const left = before - state.stopAt;
    truck.checkTakeover();
    if (truck.laneFollowing) {
      const wish = Math.min(state.engine ? truck.power * SPEED : 0, Math.sqrt(2 * ACCELERATION * Math.max(0, left)));
      state.speed += Math.max(-ACCELERATION * 1.5 * dt, Math.min(ACCELERATION * dt, wish - state.speed));
      state.speed = Math.min(state.speed, rocks.speedLimit(before, state.speed, dt, state.speed > 0));
      const speed = Math.min(state.speed, Math.max(0, left) / dt);
      verge = truck.drive(speed, dt, left);
      if (truck.motion.jammed) state.speed = 0;
      else truck.motion.speed = speed;
    } else {
      const forward = !truck.reversing && state.engine && truck.power > 0 && Math.cos(truck.heading) > 0.25;
      const trySpeed = forward ? Math.min(truck.power * SPEED, Math.max(0, truck.motion.speed) + ACCELERATION * dt) : 0;
      const limit = forward ? rocks.speedLimit(before, trySpeed, dt) : Infinity;
      verge = truck.manual(dt, state.engine, limit);
      state.speed = Math.abs(truck.motion.speed);
    }
    const goingOn = position.z < before && truck.motion.speed >= 0 && Math.cos(truck.heading) > 0.25;
    truck.group.localToWorld(eye.set(...HEAD));
    level.value = position.y;
    // The rough edge of the road is felt in the wheel.
    if (verge > 0.15 && part > 0.2 && truck.wheel.held) for (const hand of area.game.player.hands) if (hand.grip) area.game.player.pulse(hand.hold, 0.5 * verge, 25);
    if (verge > 0.6 && position.z < FOREST) area.remark('verge');
    idle = state.speed > 0 ? 0 : idle + dt;
    if (idle > 14 && state.engine && !atTree() && !truck.parked) {
      idle = 0;
      area.remark('gas');
    }
    while (goingOn && events.length && position.z < events[0][0]) events.shift()![1]();
    // Near the tree the driver's door opens whenever the truck stands still, and it can always be driven on.
    const travelLock = !(atTree() && state.speed === 0);
    truck.setTravelLock(travelLock);
    if (travelLock) truck.driver.moveTo(0);
    if (truck.stepThroughDoor(dt, !travelLock && truck.parked)) void getOut();
    else if (!travelLock && !seen && idle >= (left < CLOSE ? 0.7 : 3)) lookAtTree();
    // In sight of the lake the player stops wherever they like.
    const parkedByLake = state.stopAt === AT_LAKE && position.z <= LAKE_VIEW && idle >= 0.5 && (truck.auto || (truck.parked && Math.cos(truck.heading) > 0.7));
    if (parkedByLake || (truck.laneFollowing && state.stopAt === AT_LAKE && left < 0.05)) void atTheLake();
  });

  function atTree() {
    const { z } = truck.group.position;
    return z <= TREE_APPROACH && z > AT_TREE - 2;
  }

  /** The key is turned to the right. */
  async function turnOn() {
    if (state.engine || truck.key.locked) return;
    sound.play('pickup_start', truck.group, 1, 0.4);
    trying = true;
    if (!begun) return start();
    await area.wait(1);
    trying = false;
    state.engine = truck.key.value > KEY_OFF;
  }

  /** And back to the left. The truck rolls to a stop, and the radio goes off too. */
  function turnOff() {
    if (!state.engine) return;
    state.engine = false;
    sound.play('latch', truck.group, 0.8, 0.5);
  }

  /** The first time the sky has something to say about it. */
  async function start() {
    truck.key.locked = true;
    if (!area.has('pulse.seen')) await area.cutscene(async () => {
      await area.say('try_start');
      trying = false;
      sound.ambience('none');
      await area.wait(1.5);
      fields.busy = true;
      // A little lower than it was meant to be, or the roof of the cab would hide it.
      await skyPulse(area, fields, new Vector3(SHACK.x, -12, SHACK.z));
      fields.busy = false;
      area.set('pulse.seen');
      area.note('roadside.pulse', 'What was that light in the sky?');
      area.note('roadside.noise', 'Who are "they", and why do they hate noise?');
      await area.wait(1);
      await area.say('after_pulse');
      sound.play('pickup_start', truck.group, 1, 0.4);
      trying = true;
    });
    await area.wait(1.2);
    trying = false;
    begun = true;
    state.stopped = false;
    state.engine = true;
    truck.gas.locked = truck.key.locked = false;
    area.note('town', 'Get to Crater Lake.');
    await radio.introduce();
    await area.say('drive');
    await area.say('start');
  }

  function lookAtTree() {
    seen = true;
    if (cleared) return;
    area.note('tree', 'A tree blocks the road. Find a way to move it.');
    void area.say('tree');
  }

  function halt() {
    state.stopped = true;
    state.speed = 0;
    truck.haltDrive();
    truck.gas.moveTo(0);
    truck.gas.locked = true;
  }

  /** Out by the driver's door, and in again by it as often as one likes. The engine and the radio stay as they were left. */
  async function getOut() {
    halt();
    boarding = false;
    if (!seen) lookAtTree();
    await area.wait(DOOR);
    await truck.getOut();
    truck.lock(false);
    await area.until(() => boarding);
    await area.wait(DOOR);
    const later = cleared && !state.evening;
    await truck.getIn(() => { if (later) state.evening = 0.3; });
    truck.gas.locked = false;
    idle = 0;
    await area.until(() => truck.driver.value < 0.1);
    state.stopped = false;
    if (later) void area.say('late');
    if (!state.engine) void area.wait(6).then(() => { if (!state.engine) area.remark('key'); });
  }

  async function atTheLake() {
    halt();
    state.engine = false;
    area.set('town.reached');
    area.check('town');
    await area.wait(0.6);
    await area.say('round');
    await Promise.all([area.say('welcome'), fisherman.directTraffic()]);
    await area.wait(2);
    area.go('campground');
  }

  buildBlockage(area, paints, gorgeGrove, async () => {
    nature.startle([4, 9, TREE - 6]);
    // Back at the wheel it is later: see `getOut`.
    cleared = true;
    state.stopAt = AT_LAKE;
    await area.say('rolled');
  });
  addExamined(area, truck.group, () => !truck.riding, () => state.stopAt === AT_TREE);
  gorgeGrove.finish(area, paints);
  lakeGrove.finish(area, paints);

  // --- The cheerful man by the lake. He faces the place where the truck stops. ----------------
  const fisherman = wavingMan(area);
  const man = area.character({ who: 'local', at: [2.45, dropAt(AT_LAKE - 4.9), AT_LAKE - 4.9], turn: -32, notices: false, drawn: fisherman.drawn });

  area.game.dialogue.hearFrom('local', man.head, 30);

  void area.wait(1).then(() => area.say('seated'));
}
