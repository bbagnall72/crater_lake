import { addExamined } from './examine';
import { DirectionalLight, DoubleSide, FrontSide, Mesh, Vector3, type Fog } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Baker } from '../../engine/bake';
import { Builder } from '../../engine/build';
import { Daylight } from '../../engine/paint';
import type { Hinge } from '../../engine/parts';
import { onSheet, PLAIN, SHEET } from '../../objects/truckSheet';
import { LOCK } from '../../truck/cab';
import { drawKey, drawLock } from '../../objects/truckParts';
import { OBJECTS, objectPaint } from '../../objects/sheet';
import { addGround } from './ground';
import { buildHouse } from './house';
import { edgeAt, HAZE, LAYOUT, SUN, WEATHER, WHEAT_LEFT, WHEAT_RIGHT } from './layout';
import { PICTURES } from './pictures';
import { addPlants } from './plants';
import { plug } from './plug';
import { drawShack, FRONT_WINDOW, meter, shackBlocks, SOUTH, WEST } from './shack';
import { addSky } from './sky';
import { RING } from './phone';
import { addSeats } from '../../truck/parkedSeats';
import { buildTruck } from './truck';
import { addVane } from './vane';
import { wheatWind } from '../../nature/wheatWind';
import { addVerge, POLE_HEIGHT } from './verge';
import { keepView } from './view';
import { addWildlife } from './wildlife';
import { Wind } from '../../nature/wind';

const [tx, tz] = LAYOUT.truck;
/** As far as Wally walks along the road: just past the green sign, and a little way back. */
const TO_LAKE = LAYOUT.sign[1] - 1.5;
const TO_HOME = 21;
const REASONS = 4;
/** Seconds: the recording's length if audio is unavailable, and when Wally begins to talk. */
const [SONG, INTRO] = [29.814, 10];
/** Where the player stands to get in, from the middle of the truck, how close to it, and the seconds that the door takes. */
const [BY_DOOR, NEAR, DOOR] = [new Vector3(-1.2, 0, -0.3), 1.7, 0.6];

/** Area 1. The truck dies on the way to Crater Lake, and the only spare spark plug is in a boarded-up house. */
export default function build(area: Area) {
  area.recordings('roadside');
  area.ground('grass');
  const { x, half } = LAYOUT.road;
  area.ground('gravel', { at: [x, 0, 0], box: [2 * half, 2, 512] });
  area.ground('dirt', [[1.45, -2.15], [11.8, -3.52], [11.8, -2.25], [1.45, -1.1]]);
  const daylight = buildSurroundings(area);
  area.start = { at: [3.1, 0, 5.2], turn: -6 };
  // The truck's own plugs. The third one is cracked.
  const old = plug(area, 'old_plug', 'plug', 'burnt_plug');
  const truck = buildTruck(area, [tx, 0, tz], old, { daylight, sun: SUN, weather: WEATHER });
  buildHouse(area);

  /** What keeps the truck from driving, as something for Wally to say. */
  const lacks = () => {
    if (!truck.plugHole.prop || truck.plugHole.prop === old) return 'not_yet';
    if (!truck.thread.tight) return 'not_tight';
    return truck.hood.open ? 'hood_open' : null;
  };
  // Once the truck is ready, the driver's door is the way out of here.
  let boarding = false;
  addSeats(area, truck.group, () => {
    if (lacks()) return false;
    if (!boarding) {
      boarding = true;
      void driveOff(area);
    }
    return true;
  });
  // The key, right of the steering wheel. As long as something is missing it does nothing; it starts the engine in area 2.
  const lock: V3 = [tx + LOCK[0], LOCK[1], tz + LOCK[2]];
  const slot = new Mesh(drawLock().build(), objectPaint());
  slot.position.set(...lock);
  area.scene.add(slot);
  const key = area.crank({
    name: 'ignition_key', at: [lock[0], lock[1], lock[2] + 0.01], axis: 'z', turns: -0.25, returns: true,
    onOpen: () => {
      const missing = lacks();
      if (missing) area.remark(missing);
    },
  });
  key.part.add(new Mesh(drawKey().build(), objectPaint()));
  area.block({ parent: key.part, box: [0.022, 0.048, 0.09], at: [0, 0, 0.042] });
  area.onLeave(() => { if (area.has('truck.fixed')) keepView(area); });
  // The truck has been repaired before: drive on.
  if (area.has('truck.fixed')) void area.wait(1).then(() => area.game.go('lake-road', () => area.game.load('lake-road', false, true)));
  else {
    void opening(area);
    hintAtDoor(area, lacks);
  }
  addLimits(area);
  addExamined(area);
  void explainBackpack(area);
}

/** The video diary, then the phone. Everything can be touched meanwhile; the story does not hold the player up. */
async function opening(area: Area) {
  if (area.game.starting) await area.until(() => true); // behind the start screen time stands still
  const song = playSong(area);
  await area.until(() => song.intro);
  area.note('fix_truck', 'Find out what is wrong with the truck.');
  await area.say('intro');
  await area.wait(4);
  await area.until(() => song.over && !area.game.dialogue.busy);
  const phone = area.find<{ ringing: boolean }>('phone_state');
  phone.ringing = true;
  // It is heard ringing before Wally says so.
  await area.wait(RING + 0.3);
  if (phone.ringing) area.remark('phone_ring');
}

/** Brian's own song opens the game. It goes down under Wally's voice, and it is over well before the phone rings. */
function playSong(area: Area) {
  const song = area.sound.song('valleys_promise');
  const state = { intro: false, over: false };
  area.register('opening_song', state);
  const start = area.time;
  let silentSince: number | null = null;
  area.onUpdate(() => {
    if (state.over) return;
    const duration = song.duration ?? SONG;
    if (!song.running && song.elapsed !== null) {
      silentSince = area.time - song.elapsed;
      song.stop();
    }
    const silentTime = area.time - (silentSince ?? start);
    // Give late audio a chance to start until the silent timeline reaches the intro.
    if (silentSince === null && (song.elapsed !== null || silentTime < INTRO)) {
      song.set((song.elapsed ?? 0) >= INTRO || area.game.dialogue.busy ? 0.22 : 0.75);
    }
    const elapsed = song.elapsed ?? silentTime;
    state.intro ||= elapsed >= INTRO;
    state.over = elapsed >= duration;
  });
  area.onLeave(() => song.stop());
  return state;
}

/** Wally will not walk to the lake, and not home either. He has another reason each time. */
function addLimits(area: Area) {
  for (const [name, z, inward] of [['too_far_lake', TO_LAKE, 1], ['too_far_home', TO_HOME, -1]] as const) {
    let times = 0;
    area.edge({ box: [40, 8, 1], at: [5, 4, z - inward * 0.5] });
    const edge = area.zone({
      name, at: [5, 1, z + inward * 0.6], size: [40, 3, 1.2],
      onEnter: () => void area.until(() => !area.game.dialogue.busy).then(() => {
        if (edge.inside.has('player')) void area.say(`${name}_${(times++ % REASONS) + 1}`);
      }),
    });
  }
}

/** The first time the player picks up something worth keeping. The message before the eyes says the same in fewer words. */
async function explainBackpack(area: Area) {
  if (area.progress.marked('hint.stowed')) return;
  await area.until(() => area.game.player.held.some((p) => p.item));
  await area.wait(0.8);
  await area.until(() => !area.game.dialogue.busy);
  if (!area.progress.marked('hint.stowed')) await area.say('backpack');
}

/** Remind the player about the raised hood when they come back to drive. */
function hintAtDoor(area: Area, lacks: () => string | null) {
  const door = area.find<Hinge>('truck_door_front_left');
  const beside = BY_DOOR.clone().add(new Vector3(tx, 0, tz));
  let told = false;
  area.onUpdate(() => {
    const open = door.value > 0.25 && area.game.player.feet().distanceTo(beside) < NEAR;
    if (!open) { told = false; return; }
    const missing = lacks();
    // Whoever looks into the cab before that is not told each time what is still to be done.
    if (missing === 'hood_open' && !told) { told = true; area.remark(missing); }
  });
}

/** The drive begins in area 2, on this same spot. */
async function driveOff(area: Area) {
  area.check('fix_truck');
  await area.wait(DOOR);
  area.set('truck.fixed');
  void area.game.go('lake-road', () => area.game.load('lake-road', false, true));
}

/** The road, the fields and the outside of the shack, on a hazy afternoon. Light and shadow are already in their colours. */
function buildSurroundings(area: Area): Daylight {
  area.outdoors({ sky: HAZE, light: 0.8, ambience: 'none' });
  const [poleX, poleZ] = LAYOUT.poles.reduce((a, b) => Math.abs(a[1] - tz) < Math.abs(b[1] - tz) ? a : b);
  const window = FRONT_WINDOW;
  const wind = new Wind(area, { wires: 3, house: 3 }, {
    wires: area.group([poleX, POLE_HEIGHT - 0.36, poleZ + 0.13]),
    house: area.group([WEST + (window.from + window.to) / 2, (window.low + window.high) / 2, SOUTH]),
  });
  wheatWind(area, [
    area.group([edgeAt(WHEAT_RIGHT, -17) + 2, 0.8, -17]),
    area.group([edgeAt(WHEAT_RIGHT, -12) + 2, 0.8, -12]),
    area.group([edgeAt(WHEAT_RIGHT, 2) + 2, 0.8, 2]),
    area.group([edgeAt(WHEAT_LEFT, -2) - 2, 0.8, -2]),
  ], () => wind.force);
  // The ground of the engine stays for the physics; the picture of the ground takes its place.
  for (const object of [...area.scene.children]) if (object instanceof Mesh) object.visible = false;
  const fog = area.scene.fog as Fog;
  [fog.near, fog.far] = [25, 620];
  area.beam.name = 'roadside_flashlight';
  for (const light of area.scene.children) {
    if (light instanceof DirectionalLight) light.position.set(...SUN).multiplyScalar(20);
    if (light.type === 'DirectionalLight' || light.type === 'HemisphereLight') light.name = 'roadside_browser_light';
  }

  const daylight = new Daylight(1, new Vector3(...SUN));
  area.register('daylight', daylight);
  addGround(area, daylight);
  addSky(area, daylight, wind);
  addPlants(area, daylight, () => wind.force);
  const baker = new Baker(SUN, WEATHER);
  shackBlocks(baker);
  const [wood, tin, sheet] = [new Builder(), new Builder(), new Builder(onSheet(PLAIN))];
  const keepFrom = drawShack(wood, tin, sheet, baker);
  addVerge(area, wood, sheet, baker, daylight);
  addVane(area, wind, daylight);
  addWildlife(area);
  for (const [builder, map, name] of [[wood, PICTURES.boards, 'shack_wood'], [tin, PICTURES.tin, 'shack_tin'], [sheet, SHEET, 'shack_sheet']] as const) {
    const mesh = new Mesh(builder.build(), daylight.paint({ map, side: map === PICTURES.tin ? DoubleSide : FrontSide }));
    mesh.name = name;
    if (builder === wood) mesh.userData.roadsideFirstIndex = keepFrom;
    area.scene.add(mesh);
  }
  const [works, glass] = meter(baker);
  const meterCase = new Mesh(works.build(), daylight.paint({ map: OBJECTS, gloss: true }));
  const meterGlass = new Mesh(glass.build(), daylight.paint({ map: OBJECTS, gloss: true, transparent: true, opacity: 0.28 }));
  meterGlass.name = 'shack_meter_glass';
  area.scene.add(meterCase, meterGlass);
  // The painted board on the gable comes into view on the way to the house.
  area.zone({ name: 'path', at: [6.2, 1, -3], size: [2.4, 2, 9], once: true, onEnter: () => area.remark('sign') });
  return daylight;
}
