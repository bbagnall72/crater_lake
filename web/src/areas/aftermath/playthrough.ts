import type { Tester } from '../../../tests/tester';

/** Everything the player does in area 15: lay Peggy to rest, look in on everybody, meet Theo, take the stair. */
export default async function play(t: Tester) {
  await t.quiet();
  await t.walkTo(-3.4, 0);
  await t.select('codger.talk');
  await t.quiet();

  await t.walkTo(-4.3, -0.2);
  await t.carry('pot', [-4.1, 1.3, -0.4], [-5.2, 0.86, 0.6]);
  await t.walkTo(-4.9, -0.2);
  await t.move('chair', 1);
  await t.walkTo(-3.6, -0.6);
  await t.move('sit', 1);
  await t.move('eyes', 1);
  await t.quiet();

  await t.walkTo(0, -5.5);
  await t.walkTo(-3.8, -7);
  await t.select('look_grocer');
  await t.quiet();
  await t.walkTo(3.6, -8);
  await t.select('look_peabodys');
  await t.quiet();
  await t.walkTo(3.6, -5);
  await t.select('radio');
  await t.quiet();
  await t.select('look_sheriff');
  await t.quiet();
  await t.walkTo(3.4, -2);
  await t.select('look_deputy');
  await t.quiet();
  await t.walkTo(3.8, 1);
  await t.walkTo(3.8, 2.8);
  await t.select('look_clerk');
  await t.quiet();

  await t.walkTo(0, -2);
  await t.walkTo(0, -11.5);
  await t.select('camper.talk');
  await t.choose(1);
  await t.flag('robots.known', 60);
  await t.quiet();
  await t.walkTo(0, -13);
  await t.walkTo(0, -20);
  await t.until('leaving for the sanctuary', () => t.leftFor === 'sanctuary', 10);
}
