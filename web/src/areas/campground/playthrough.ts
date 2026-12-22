import type { Tester } from '../../../tests/tester';

/** Meet the neighbours, weigh down the plate with Theo's cooler and a log, take the map and walk to town. */
export default async function play(t: Tester) {
  await t.quiet();

  await t.walkTo(-0.9, 0);
  await t.select('camper.talk');
  await t.choose(1);
  await t.quiet();
  await t.walkTo(0.9, 0.2);
  await t.select('camper_dad.talk');
  await t.quiet();

  // Theo's cooler onto the plate.
  await t.walkTo(-0.9, 0.8);
  await t.walkTo(-2.2, 0.6);
  await t.hold('theo_cooler');
  await t.walkTo(-0.9, 0.6);
  await t.walkTo(-0.9, -2.8);
  await t.walkTo(0, -3.6);
  await t.carry('theo_cooler', [0, 0.8, -4.5], [0, 0.22, -4.51]);
  await t.quiet();

  // Not quite enough. One log beside it.
  await t.walkTo(-0.9, -2.8);
  await t.walkTo(-0.9, 0.8);
  await t.walkTo(-2.4, 1.3);
  await t.hold('log_6');
  await t.walkTo(-0.9, 0.8);
  await t.walkTo(-0.9, -2.8);
  await t.walkTo(0, -3.6);
  await t.carry('log_6', [0, 0.8, -4.23], [0, 0.15, -4.23]);
  await t.until('the latch letting go', () => !t.area.find<{ locked: boolean }>('latch').locked);
  await t.crank('latch');
  await t.move('locker', 1);
  await t.quiet();

  await t.carry('theo_map', [0, 1.05, -4.95], [0, 1.1, -4.2]);
  await t.flag('campers.odd');
  await t.quiet();

  await t.walkTo(2.6, -3.8);
  await t.walkTo(2.6, -8.5);
  await t.until('walking to town', () => t.leftFor === 'main-street');
}
