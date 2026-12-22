import type { Tester } from '../../../tests/tester';

/** Everything the player does in area 1, from the ditch to driving off. */
export default async function play(t: Tester) {
  await t.quiet();

  // Dot calls.
  await t.walkTo(1.8, -2.2);
  await t.select('phone');
  await t.choose(0);
  await t.quiet();

  // The wrench is in the truck bed, the bad plug under the hood.
  await t.walkTo(1.7, -0.3);
  await t.move('toolbox', 1);
  await t.hold('wrench');
  await t.walkTo(1.9, -3.6);
  await t.walkTo(1.3, -4.6);
  await t.move('hood_latch', 1);
  await t.move('hood', 1);
  await t.unscrew('plug_thread', 'wrench');
  await t.carry('old_plug', [0.6, 1.4, -3.6], [1.4, 1, -3.8]);
  await t.quiet();

  // The house.
  await t.walkTo(1.8, -5.2);
  await t.stow('wrench');
  await t.walkTo(10, -4.8);
  // Round the back for the crowbar, then the boards.
  await t.walkTo(20.2, -4.8);
  await t.walkTo(20.2, -8.7);
  await t.stow('crowbar');
  await t.walkTo(20.2, -4.8);
  await t.walkTo(10, -4.8);
  await t.walkTo(10.4, -8);
  await t.unpack('crowbar');
  for (const board of [1, 2, 3]) await t.pry('crowbar', `nails_${board}`);
  await t.stow('crowbar');
  await t.move('house_door', 1);
  await t.walkTo(12.9, -8.2);
  await t.quiet();
  await t.carry('hermit_note', [13, 1.4, -9.8], [12.9, 1.1, -10.4]);
  await t.walkTo(14.4, -10.4);
  await t.stow('picnic_photo');
  await t.move('drawer_1', 1);
  await t.carry('long_plug', [14.6, 1.4, -11], [14.4, 1, -10.2]);
  await t.walkTo(14.6, -7.9);
  await t.stow('flashlight');
  await t.walkTo(16.6, -7.6);
  await t.walkTo(17, -8.3);
  await t.unpack('wrench');
  await t.unscrew('generator_thread', 'wrench');
  await t.stow('wrench');
  await t.hold('good_plug');
  await t.quiet();

  // Back in the dark, with the plug in one hand.
  for (const [x, z] of [[16.6, -7.6], [14.6, -7.6], [12.9, -8.2], [10.4, -8.2], [10, -5.6], [1.8, -5.2], [1.3, -4.6]]) await t.walkTo(x, z);
  await t.fill('good_plug', 'plug_socket');
  await t.unpack('wrench');
  await t.screw('plug_thread', 'wrench');
  await t.stow('wrench');
  await t.quiet();
  await t.move('hood', 0);
  await t.walkTo(2, -3.6);
  await t.walkTo(2, -1.6);
  await t.crank('ignition_key');
  await t.flag('truck.fixed', 90);
  await t.until('driving off', () => t.leftFor === 'lake-road');
}
