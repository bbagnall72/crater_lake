import { Vector3 } from 'three';
import type { V3 } from '../../engine/area';
import type { Tester } from '../../../tests/tester';
import { CAMP } from './layout';
import type { Nature } from './sounds';

/** Ring at the office, run a tap, walk to the tent sites, weigh down the plate with Theo's cooler and a log, take the map and drive to town. */
export default async function play(t: Tester) {
  const walk = (x: number, z: number) => t.walkTo(CAMP[0] + x, CAMP[1] + z);
  const here = (x: number, y: number, z: number): V3 => [CAMP[0] + x, y, CAMP[1] + z];
  await t.quiet();

  // Up the steps of the office, through the screen door to the counter and out again.
  await t.walkTo(30.1, -5);
  await t.walkTo(29.6, 0.6);
  await t.walkTo(27.2, -0.75);
  await t.move('office_door', 1);
  await t.walkTo(23, -3);
  await t.select('office_bell.ring');
  await t.walkTo(25, -1.95);
  await t.move('office_door', 1);
  await t.walkTo(27.2, -0.75);
  await t.walkTo(29.6, 0.6);

  await t.walkTo(12, 9.8);
  await t.walkTo(-11.3, 10);
  await t.walkTo(-12, -9.7);
  await t.walkTo(-38, -9.9);
  await walk(-0.9, 1.6);
  await walk(-0.9, 0);
  await t.select('camper.talk');
  await t.choose(1);
  await t.quiet();
  await walk(0.6, 0.6);
  await t.select('camper_dad.talk');
  await t.quiet();

  // Theo's cooler onto the plate.
  await walk(-0.9, 0.8);
  await walk(-2.2, 0.6);
  await t.hold('theo_cooler');
  await walk(-0.9, 0.6);
  await walk(-0.9, -2.8);
  await walk(0, -3.6);
  await t.carry('theo_cooler', here(0, 0.8, -4.5), here(0, 0.22, -4.51));
  await t.quiet();

  // Not quite enough. One log beside it.
  await walk(-0.9, -2.8);
  await walk(-0.9, 0.8);
  await walk(-2.4, 1.3);
  await t.hold('log_6');
  await walk(-0.9, 0.8);
  await walk(-0.9, -2.8);
  await walk(0, -3.6);
  await t.carry('log_6', here(0, 0.8, -4.23), here(0, 0.15, -4.23));
  await t.until('the latch letting go', () => !t.area.find<{ locked: boolean }>('latch').locked);
  await t.crank('latch');
  await t.move('locker', 1);
  await t.quiet();

  await t.carry('theo_map', here(0, 1.05, -4.95), here(0, 1.1, -4.2));
  await t.flag('campers.odd');
  await t.quiet();

  // Animals call, never two of the same within a short while, and nothing calls from right beside the player.
  const { heard } = t.area.find<Nature>('nature');
  await t.until('eight animals', () => heard.length >= 8, 200);
  for (let i = 1; i < heard.length; i++) if (heard[i].call === heard[i - 1].call) throw new Error(`${heard[i].call} was heard twice in a row`);
  if (heard.some(({ at }) => new Vector3(...at).distanceTo(new Vector3(CAMP[0], 1.5, CAMP[1])) > 160)) throw new Error('An animal called from outside the world');

  // Back past the RV pads, with a drink of water, and out along the dock.
  await walk(-0.9, -2.8);
  await walk(-0.9, 1.6);
  await t.walkTo(-38, -9.9);
  await t.walkTo(-12, -9.7);
  await t.walkTo(-11.3, 10);
  await t.walkTo(-13.1, 14);
  await t.walkTo(-11.4, 23);
  await t.crank('tap_2');
  await t.walkTo(-11.4, 14);
  await t.walkTo(12, 10.6);
  await t.walkTo(14.6, 28.6);
  await t.walkTo(19.7, 30.2);
  await t.walkTo(21.4, 40);
  await t.walkTo(19.7, 30.2);
  await t.walkTo(14.6, 28.6);
  await t.walkTo(12.4, 10.6);

  // The truck stands ready.
  await t.walkTo(29.6, 0.6);
  await t.walkTo(30.1, -5);
  await t.walkTo(33.6, -8.6);
  await t.walkTo(33.4, -12.4);
  await t.select('truck.drive');
  await t.until('driving to town', () => t.leftFor === 'main-street');
}
