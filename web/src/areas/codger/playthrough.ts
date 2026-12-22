import type { Tester } from '../../../tests/tester';

/** Everything the player does in area 8: meet Amos, build the trap, catch the deputy, leave by the back gate. */
export default async function play(t: Tester) {
  const trap = () => t.area.find<{ atBait: boolean; caught: boolean }>('trap');
  await t.walkTo(0, 4);
  await t.quiet();
  await t.walkTo(-3, -0.3);
  const deputy = () => t.area.find<{ group: { position: { x: number } } }>('deputy').group.position.x;
  await t.until('the deputy to be out of earshot', () => deputy() > 4, 60);
  await t.select('codger.talk');
  await t.quiet();

  // The stick under the crate.
  await t.walkTo(-6, 0);
  await t.hold('stick');
  await t.walkTo(2.6, 2.6);
  await t.move('crate', 1);
  await t.carry('stick', [2.45, 0.4, 2.5]);
  await t.fill('stick', 'stick_spot');

  // The string.
  await t.walkTo(0.6, 2.8);
  await t.walkTo(-1.2, -0.8);
  await t.hold('string');
  await t.walkTo(0.6, 2.8);
  await t.walkTo(2.6, 2.6);
  await t.carry('string', [2.45, 0.45, 2.5]);
  await t.work('string', 'knot');
  await t.run(1);

  // The bait.
  await t.walkTo(3, 4.8);
  await t.walkTo(1.6, 5);
  await t.hold('ticket');
  await t.walkTo(1.8, 3.2);
  await t.carry('ticket', [2, 0.2, 2.5]);
  await t.fill('ticket', 'bait_spot');

  // Behind the woodpile.
  await t.walkTo(5, 5.3);
  await t.until('the deputy at the bait', () => trap().atBait, 90);
  await t.move('string_pull', 1);
  await t.until('caught', () => trap().caught, 5);
  await t.choose(1);
  await t.flag('codger.trusts', 90);
  await t.quiet();

  await t.walkTo(3.4, 5.2);
  await t.walkTo(3.4, 0);
  await t.walkTo(-1.6, -1);
  await t.stow('glyph_sheet');
  await t.walkTo(4.8, -6.6);
  await t.move('north_gate', 1);
  await t.walkTo(5, -9.4);
  await t.until('leaving for the balloon', () => t.leftFor === 'balloon', 5);
}
