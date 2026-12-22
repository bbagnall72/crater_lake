import type { Tester } from '../../../tests/tester';

/** Everything the player does in area 13: look at the sleepers, try a wrong fuse, find Theo's, go on to the core. */
export default async function play(t: Tester) {
  // Arriving by the debug menu, the flashlight is in the sack. Take it out to see the cables, and put it back.
  await t.unpack('flashlight');
  await t.walkTo(0.6, 4.6);
  await t.stow('flashlight');
  await t.walkTo(0, 3);
  await t.quiet();

  await t.walkTo(-1.5, -1.4);
  await t.select('look_theo');
  await t.quiet();

  // Past the empty pod, which switches itself on.
  await t.walkTo(1.6, -4.8);
  await t.quiet();
  await t.select('label');
  await t.quiet();

  // A wrong fuse, and back again.
  await t.walkTo(-2.9, -7.6);
  await t.unscrew('fuse_thread_0');
  await t.carry('fuse_0', [-3.975, 1.25, -8.3]);
  await t.quiet();
  await t.fill('fuse_0', 'fuse_socket_0');
  await t.screw('fuse_thread_0');

  await t.unscrew('fuse_thread_3');
  await t.carry('fuse_3', [-2.925, 1.25, -8.3]);
  await t.flag('pods.seen');
  await t.choose(1);
  await t.quiet();

  await t.walkTo(0, -7);
  await t.walkTo(0, -10);
  await t.until('going to the core', () => t.leftFor === 'core', 5);
}
