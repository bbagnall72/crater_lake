import type { Tester } from '../../../tests/tester';

/** Area 12: poke the ball into the bucket, stand the totems in order, look at the blank picture, go to the pods. */
export default async function play(t: Tester) {
  await t.walkTo(0, 0.5);
  await t.quiet();

  // The ball. The staff goes in through the slot just east of it, then sweeps west.
  await t.walkTo(-1.9, -0.8);
  await t.carry('staff', [-1.2, 1.02, -1.1], [-2.08, 1.02, -1.4], [-2.08, 1.02, -2.02], [-2.7, 1.02, -2.02], [-2.7, 1.02, -1.4], [-1.2, 0.9, -1.1]);
  await t.flag('hub.ball_solved', 15);
  await t.quiet();

  // The totems: fish, frog, deer, each twisted home.
  await t.walkTo(5.8, 0.2);
  await t.walkTo(6.9, 0.8);
  await t.hold('fish');
  await t.walkTo(5.8, 0.2);
  await t.walkTo(2.2, -1.3);
  await t.fill('fish', 'stand_1');
  await t.screw('seat_1');
  await t.walkTo(-3.2, 1.6);
  await t.hold('frog');
  await t.walkTo(3.4, -1.3);
  await t.fill('frog', 'stand_2');
  await t.screw('seat_2');
  await t.walkTo(4.6, 1.6);
  await t.hold('deer');
  await t.walkTo(4.6, -1.3);
  await t.fill('deer', 'stand_3');
  await t.screw('seat_3');
  await t.flag('hub.totems_solved', 5);
  await t.quiet();

  await t.walkTo(1, -1.2);
  await t.select('blank');
  await t.choose(1);
  await t.quiet();
  await t.run(3);

  // West along the ring to the pods.
  for (const [x, z] of [[-4, 0], [-6, 0], [-8.8, 0.25], [-11.5, 0.97], [-14, 2.15], [-16.3, 3.76], [-17.5, 4.75]]) await t.walkTo(x, z);
  await t.until('leaving for the pods', () => t.leftFor === 'pods', 5);
}
