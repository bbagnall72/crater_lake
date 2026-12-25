import { Group, Vector3 } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Effect } from '../../engine/sound';
import { LAYOUT } from './layout';
import type { Wind } from './wind';

const { truck, house } = LAYOUT;
/** Where crickets sit: in the grass on both sides of the road, round the house, and one under the porch. */
const CRICKETS: V3[] = [
  [truck[0] - 7, 0.15, truck[1] - 7], [truck[0] - 6.5, 0.15, truck[1] + 9], [truck[0] - 13, 0.2, truck[1] + 1], [truck[0] + 7, 0.1, truck[1] + 9], [truck[0] + 7, 0.1, truck[1] - 12],
  [house.x + 7, 0.1, house.z + 3], [house.x - 1, 0.1, house.z - 6], [house.x + 2.2, 0.1, house.z + house.depth / 2 + 1.2],
];
const CHIRPS: Effect[] = ['cricket_1', 'cricket_2', 'cricket_3', 'cricket_4'];
/** Seconds that the longest recording lasts, and the shortest and longest rest after it. */
const CHIRPING = 7;
const REST = [1, 12];
/** From further away it could hardly be heard, so it does not chirp. */
const EARSHOT = 22;

/** What is heard, how loud, from how many metres away, how high up, and how far it carries. */
interface Bird { calls: Effect[]; loud: number; far: [number, number]; high: [number, number]; reach: number; /** Metres a second. */ flies?: number }
const BIRDS: Bird[] = [
  { calls: ['crow_1', 'crow_2'], loud: 0.55, far: [25, 60], high: [6, 12], reach: 16, flies: 4 },
  { calls: ['raven'], loud: 0.5, far: [30, 60], high: [8, 16], reach: 16, flies: 5 },
  { calls: ['geese'], loud: 0.6, far: [30, 55], high: [35, 50], reach: 24, flies: 13 },
  { calls: ['blackbird'], loud: 0.5, far: [10, 28], high: [1, 3], reach: 7 },
  { calls: ['robin_1', 'robin_2'], loud: 0.45, far: [10, 30], high: [3, 7], reach: 7 },
];
/** Seconds from one bird to the next. */
const [SOON, LATE] = [20, 200];

const between = ([low, high]: readonly number[]) => low + (high - low) * Math.random();

/** Crickets in the fields, each in its own place and louder close by, and now and then a bird. Nothing of it is seen. */
export function addWildlife(area: Area, wind: Wind) {
  let hushed = false;
  const chirping = CRICKETS.map((at, i) => {
    const place = area.group(at);
    return { place, call: CHIRPS[i % CHIRPS.length], pitch: 0.94 + Math.random() * 0.1, next: 1 + Math.random() * 9, stop: () => {} };
  });
  const bird = new Group();
  area.scene.add(bird);
  const way = new Vector3();
  let next = between([8, 22]);
  let last: Bird | null = null;
  area.register('wildlife', { crickets: CRICKETS, call: () => { next = 0; } });
  area.onUpdate((dt) => {
    bird.position.addScaledVector(way, dt);
    if (wind.quiet !== hushed) {
      hushed = wind.quiet;
      for (const cricket of chirping) { cricket.stop(); cricket.next = area.time + between([3, 14]); }
    }
    if (hushed) return;
    for (const cricket of chirping) {
      if (area.time < cricket.next) continue;
      if (cricket.place.position.distanceTo(area.game.player.head()) > EARSHOT) { cricket.next = area.time + 2; continue; }
      cricket.next = area.time + CHIRPING + between(REST);
      cricket.stop = area.sound.play(cricket.call, cricket.place, cricket.pitch, 0.5, 1.7);
    }
    if (area.time < next) return;
    // More often soon than late.
    next = area.time + SOON + (LATE - SOON) * Math.random() ** 2;
    const others = BIRDS.filter((b) => b !== last);
    const { calls, loud, far, high, reach, flies = 0 } = last = others[Math.floor(Math.random() * others.length)];
    const [turn, distance, heading] = [Math.random() * Math.PI * 2, between(far), Math.random() * Math.PI * 2];
    bird.position.copy(area.game.player.head()).add(new Vector3(Math.cos(turn) * distance, 0, Math.sin(turn) * distance)).setY(between(high));
    way.set(Math.cos(heading), 0, Math.sin(heading)).multiplyScalar(flies);
    area.sound.play(calls[Math.floor(Math.random() * calls.length)], bird, 0.96 + Math.random() * 0.08, loud, reach);
  });
}
