import { BufferGeometry, DirectionalLight, Group, MathUtils, Mesh, Vector2, Vector3, type Fog } from 'three';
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
import { addLookoutTerrain } from './lookoutTerrain';
import { AT_LAKE, AT_TREE, FOREST, GORGE_ZONE, HAZE, LAKE_ZONE, LOOP, SHACK, START, START_X, SUN, TREE, TREE_APPROACH, WEATHER } from './layout';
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
import { MAN_Z, wavingMan } from './wavingMan';
import { Fields } from './wheat';
import { vehicleRoad, type RoadObstacle } from './vehicleRoad';
import { addShoreCabins } from './shoreCabins';
import { addShoreScenery, addShoreSigns } from './shoreScenery';
import { addCanyon } from './canyon';
import { CampArrival } from './campArrival';
import { CAMP_GATE, CAMPGROUND_ENTRANCE, CAMPGROUND_END, CAMPGROUND_TURN, DESCENT, FORK_Z, inCampLot, inCampRoad, junctionSpeed, LAKE_LEVEL, roadPoint, SHORE_END, SHORE_HIDDEN, shorePosition } from './shoreRoute';

/** Metres a second with the lever right forward: 22 miles an hour, as the speedometer says too. Steady, so that nobody gets sick. */
const SPEED = 10;
const ACCELERATION = 2;
/** Metres from the tree's stopping place at which Wally speaks of getting out right away. Further off he gives it time: perhaps one only wants to look. */
const CLOSE = 12;
/** The middle of the fence with the crows. */
const CROWS = 1076;
/** Where the road may flood, and where rocks fall. */
const [FLOOD, ROCKS] = [-152, 206];
const PULSE_NOTES = [
  ['roadside.pulse', 'What was that light in the sky?'],
  ['roadside.noise', 'Who are "they", and why do they hate noise?'],
] as const;
const TOWN_NOTE = 'Get to Crater Lake.';
const TREE_NOTE = 'A tree blocks the road. Find a way to move it.';

/** What `build` puts in the scene is drawn only between these places: elsewhere the forest and the fog hide it. */
function shownBetween<T>(area: Area, south: number, north: number, build: () => T, allow = () => true, lakeScenery = false): T {
  const before = new Set(area.scene.children);
  const made = build();
  const added = area.scene.children.filter((object) => !before.has(object));
  if (lakeScenery) for (const object of added) object.userData.lakeScenery = true;
  let shown: boolean | null = null;
  area.onUpdate(() => {
    const { z } = area.game.player.head();
    const now = z < south && z > north && allow();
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
  area.scene.add(sun, sun.target);
  const midway = area.from === 'tree' || area.from === 'man';
  const pastTree = area.from === 'man';
  const [x, z] = midway ? [0, pastTree ? MAN_Z + 100 : TREE + 120] : [START_X, START];
  area.start = { at: [x + HEAD[0], 0, z + HEAD[2]], turn: 0 };

  const daylight = new Daylight(1, new Vector3(...SUN));
  const paints = makePaints(area, daylight);
  // The plain road, and the forests of its own that it has at the gorge and at the lake.
  const loop = new RoadLoop(area);
  addGround(area, paints, loop);
  addForestWall(area, paints, loop);
  const grove = new Grove(17, false, false, true);
  addForest(grove, MADE + LOOP, MADE);
  grove.finish(area, paints, loop);
  const gorgeGrove = new Grove(23);
  addForest(gorgeGrove, ...GORGE_ZONE);
  addGorgeForest(gorgeGrove);
  const gorgeObstacles: RoadObstacle[] = [];
  shownBetween(area, 250, -290, () => addGorge(area, daylight, gorgeGrove, paints, gorgeObstacles));
  const lakeGrove = new Grove(31, false, true);
  addForest(lakeGrove, LAKE_ZONE[0], AT_LAKE + 8, 920);
  const lake = shownBetween(area, LAKE_ZONE[0] + 90, -1e4, () => addLake(area, paints), () => {
    const eye = area.game.player.head();
    return (shorePosition(eye.x, eye.z, false)?.at ?? -Infinity) < SHORE_HIDDEN;
  }, true);
  area.register('lake', lake);
  addLookoutTerrain(area, paints);
  addShoreSigns(area, paints);
  addShoreCabins(area, paints);
  const fields = new Fields(area, paints, daylight, z);
  const approach = new Group();
  area.scene.add(approach);
  addShoreScenery(area, paints, approach);
  addCanyon(area, paints, approach);
  const sky = addSky(area, paints);

  const eye = new Vector3(x + HEAD[0], HEAD[1], z + HEAD[2]);
  const level = { value: 0 };
  const roadShift = new Vector2();
  roadMirrors(area, {
    road: PICTURES.road, trees: TREES.forest, wheat: FIELDS.plants, forestAt: FOREST, eye, level, roadShift, haze: fog.color, light: paints.day,
  });
  let cleared = pastTree;
  const truck = new Pickup(area, [x, 0, z], { daylight, sun: SUN, weather: WEATHER }, () => void turnOn(), () => turnOff(), (volume) => radio.setVolume(volume), vehicleRoad(area, gorgeObstacles, () => cleared, () => rocks.positions(),
    () => -Infinity, () => camp.ready ? Infinity : CAMP_GATE - 0.2));
  truck.gas.locked = !midway;
  if (midway) truck.key.setPosition(0.5);
  /**
   * `engine`: it runs, and that is up to whoever holds the key. `stopped`: the truck cannot be driven, because nobody sits in it
   * or something else goes on. `evening`: how late it is, from 0 to 1. It stays 0 until the tree is gone.
   */
  const state = { speed: 0, stopAt: pastTree ? AT_LAKE : AT_TREE, stopped: !midway, engine: midway, evening: pastTree ? 1 : 0, night: 0 };
  area.register('drive', state);
  area.register('pickup', truck);
  const camp = new CampArrival(area, sky, approach, sun);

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
  addEyes(area, paints, -350);
  const welcome = addSign(area, paints, -430, ['back', 'welcome']);
  const nature = addNature(area, () => (state.stopped ? 0 : 0.4 + (0.6 * state.speed) / SPEED), () => paints.dusk.value > 0.45, () => truck.group.position.z > FOREST);

  const { sound } = area;
  const screen = area.find<TruckScreen>('truck_screen');
  const speedometer = area.find<Speedometer>('speedometer');
  const radio = new Radio(area, screen);
  const events: [z: number, run: () => void, restore?: () => void][] = [
    [FOREST, () => screen.moveTo('forest'), () => screen.moveTo('forest')],
    [1284, () => area.remark('sign_first')],
    [1244, () => void area.say('whisper_home')],
    [1194, () => void area.say('sign_second')],
    [CROWS + 32, () => sound.play('crows', flock, 1, 0.7, 9)],
    [CROWS + 22, () => { watching = true; void area.say('crows'); }],
    [CROWS + 4, () => sound.play('crow_3', flock, 0.95, 0.7, 8)],
    [1000, () => void area.say('bears')],
    [938, () => void radio.retune(), () => radio.resumeAM()],
    [514, () => void area.say('fire')],
    [508.6, () => { sound.play('squeak', fire.group, 0.8); void fire.rise(); }, fire.raised],
    [420, () => { back.turn(); sound.play('squeak', back.group, 0.7, 0.5); void area.say('sign_back'); }, back.turn],
    [FLOOD + 34, () => void area.say('flood')],
    [FLOOD + 9, () => sound.play('log_splash', truck.group, 1.45, 0.5, 6)],
    [-222, () => void area.say('speed')],
    [-237, () => { speed.turn(); sound.play('squeak', speed.group, 0.9, 0.5); }, speed.turn],
    [-326, () => void area.say('eyes')],
    [-415, () => { welcome.turn(); sound.play('squeak', welcome.group, 0.75, 0.5); void area.say('sign_third'); }, welcome.turn],
    [-440, () => { lake.clear(); screen.moveTo('shore'); }],
    [-466, () => void area.say('lake')],
    [-491, () => void area.say('round')],
  ];
  events.sort(([a], [b]) => b - a);
  if (midway) {
    while (events.length && z < events[0][0]) events.shift()![2]?.();
    rocks.settle();
    area.set('pulse.seen');
    for (const [id, text] of PULSE_NOTES) area.progress.note(id, text);
    area.progress.note('lake-road.town', TOWN_NOTE);
    if (pastTree) {
      area.progress.note('lake-road.tree', TREE_NOTE);
      area.progress.check('lake-road.tree');
      area.progress.note('lake-road.sawn', 'Who sawed down the tree?');
    }
  }

  // --- Driving ------------------------------------------------------------------------------------------------------
  area.recordings('lake-road');
  const shoreEvents: [at: number, run: () => void][] = [
    [111, () => void area.say('downhill')],
    [DESCENT + 45, () => void area.say('shore')],
    [CAMPGROUND_TURN - 15, () => void area.say('camp_turn')],
  ];
  const motor = new Motor(area, truck.group);
  area.register('motor', motor);
  const tyres = area.loop('tyres_dirt');
  const skidding = area.loop('tyres_dirt', truck.group, 8);
  let idle = 0;
  let verge = 0;
  let arriving = false;
  let [seated, trying, begun, seen] = [false, false, midway, pastTree];
  area.onUpdate((dt) => {
    // The incoming player is put in the same seat as at the shack.
    const first = !seated;
    if (first) truck.sit();
    seated = true;
    truck.carry(dt);
    truck.shake(trying ? area.time : null);
    const part = state.speed / SPEED;
    motor.update(dt, state.speed, state.engine ? (area.game.dialogue.busy ? 0.65 : 1) : 0, ACCELERATION, truck.motion.slip ? 0.95 : truck.power * Math.max(0, -truck.group.rotation.x) * 3);
    // By the fallen tree one hears it from the cab. It plays through the lookout and along the lake.
    radio.update(state.engine, 1, truck.riding);
    tyres.set(Math.min(1, part * 1.2) * (0.4 + 0.4 * verge), 0.75 + 0.3 * part - 0.12 * verge);
    skidding.set(state.engine && truck.motion.slip && !state.stopped ? 1 : 0, 1.65);
    const { position } = truck.group;
    if (state.evening) state.evening = Math.max(state.evening, Math.min(1, 0.3 + (0.7 * (AT_TREE - position.z)) / 400));
    const beforeLane = cleared ? shorePosition(position.x, position.z, false) : undefined;
    if (beforeLane) {
      const descent = Math.min(1, Math.max(0, beforeLane.at / 270));
      const endOfCabins = (SHORE_END - 270) / 900;
      const shore = beforeLane.at < SHORE_END ? Math.max(0, (beforeLane.at - 270) / 900)
        : MathUtils.lerp(endOfCabins, 1, MathUtils.clamp((beforeLane.at - SHORE_END) / (CAMPGROUND_ENTRANCE - SHORE_END), 0, 1));
      state.night = Math.max(state.night, 0.7 * descent + 0.3 * shore);
    }
    const lamps = truck.headlights.update(dt, truck.key.value >= KEY_OFF, state.evening, midway && first);
    paints.evening(state.evening, state.night);
    paints.beam.set(position, truck.heading, truck.group.rotation.x, lamps);
    truck.cabLight.update(dt, lamps > 0);
    const feet = truck.riding ? position : area.game.player.feet();
    const station = truck.riding ? beforeLane?.at : cleared ? shorePosition(feet.x, feet.z, false)?.at : undefined;
    if (cleared) {
      camp.update(station ?? -20, dt, truck, lamps);
      // The last glimpse of it between the trees thins out, so that nothing vanishes at once.
      lake.fade(MathUtils.smoothstep(station ?? 0, SHORE_HIDDEN - 16, SHORE_HIDDEN - 3));
      fog.far = MathUtils.lerp(165, 102, MathUtils.smoothstep(station ?? 0, SHORE_HIDDEN - 36, SHORE_HIDDEN));
    }
    sun.intensity = 1.1 * (1 - 0.8 * state.evening) * (1 - 0.68 * state.night);
    speedometer.show(state.speed, truck.parked && state.speed === 0);
    const interlock = state.speed === 0 && truck.doorInterlock;
    if (interlock) {
      truck.haltDrive();
      for (const hand of area.game.player.hands) {
        if (hand.grip?.on !== truck.gas.part) continue;
        hand.grip.release();
        hand.grip = null;
      }
      truck.gas.moveTo(0);
    }
    truck.gas.locked = state.stopped || interlock;
    const before = position.z;
    const at = beforeLane?.at ?? FORK_Z - before;
    const atGate = at > CAMP_GATE - 35 && !camp.ready;
    const left = cleared ? (atGate ? CAMP_GATE - 3.65 : CAMPGROUND_END) - at : before - state.stopAt;
    if (!state.stopped && !interlock) truck.checkTakeover();
    if (state.stopped || interlock) {
      state.speed = 0;
    } else if (truck.laneFollowing) {
      const power = state.engine ? truck.power * SPEED : 0;
      const wish = Math.min(cleared ? junctionSpeed(at, power) : power, Math.sqrt(2 * ACCELERATION * Math.max(0, left)));
      state.speed += Math.max(-ACCELERATION * 1.5 * dt, Math.min(ACCELERATION * dt, wish - state.speed));
      state.speed = Math.min(state.speed, rocks.speedLimit(before, state.speed, dt, state.speed > 0));
      const speed = Math.min(state.speed, Math.max(0, left) / dt);
      verge = truck.drive(speed, dt, left);
      state.speed = truck.motion.jammed ? 0 : speed;
      truck.motion.speed = state.speed;
    } else {
      const forward = !truck.reversing && state.engine && truck.power > 0 && Math.cos(truck.heading) > 0.25;
      const trySpeed = forward ? Math.min(truck.power * SPEED, Math.max(0, truck.motion.speed) + ACCELERATION * dt) : 0;
      const limit = atGate && at > CAMP_GATE - 26 ? Math.sqrt(2 * ACCELERATION * Math.max(0, left))
        : forward ? rocks.speedLimit(before, trySpeed, dt) : Infinity;
      verge = truck.manual(dt, state.engine, limit);
      state.speed = Math.abs(truck.motion.speed);
    }
    const goingOn = position.z < before && truck.motion.speed >= 0 && Math.cos(truck.heading) > 0.25;
    truck.group.localToWorld(eye.set(...HEAD));
    level.value = position.y;
    if (beforeLane && beforeLane.at >= SHORE_END) {
      const { x, z } = roadPoint(beforeLane.at);
      roadShift.set(-x, -beforeLane.at - z);
    } else roadShift.set(0, 0);
    // The rough edge of the road is felt in the wheel.
    if (verge > 0.15 && part > 0.2 && truck.wheel.held) for (const hand of area.game.player.hands) if (hand.grip) area.game.player.pulse(hand.hold, 0.5 * verge, 25);
    if (verge > 0.6 && position.z < FOREST) area.remark('verge');
    idle = state.speed > 0 ? 0 : idle + dt;
    if (idle > 14 && state.engine && position.z > TREE_APPROACH && !truck.parked) {
      idle = 0;
      area.remark('gas');
    }
    while (goingOn && events.length && position.z < events[0][0]) events.shift()![1]();
    truck.setTravelLock(state.speed > 0);
    const byTree = position.z <= TREE_APPROACH && position.z >= TREE;
    const approachingOnFoot = !truck.riding && Math.abs(area.game.player.feet().z - TREE) < 12;
    if (!seen && !cleared && (approachingOnFoot || (byTree && idle >= (left < CLOSE ? 0.7 : 3)))) lookAtTree();
    if (cleared && !state.evening && truck.riding) {
      state.evening = 0.3;
      void area.say('late');
    }
    if (!truck.riding && camp.ready && (station ?? 0) >= CAMPGROUND_ENTRANCE - 12 && inCampRoad(feet.x, feet.z)) {
      area.set('town.reached');
      area.check('town');
      camp.enter(truck, inCampLot(position.x, position.z));
      return;
    }
    if (arriving || !cleared || position.z >= FORK_Z) return;
    if (truck.riding && state.speed === 0 && inCampLot(position.x, position.z) && camp.ready) {
      parkAtCampground();
      return;
    }
    const lane = shorePosition(position.x, position.z);
    if (!lane) return;
    const advance = lane.at > (beforeLane?.at ?? -1) && truck.motion.speed > 0;
    while (advance && shoreEvents.length && lane.at >= shoreEvents[0][0]) shoreEvents.shift()![1]();
  });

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
    const crop = fields;
    if (!area.has('pulse.seen')) {
      await area.say('try_start');
      trying = false;
      sound.ambience('none');
      await area.wait(1.5);
      crop.busy = true;
      // A little lower than it was meant to be, or the roof of the cab would hide it.
      await skyPulse(area, crop, new Vector3(SHACK.x, -12, SHACK.z));
      crop.busy = false;
      area.set('pulse.seen');
      for (const [id, text] of PULSE_NOTES) area.note(id, text);
      await area.wait(1);
      await area.say('after_pulse');
      sound.play('pickup_start', truck.group, 1, 0.4);
      trying = true;
    }
    await area.wait(1.2);
    trying = false;
    begun = true;
    state.stopped = false;
    state.engine = true;
    truck.key.locked = false;
    area.note('town', TOWN_NOTE);
    await radio.introduce();
    await area.say('drive');
    await area.say('start');
  }

  function lookAtTree() {
    seen = true;
    if (cleared) return;
    area.note('tree', TREE_NOTE);
    void area.say('tree');
  }

  function halt() {
    state.stopped = true;
    state.speed = 0;
    truck.haltDrive();
    truck.gas.moveTo(0);
    truck.gas.locked = true;
  }

  function parkAtCampground() {
    arriving = true;
    halt();
    area.set('town.reached');
    area.check('town');
    screen.moveTo('arrive');
    camp.enter(truck, true, true);
  }

  addExamined(area, truck.group, () => !truck.riding, () => state.stopAt === AT_TREE);
  buildBlockage(area, paints, gorgeGrove, async () => {
    nature.startle([4, 9, TREE - 6]);
    cleared = true;
    area.physics.outOfWorld = LAKE_LEVEL - 15;
    state.stopAt = AT_LAKE;
    await area.say('rolled');
  }, pastTree ? (AT_TREE - z) / SPEED + 5 : 0);
  if (pastTree) area.physics.outOfWorld = LAKE_LEVEL - 15;
  gorgeGrove.finish(area, paints);
  lakeGrove.finish(area, paints);

  // --- The cheerful man on the island between the barricade and the right-hand road. --------
  wavingMan(area, paints, truck, () => state.speed);

  warmRoad(area);
  if (!midway) void area.wait(1).then(() => area.say('seated'));
}

/** Give the road's existing meshes their buffers and programs while still at the shack. */
function warmRoad(area: Area) {
  const { renderer, camera } = area.game.player;
  const previous = renderer.getRenderTarget();
  const xr = renderer.xr.enabled;
  const autoClear = renderer.autoClear;
  const background = area.scene.background;
  const restore: (() => void)[] = [];
  const ranges = new Map<BufferGeometry, number>();
  area.scene.traverse((object) => {
    if (!object.visible) {
      object.visible = true;
      restore.push(() => { object.visible = false; });
    }
    if (!(object instanceof Mesh)) return;
    if (object.frustumCulled) {
      object.frustumCulled = false;
      restore.push(() => { object.frustumCulled = true; });
    }
    // The renderer still initializes geometry, samplers and programs for zero-count draws.
    const { geometry } = object;
    if (!ranges.has(geometry)) {
      ranges.set(geometry, geometry.drawRange.count);
      geometry.drawRange.count = 0;
    }
  });
  try {
    renderer.xr.enabled = false;
    renderer.autoClear = false;
    area.scene.background = null;
    renderer.setRenderTarget(null);
    renderer.render(area.scene, camera);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.xr.enabled = xr;
    renderer.autoClear = autoClear;
    area.scene.background = background;
    for (const [geometry, count] of ranges) geometry.drawRange.count = count;
    for (const undo of restore) undo();
  }
}
