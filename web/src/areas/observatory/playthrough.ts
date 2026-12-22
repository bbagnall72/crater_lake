import { Group, Vector3 } from 'three';
import type { Tester } from '../../../tests/tester';
import type { Crank } from '../../engine/parts';

/** Everything the player does in area 10: weigh the guesses, open the dome, focus, set the dials, take the trail. */
export default async function play(t: Tester) {
  await t.walkTo(0, 0.5);
  await t.quiet();
  await t.walkTo(0, -3);
  await t.select('scientist.talk');
  await t.quiet();

  // Five guesses, one of each size and two more.
  const picks = ['plenty_1', 'some_1', 'few_1', 'some_2', 'plenty_2'];
  for (let i = 0; i < picks.length; i++) {
    await t.walkTo(2.6, -3.1);
    await t.hold(picks[i]);
    await t.walkTo(2.2, -3.8);
    await t.walkTo(2.2, -7 + i * 0.5);
    await t.fill(picks[i], `cup_${i + 1}`);
  }
  await t.choose(1);
  await t.until('the dome wheel to be free', () => !t.area.find<Crank>('dome_wheel').locked, 60);
  await t.quiet();

  await t.walkTo(1.5, -8.8);
  await t.walkTo(-3.2, -9.3);
  await t.crank('dome_wheel');
  await t.quiet();

  await t.walkTo(-2.4, -5.45);
  await turnTo(t, 'focus', 0.65);
  await t.quiet();

  await t.walkTo(-0.4, -9.2);
  await turnTo(t, 'dial_1', 2 / 3);
  await turnTo(t, 'dial_2', 1 / 3);
  await turnTo(t, 'dial_3', 1);
  await t.walkTo(1.6, -9.3);
  await t.move('projector', 1);
  await t.flag('entrance.located');
  await t.quiet();

  await t.walkTo(0, -3);
  await t.walkTo(0, 0);
  await t.walkTo(11, 4);
  await t.move('trail_gate', 1);
  await t.walkTo(14, 4);
  await t.until('leaving for the mine', () => t.leftFor === 'hidden-entrance', 5);
}

/** Takes hold of a wheel, goes round with it to a mark, and lets go. */
async function turnTo(t: Tester, name: string, value: number) {
  const wheel = t.area.find<Crank>(name);
  if (wheel.locked) throw new Error(`${name} is locked`);
  const axis = wheel.line();
  const centre = wheel.part.getWorldPosition(new Vector3());
  const arm = new Vector3(0.3, 0.5, 0.7).projectOnPlane(axis).setLength(0.12);
  const hand = new Group();
  hand.position.copy(centre).add(arm);
  t.area.scene.add(hand);
  const grip = wheel.grab(hand);
  for (let i = 0; i < 1000 && Math.abs(wheel.value - value) > 0.03; i++) {
    hand.position.copy(centre).add(arm.applyAxisAngle(axis, Math.sign(wheel.turns) * Math.sign(value - wheel.value) * 0.05));
    grip.update(1 / 72);
    await t.run(1 / 144);
  }
  grip.release();
  hand.removeFromParent();
  await t.run(0.5);
  if (Math.abs(wheel.value - value) > 0.07) throw new Error(`${name} is at ${wheel.value.toFixed(2)}, not ${value.toFixed(2)}`);
}
