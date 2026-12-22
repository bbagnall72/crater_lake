import type { Tester } from '../../../tests/tester';

/** Everything the player does on main street: three bad answers, the photo, the clock and the way to the motel. */
export default async function play(t: Tester) {
  await t.quiet();

  // The motel waits until Wally has asked around.
  await t.walkTo(3, 6.2);
  await t.select('to_motel');
  await t.quiet();

  // The photo, from the sack or from the bench.
  await t.walkTo(-3.4, 4.9);
  const { sack, player, progress } = t.game;
  if (progress.sack.includes('picnic_photo')) {
    // Not t.unpack: with three things in the sack it can go round without ever reaching the photo.
    while (progress.sack.includes('picnic_photo')) sack.next(null);
    for (const prop of [...player.held]) if (prop.item && prop.item !== 'picnic_photo') await t.stow(prop.item);
  } else await t.hold('picnic_photo');

  await t.walkTo(-2.4, 4.9);
  await t.walkTo(-2.4, 0.5);
  await t.walkTo(-3.8, -0.4);
  await t.work('picnic_photo', 'show_peggy');
  await t.quiet();
  await t.stow('picnic_photo');
  await t.select('waitress.talk');
  await t.quiet();

  await t.walkTo(-3.8, -6.6);
  await t.select('grocer.talk');
  await t.quiet();
  await t.walkTo(-4.6, -5.6);
  await t.hold('broom');

  // Up to the clock, broom in hand.
  await t.walkTo(-3, -10.5);
  await t.walkTo(0, -12.2);
  await t.work('broom', 'clock_hand');
  await t.quiet();

  await t.walkTo(3, -10);
  await t.walkTo(3.8, -4);
  await t.select('sheriff.talk');
  await t.choose(0);
  await t.quiet();
  await t.flag('town.explored');

  await t.walkTo(3, 6.2);
  await t.select('to_motel');
  await t.until('leaving for the motel', () => t.leftFor === 'motel');
}
