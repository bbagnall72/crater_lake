import type { Tester } from '../../../tests/tester';

const state = (t: Tester) => t.area.find<{ ending: string; step: string }>('endings');
const at = (t: Tester, step: string, seconds = 60) => t.until(`step ${step}`, () => state(t).step === step, seconds);

/** Both endings of area 17. The test arrives without having sent the video, so the starship comes first. */
export default async function play(t: Tester) {
  if (state(t).ending !== 'ship') throw new Error('Expected the starship first');
  await t.walkTo(1.3, 2);
  await t.quiet();
  await t.hold('camera');
  await t.walkTo(0, 0);
  await t.fill('camera', 'tripod');
  await t.crank('knob');
  await at(t, 'cap');
  await t.unscrew('cap_thread');
  await t.carry('cap', [0, 1.3, -0.8], [-0.5, 0.1, -0.6]);
  await at(t, 'lever', 120);
  await t.walkTo(2, 0.6);
  await t.move('last_lever', 1);
  await t.choose(0);
  await t.until('the studio', () => state(t).ending === 'fame', 20);
  await falseFame(t);
}

/** Ending A by itself, from arriving in the studio to the closing screen. */
export async function falseFame(t: Tester) {
  await t.until('the welcome to be over', () => state(t).step === 'award', 90);
  await t.walkTo(0, 1.6);
  await t.walkTo(-2.7, 1.5);
  await t.hold('award_1');
  await t.quiet();
  await t.carry('award_1', [-2.7, 1.1, 0.8], [-2.7, 0.9, 0.6]);
  await t.walkTo(0, 1.8);
  await t.walkTo(2.8, 1.4);
  await t.hold('marshmallow');
  await t.work('marshmallow', 'toast_spot');
  await t.carry('marshmallow', [3.5, 1, 0.4], [3.5, 0.8, 0.4]);
  await at(t, 'curtain');
  await t.walkTo(0, 2.6);
  await t.walkTo(-3.6, 1.8);
  await t.hold('cloth');
  await t.walkTo(-4.8, 1);
  await t.move('curtain', 1);
  await at(t, 'wipe');
  await t.work('cloth', 'glass');
  await t.until('the end', () => state(t).step === 'end', 90);
  await t.flag('game.finished');
  await t.choose(1);
}
