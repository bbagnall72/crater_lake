import { Group, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Effect } from '../../engine/sound';
import type { Wind } from '../../nature/wind';
import { inland, SHORE, THINGS, TREES } from './layout';

/** Where it calls from: high in a tree, at the foot of one, across the sky, out on the lake, or beyond the forest. */
type Home = 'tree' | 'foot' | 'sky' | 'lake' | 'hills';
interface Animal { calls: Effect[]; home: Home; loud: number; far: [number, number]; high: [number, number]; reach: number; flies?: number; often: number }
/** The recordings of one kind of animal, `name` with these numbers. */
const some = (name: string, ...numbers: number[]) => numbers.map((n) => `${name}_${n}` as Effect);

const GROUND: Animal[] = [
  { calls: some('chipmunk', 1, 2, 3, 4, 5, 6), home: 'foot', loud: 0.55, far: [5, 17], high: [0.1, 0.5], reach: 5, often: 1 },
  { calls: some('squirrel', 1, 2, 3, 4, 5, 6, 7, 8), home: 'tree', loud: 0.55, far: [6, 19], high: [2, 7], reach: 6, often: 1 },
];
const SONG: Animal[] = [
  { calls: some('white_throat', 1, 2, 3, 4), home: 'tree', loud: 0.45, far: [9, 26], high: [4, 9], reach: 8, often: 1 },
  { calls: ['chickadee', ...some('chickadee', 2, 3, 4)], home: 'tree', loud: 0.45, far: [6, 18], high: [2, 7], reach: 6, often: 1 },
  { calls: some('song_sparrow', 1, 2), home: 'tree', loud: 0.42, far: [8, 22], high: [1.5, 4], reach: 7, often: 0.7 },
  { calls: ['pine_warbler', ...some('warbler', 1, 2)], home: 'tree', loud: 0.38, far: [8, 22], high: [7, 13], reach: 7, often: 0.7 },
  { calls: some('vireo', 1, 2, 3), home: 'tree', loud: 0.4, far: [9, 22], high: [6, 11], reach: 7, often: 0.7 },
  { calls: some('robin', 1, 2), home: 'tree', loud: 0.4, far: [9, 24], high: [4, 9], reach: 7, often: 0.6 },
  { calls: some('cardinal', 1, 2), home: 'tree', loud: 0.4, far: [12, 28], high: [5, 10], reach: 8, often: 0.4 },
  { calls: ['hermit_thrush', 'wood_thrush'], home: 'tree', loud: 0.42, far: [16, 32], high: [2, 6], reach: 9, often: 0.5 },
  { calls: ['nuthatch'], home: 'tree', loud: 0.32, far: [7, 16], high: [3, 8], reach: 6, often: 0.3 },
  { calls: some('dove', 1, 2, 3), home: 'tree', loud: 0.42, far: [16, 34], high: [7, 12], reach: 10, often: 0.4 },
];
const LOUD: Animal[] = [
  { calls: some('crow', 1, 2, 3, 4, 5, 6, 7, 8, 9), home: 'sky', loud: 0.5, far: [18, 45], high: [10, 18], reach: 13, flies: 4, often: 1 },
  { calls: ['blue_jay'], home: 'tree', loud: 0.42, far: [12, 28], high: [5, 10], reach: 10, often: 0.3 },
  { calls: ['woodpecker', 'pileated'], home: 'tree', loud: 0.45, far: [16, 34], high: [6, 12], reach: 11, often: 0.4 },
];
const WATER: Animal[] = [
  { calls: some('gull', 1, 2, 3, 4), home: 'lake', loud: 0.42, far: [14, 60], high: [7, 16], reach: 13, flies: 5, often: 1 },
  { calls: some('loon', 1, 2, 3), home: 'lake', loud: 0.5, far: [45, 90], high: [0, 0.3], reach: 24, often: 0.5 },
  { calls: some('splash', 1, 2), home: 'lake', loud: 0.4, far: [5, 22], high: [0, 0.1], reach: 5, often: 0.6 },
];
const CRICKETS: Animal[] = [
  { calls: some('cricket', 1, 2, 3, 4), home: 'foot', loud: 0.3, far: [5, 13], high: [0.05, 0.2], reach: 3, often: 1 },
];
const NIGHT_BIRDS: Animal[] = [
  { calls: some('owl', 1, 2, 5, 6), home: 'tree', loud: 0.55, far: [18, 45], high: [8, 14], reach: 14, often: 1 },
  { calls: some('owl', 3, 4), home: 'tree', loud: 0.5, far: [18, 40], high: [7, 12], reach: 14, often: 0.7 },
];
const FAR_AWAY: Animal[] = [
  { calls: some('loon', 1, 2, 3), home: 'lake', loud: 0.6, far: [40, 90], high: [0, 0.3], reach: 26, often: 1 },
  { calls: some('coyote', 1, 2), home: 'hills', loud: 0.4, far: [110, 150], high: [6, 14], reach: 45, often: 0.4 },
];
const FISH: Animal[] = [{ calls: some('splash', 1, 2), home: 'lake', loud: 0.4, far: [5, 24], high: [0, 0.1], reach: 5, often: 1 }];
/** Seconds between two calls of each group. */
type Calls = { animals: Animal[]; rest: [number, number] };
const NIGHT: Calls[] = [
  { animals: CRICKETS, rest: [0.8, 3.5] }, { animals: CRICKETS, rest: [1.2, 5] }, { animals: NIGHT_BIRDS, rest: [16, 42] }, { animals: FAR_AWAY, rest: [30, 75] }, { animals: FISH, rest: [15, 40] },
];
const DAY: Calls[] = [
  { animals: GROUND, rest: [8, 24] }, { animals: SONG, rest: [4, 13] }, { animals: LOUD, rest: [13, 36] }, { animals: WATER, rest: [14, 40] },
];
/** Now and then everything is quiet for a while: so many seconds, and so often. */
const LULL = { long: [9, 17], every: [60, 130] } as const;
/** Nothing starts to call nearer than this. It would have fled. */
const SHY = 5;
/** So many recordings have to be heard before one comes again. */
const FRESH = 9;

const between = ([low, high]: readonly [number, number]) => low + (high - low) * Math.random();
function pick(animals: Animal[]) {
  let roll = Math.random() * animals.reduce((sum, a) => sum + a.often, 0);
  return animals.find((a) => (roll -= a.often) < 0) ?? animals[0];
}

/** Where on the shore small waves are heard: a metre or two out, each with its own recording and pace. */
const LAPPING: [x: number, effect: Effect, pitch: number, loud: number][] = [
  [33, 'waves_1', 1, 0.6], [26, 'waves_2', 1.04, 0.6], [13, 'waves_3', 0.94, 1.2], [4, 'waves_2', 0.88, 0.6], [-9, 'waves_1', 0.9, 0.5],
  [-20, 'waves_3', 1.06, 1.2], [-34, 'waves_2', 0.97, 0.6], [-48, 'waves_1', 1.08, 0.5], [-60.2, 'waves_3', 0.88, 1.2], [-54.4, 'waves_2', 1.1, 0.55],
];

/** What `area.find('nature')` gives, for tests: every call that was heard and from where. */
export interface Nature { heard: { call: Effect; at: V3 }[] }

/** The lake and the forest. Everything comes from its own place, so it grows louder as one walks up to it. All of it is recorded outdoors. */
export function addSounds(area: Area, wind: Wind, dark = false) {
  const { player } = area.game;
  addWater(area);
  addWind(area, wind);
  if (dark) addNight(area);

  const nature: Nature = { heard: [] };
  area.register('nature', nature);
  const last: Effect[] = [];
  let lull = between(LULL.every);
  const groups = (dark ? NIGHT : DAY).map(({ animals, rest }, i) => {
    const place = new Group();
    area.scene.add(place);
    return { animals, rest, place, way: new Vector3(), next: 2 + i * 3.5 };
  });
  const placeFor = ({ home, far, high }: Animal, at: Vector3): boolean => {
    const eyes = player.head();
    for (let tries = 0; tries < 24; tries++) {
      if (home === 'tree' || home === 'foot') {
        const [, x, z] = TREES[Math.floor(Math.random() * TREES.length)];
        at.set(x + (Math.random() - 0.5), between(high), z + (Math.random() - 0.5));
      } else {
        const [turn, away] = [Math.random() * Math.PI * 2, between(far)];
        at.set(eyes.x + Math.cos(turn) * away, between(high), eyes.z + Math.sin(turn) * away);
        if (home === 'lake' && inland(at.x, at.z) > -1.5) continue;
      }
      const away = Math.hypot(at.x - eyes.x, at.z - eyes.z);
      if (away >= Math.max(SHY, far[0]) && away <= far[1]) return true;
    }
    return false;
  };
  area.onUpdate((dt) => {
    if ((lull -= dt) < 0) {
      const quiet = between(LULL.long);
      for (const group of groups) group.next = Math.max(group.next, area.time + quiet + Math.random() * 6);
      lull = quiet + between(LULL.every);
    }
    for (const group of groups) {
      group.place.position.addScaledVector(group.way, dt);
      if (area.time < group.next) continue;
      group.next = area.time + between(group.rest);
      const animal = pick(group.animals);
      // Crickets have only a few songs, so for them it is enough that no song comes twice in a row.
      const recent = animal.calls.length < 5 ? last.slice(-2) : last;
      const fresh = animal.calls.filter((c) => !recent.includes(c));
      if (!fresh.length || !placeFor(animal, group.place.position)) { group.next = area.time + 1.5; continue; }
      const call = fresh[Math.floor(Math.random() * fresh.length)];
      last.push(call);
      if (last.length > FRESH) last.shift();
      const heading = Math.random() * Math.PI * 2;
      group.way.set(Math.cos(heading), 0, Math.sin(heading)).multiplyScalar(animal.flies ?? 0);
      nature.heard.push({ call, at: group.place.position.toArray() });
      area.sound.play(call, group.place, 0.95 + Math.random() * 0.1, animal.loud * (0.8 + 0.3 * Math.random()), animal.reach);
    }
  });
}

/** The chirping that is everywhere at night, and frogs in the reeds on both sides of the beach. */
function addNight(area: Area) {
  const bed = area.loop('night_lake');
  const frogs = ([['frogs_1', -6], ['frogs_2', 40], ['frogs_2', -40]] as const).map(([effect, x], i) => ({ loop: area.loop(effect, area.group(offShore(x, i)), 6), i }));
  area.onUpdate(() => {
    bed.set(0.09);
    // They fall silent one after the other, and start again.
    for (const { loop, i } of frogs) loop.set(0.34 * Math.min(1, Math.max(0, 0.75 + 1.1 * Math.sin(area.time * (0.05 + 0.013 * i) + i * 2))), 1 - 0.05 * i);
  });
}

/** The nearest point of the shore line to an x, a little way out. */
function offShore(x: number, i: number): V3 {
  // The cove in the west lies north to south, so there the numbers count along z.
  const [sx, sz] = SHORE.filter(([px, pz]) => (i >= 8 ? pz < 12 && px < -50 : pz > 14)).reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a));
  return i >= 8 ? [sx - 1, -0.2, sz] : [sx, -0.2, sz + 1];
}

function addWater(area: Area) {
  LAPPING.forEach(([x, effect, pitch, loud], i) => {
    const loop = area.loop(effect, area.group(offShore(x, i)), 3);
    // Waves come in sets: a while of stronger ones, a while of hardly any.
    area.onUpdate(() => loop.set(loud * (0.72 + 0.28 * Math.sin(area.time * 0.17 + i * 2.1)), pitch));
  });
  addDock(area);
  // Water that slaps against the hulls as they rock, and now and then a hull against the dock.
  for (const [thing, pitch] of [['motorboat', 1.06], ['pontoon', 0.9]] as const) THINGS[thing].forEach(([x, z], i) => {
    const slosh = area.loop('boat_slosh', area.group([x, 0, z]), 2.2);
    area.onUpdate(() => slosh.set(0.75 + 0.35 * Math.sin(area.time * 0.55 + x + i), pitch));
  });
}

/** Under the dock the water laps and gurgles between the posts. Its boards creak, more so under somebody's feet. */
function addDock(area: Area) {
  const [[x, z, turn]] = THINGS.dock;
  const a = (turn * Math.PI) / 180;
  const LONG = 12;
  const out = (far: number, y = -0.2): V3 => [x + Math.sin(a) * far, y, z + Math.cos(a) * far];
  const under = ([['dock_lap', 3.5, 1], ['waves_dock', 7, 0.45], ['dock_lap', 10.5, 0.93]] as const).map(([effect, far, loud]) => ({ loop: area.loop(effect, area.group(out(far)), 2), loud }));
  const hulls = area.loop('boat_knocks', area.group(out(9)), 2.2);
  area.onUpdate(() => {
    under.forEach(({ loop, loud }, i) => loop.set(loud * (0.8 + 0.2 * Math.sin(area.time * 0.4 + i * 2)), 1 - 0.04 * i));
    hulls.set(0.6 + 0.25 * Math.sin(area.time * 0.4));
  });
  const creaks: Effect[] = some('dock_creak', 1, 2, 3, 4, 5);
  const board = area.group();
  const before = new Vector3();
  let [next, walked, last] = [3, 0, -1];
  const creak = (far: number, loud: number) => {
    last = (last + 1 + Math.floor(Math.random() * (creaks.length - 1))) % creaks.length;
    board.position.set(...out(far, 0));
    area.sound.play(creaks[last], board, 0.9 + 0.2 * Math.random(), loud, 2.2);
  };
  area.onUpdate((dt) => {
    const feet = area.game.player.feet();
    const [dx, dz] = [feet.x - x, feet.z - z];
    const far = dx * Math.sin(a) + dz * Math.cos(a);
    const on = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < 0.95 && far > 0 && far < LONG;
    if (on) walked += Math.min(0.2, before.distanceTo(feet));
    before.copy(feet);
    if (on && walked > 1.5) { walked = -0.9 * Math.random(); creak(far, 0.28 + 0.2 * Math.random()); next = Math.max(next, area.time + 2.5); }
    if (area.time < next) return;
    next = area.time + 3.5 + Math.random() * 6;
    if (Math.hypot(dx, dz) < 24) creak(1 + Math.random() * (LONG - 2), 0.3 + 0.25 * Math.random());
  });
}

/** Trees that stand together: the middle of each group, up among its branches, and how many they are. */
const CLUSTERS = (() => {
  const SIZE = 15;
  const cells = new Map<string, { at: Vector3; many: number }>();
  for (const [, x, z, tall] of TREES) {
    const key = `${Math.round(x / SIZE)} ${Math.round(z / SIZE)}`;
    const cell = cells.get(key) ?? { at: new Vector3(), many: 0 };
    cell.at.add(new Vector3(x, Math.max(6, tall * 0.8), z));
    cell.many++;
    cells.set(key, cell);
  }
  return [...cells.values()].filter(({ many }) => many > 2).map(({ at, many }) => ({ at: at.divideScalar(many), many }));
})();

/** Wind in the tree tops. It comes from above, out of the groups of trees that are nearest, each at its own place. */
function addWind(area: Area, wind: Wind) {
  const tops = ([['wind_leaves_1', 0.75], ['wind_leaves_2', 1], ['wind_leaves_1', 0.75], ['wind_leaves_2', 1]] as [Effect, number][]).map(([effect, level], i) => {
    const place = area.group([0, 12, 0]);
    return { place, loop: area.loop(effect, place, 5), level, pitch: 0.92 + 0.05 * i, at: null as (typeof CLUSTERS)[number] | null, loud: 0 };
  });
  let look = 0;
  area.onUpdate((dt) => {
    if ((look -= dt) < 0) {
      look = 0.8;
      const eyes = area.game.player.head();
      const near = [...CLUSTERS].sort((a, b) => a.at.distanceTo(eyes) - b.at.distanceTo(eyes)).slice(0, tops.length);
      // One that is no longer near falls silent, and then goes on from another group.
      for (const top of tops) if (top.at && !near.includes(top.at)) top.at = null;
      const free = near.filter((cluster) => !tops.some((top) => top.at === cluster));
      for (const top of tops) if (!top.at && top.loud < 0.02 && free.length) { top.at = free.shift()!; top.place.position.copy(top.at.at); }
    }
    for (const top of tops) {
      top.loud += ((top.at ? Math.min(1, 0.5 + top.at.many / 16) : 0) - top.loud) * Math.min(1, dt * 1.6);
      top.loop.set(top.level * top.loud * (0.03 + 0.34 * wind.force), top.pitch + 0.1 * wind.force);
    }
  });
}
