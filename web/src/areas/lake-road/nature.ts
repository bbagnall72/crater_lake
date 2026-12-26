import { Group, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Effect } from '../../engine/sound';
import { lipAt, TREE } from './layout';

/** What is heard, how loud, from how far, how high up, how far it carries, and how fast it flies while it calls. */
interface Animal { calls: Effect[]; loud: number; far: [number, number]; high: [number, number]; reach: number; flies?: number }
const GROUND: Animal[] = [
  { calls: ['chipmunk_1', 'chipmunk_2'], loud: 0.55, far: [6, 14], high: [0.1, 0.5], reach: 5 },
  { calls: ['squirrel_1', 'squirrel_2', 'squirrel_3'], loud: 0.6, far: [7, 16], high: [2, 7], reach: 6 },
  { calls: ['woodpecker'], loud: 0.55, far: [14, 32], high: [5, 10], reach: 11 },
];
const SONG: Animal[] = [
  { calls: ['chickadee'], loud: 0.5, far: [7, 18], high: [3, 7], reach: 6 },
  { calls: ['cardinal_1', 'cardinal_2'], loud: 0.5, far: [10, 26], high: [5, 10], reach: 8 },
  { calls: ['wood_thrush'], loud: 0.5, far: [14, 30], high: [3, 8], reach: 9 },
  { calls: ['robin_1', 'robin_2'], loud: 0.45, far: [9, 24], high: [4, 9], reach: 7 },
];
const LOUD: Animal[] = [
  { calls: ['crow_1', 'crow_2', 'crow_3'], loud: 0.55, far: [18, 45], high: [9, 16], reach: 14, flies: 4 },
  { calls: ['blue_jay'], loud: 0.5, far: [12, 28], high: [5, 10], reach: 10, flies: 2 },
  { calls: ['raven'], loud: 0.45, far: [30, 55], high: [14, 24], reach: 16, flies: 5 },
];
/** They take the place of the birds when it gets dark. */
const NIGHT: Animal[] = [
  { calls: ['cricket_1', 'cricket_2', 'cricket_3', 'cricket_4'], loud: 0.5, far: [5, 13], high: [0.1, 0.4], reach: 6 },
];
/** Seconds between two calls of each group, near the fallen tree. Along the road it is `CALMER` times as long. */
const GROUPS: { animals: Animal[]; rest: [number, number] }[] = [{ animals: GROUND, rest: [5, 17] }, { animals: SONG, rest: [4, 13] }, { animals: LOUD, rest: [11, 32] }];
const CALMER = 1.8;

const between = ([low, high]: readonly number[]) => low + (high - low) * Math.random();
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/**
 * The forest: wind that never stops, the river below the cliff, and animals now and then, each from its own place and never
 * the same call twice in a row. `engine` is how much the truck drowns out, from 0 to 1. After dark crickets sing, not birds,
 * and so they do in the `fields`, where there are no trees.
 */
export function addNature(area: Area, engine: () => number, dark: () => boolean, fields: () => boolean) {
  const { player } = area.game;
  const wind = area.loop('wind_trees');
  // The river is heard from two places far apart, so that it is as wide as it looks.
  const rivers = [TREE + 14, TREE - 18].map((z) => area.loop('river_far', area.group([lipAt(z) + 7, -9, z]), 7));
  const groups = GROUPS.map(({ animals, rest }, i) => {
    const place = new Group();
    area.scene.add(place);
    return { animals, rest, place, way: new Vector3(), next: 3 + i * 4, last: null as Animal | null, call: null as Effect | null };
  });
  area.register('nature', { heard: [] as Effect[] });
  const { heard } = area.find<{ heard: Effect[] }>('nature');
  let hushed = 0;
  area.onUpdate((dt) => {
    const drowned = engine();
    const swell = 0.5 + 0.3 * Math.sin(area.time * 0.21) + 0.2 * Math.sin(area.time * 0.53 + 1);
    const open = fields();
    wind.set((open ? 0 : 1) * (0.12 + 0.2 * swell) * (1 - 0.35 * drowned), 0.94 + 0.1 * swell);
    rivers.forEach((river, i) => river.set(0.55 * (1 - 0.6 * drowned), 1 - i * 0.07));
    hushed = Math.max(0, hushed - dt);
    const near = Math.abs(player.head().z - TREE) < 25;
    for (const group of groups) {
      group.place.position.addScaledVector(group.way, dt);
      if (area.time < group.next || hushed) continue;
      group.next = area.time + between(group.rest) * (near ? 1 : CALMER);
      if (open && group.animals === GROUND) continue;
      const animals = group.animals === SONG && (open || dark()) ? NIGHT : group.animals;
      const animal = pick(animals.filter((a) => a !== group.last || animals.length === 1));
      const call = pick(animal.calls.filter((c) => c !== group.call));
      const [turn, far, heading] = [Math.random() * Math.PI * 2, between(animal.far), Math.random() * Math.PI * 2];
      const at = player.head().add(new Vector3(Math.cos(turn) * far, 0, Math.sin(turn) * far));
      // Small animals sit in the forest: not on the road, and not in the air beyond the cliff.
      if (animal.high[0] < 3 && (at.x > lipAt(at.z) || Math.abs(at.x) < 4)) at.x = -Math.max(5, Math.abs(at.x));
      group.place.position.copy(at).setY(between(animal.high));
      group.way.set(Math.cos(heading), 0, Math.sin(heading)).multiplyScalar(animal.flies ?? 0);
      [group.last, group.call] = [animal, call];
      heard.push(call);
      area.sound.play(call, group.place, 0.95 + Math.random() * 0.1, animal.loud * (1 - 0.3 * drowned), animal.reach);
    }
  });
  return {
    /** Everything holds its breath, and then the crows complain. */
    startle(from: Object3D | V3) {
      hushed = 7;
      const place = Array.isArray(from) ? area.group(from) : from;
      area.sound.play('wings', place, 1, 0.8, 8);
      void area.wait(0.6).then(() => area.sound.play('crows', place, 1, 0.7, 12));
    },
  };
}
