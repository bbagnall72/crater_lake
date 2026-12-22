import { Object3D, Vector3 } from 'three';
import type { Ladder } from '../../engine/parts';
import type { Tester } from '../../../tests/tester';

const HEIGHT = 2.6;

/** Takes hold of a ladder with a hand and pulls up rung by rung, as in the headset. */
async function climb(t: Tester, name: string) {
  const { player } = t.game;
  const from = player.feet().y;
  const hand = new Object3D();
  player.rig.add(hand);
  const grip = t.area.find<Ladder>(name).grab(hand, player);
  for (let i = 0; i < 400 && player.feet().y - from < HEIGHT - 0.5; i++) {
    hand.position.y -= 0.02;
    hand.updateWorldMatrix(true, false);
    grip.update(1 / 72);
    await t.run(1 / 72);
  }
  grip.release();
  hand.removeFromParent();
  await t.run(0.3);
  const gained = player.feet().y - from;
  if (Math.abs(gained - HEIGHT) > 0.15) throw new Error(`Climbing ${name} gained ${gained.toFixed(2)} m`);
}

/** Goes down a ladder the quick way, by a click. */
async function down(t: Tester, name: string) {
  const { player } = t.game;
  const from = player.feet().y;
  t.area.find<Ladder>(name).click(player);
  await t.until(`being down ${name}`, () => from - player.feet().y > HEIGHT - 0.2, 5);
  await t.run(0.8);
}

/** Turns the head, and the hand with it, no faster than a person does. */
async function look(t: Tester, up: number, left: number) {
  const { camera } = t.game.player;
  const [x, y] = [camera.rotation.x, camera.rotation.y];
  for (let i = 1; i <= 30; i++) {
    camera.rotation.set(x + ((up - x) * i) / 30, y + ((left - y) * i) / 30, 0, 'YXZ');
    await t.run(1 / 72);
  }
}

/** Looks at a mark with the flashlight in hand, and expects to see it. */
async function see(t: Tester, name: string) {
  const to = t.area.find<Object3D>(name).position.clone().sub(t.game.player.head());
  await look(t, Math.atan2(to.y, Math.hypot(to.x, to.z)), Math.atan2(-to.x, -to.z));
  await t.until(`the flashlight shows ${name}`, () => t.area.find<Object3D>(name).visible, 2);
  await look(t, 0, 0);
}

export default async function play(t: Tester) {
  await t.quiet();
  const { player } = t.game;

  await t.walkTo(1.3, 5);
  if (t.game.progress.sack.includes('flashlight')) await t.unpack('flashlight');
  else await t.hold('flashlight');
  await t.walkTo(0, 4);
  await t.walkTo(0, 1.5);

  // The dead end first: up the wrong ladder and down again.
  await see(t, 'mark_wrong_ladder');
  await t.walkTo(-2, -1.15);
  await climb(t, 'ladder_b');
  await down(t, 'ladder_b');

  await see(t, 'mark_start');
  await t.walkTo(0, -1.15);
  await t.walkTo(2, -1.15);
  await climb(t, 'ladder_a');

  await t.walkTo(0.7, -2.15);
  await t.walkTo(0.7, -1.3);
  await see(t, 'mark_crawl');
  await t.walkTo(0.7, -0.6);
  player.crouched = true;
  await t.run(0.6);
  await t.walkTo(0.7, 1.4);
  player.crouched = false;
  await t.run(0.6);
  await t.walkTo(0.7, 2.45);
  await t.walkTo(2.1, 2.45);
  await climb(t, 'ladder_c');

  await t.walkTo(-1.5, 1.9);
  await see(t, 'mark_west');
  await t.walkTo(-1.5, 1);
  player.crouched = true;
  await t.run(0.6);
  await t.walkTo(-1.5, -0.9);
  player.crouched = false;
  await t.run(0.6);
  await t.walkTo(-2, -1.15);
  await climb(t, 'ladder_d');

  // Behind the lamp: switch it on and swing it round to the lake.
  await t.walkTo(-1, -2.3);
  await t.walkTo(-1, -0.7);
  await t.walkTo(0.4, -0.7);
  await t.move('lamp_switch', 1);
  await t.quiet();
  if (!t.area.find<{ locked: boolean }>('searchlight').locked) throw new Error('The searchlight swings with the brake on');
  await t.walkTo(0, -0.7);
  await t.crank('brake');
  await t.walkTo(0.4, -0.7);
  await t.move('searchlight', 1);
  await t.choose(1);
  await t.flag('lake.anomaly_seen', 60);
  await t.quiet();
  if (!t.area.find<Object3D>('rings').visible) throw new Error('No rings under the lake');

  // All the way down and on to Amos.
  await t.walkTo(-1, -0.7);
  await t.walkTo(-1, -2.15);
  await t.walkTo(-2, -2.15);
  await down(t, 'ladder_d');
  await t.walkTo(-1.5, -0.9);
  player.crouched = true;
  await t.run(0.6);
  await t.walkTo(-1.5, 1);
  player.crouched = false;
  await t.run(0.6);
  await t.walkTo(2.1, 1.45);
  await down(t, 'ladder_c');
  await t.walkTo(0.7, 2.45);
  await t.walkTo(0.7, 1.4);
  player.crouched = true;
  await t.run(0.6);
  await t.walkTo(0.7, -0.6);
  player.crouched = false;
  await t.run(0.6);
  await t.walkTo(0.7, -2.15);
  await t.walkTo(2, -2.15);
  await down(t, 'ladder_a');
  await t.walkTo(0, 1.5);
  await t.walkTo(0, 4);
  await t.walkTo(12, 4);
  await t.until('walking to Amos', () => t.leftFor === 'codger');
}
