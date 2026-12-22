import { Group, Vector3 } from 'three';
import type { Tester } from '../../../tests/tester';
import type { TwoHandLever } from './lever';

const RIGHT = ['sheriff', 'waitress', 'grocer', 'clerk', 'amos'];

/** Everything the player does in area 14: a wrong order first, then the right one, then the lever with both hands. */
export default async function play(t: Tester) {
  const state = () => t.area.find<{ wrong: number; solved: boolean; off: boolean }>('shutdown');
  const spot = (i: number) => -1.8 + i * 0.9;
  const bench = async () => { await t.walkTo(3.2, 1); };

  await t.walkTo(0, 2);
  await t.quiet();

  /** Carries a figure from where the player is to a stand. */
  const seat = async (who: string, stand: number) => {
    await t.hold(`figure_${who}`);
    await t.walkTo(spot(stand), 0.9);
    await t.fill(`figure_${who}`, `stand_${stand + 1}`);
  };

  // Amos in front and the sheriff at the end: wrong, but nothing is lost.
  const first = ['amos', 'waitress', 'grocer', 'clerk', 'sheriff'];
  for (let i = 0; i < 5; i++) {
    await bench();
    await seat(first[i], i);
    await t.walkTo(spot(i), 1.4);
  }
  await t.until('the machine to refuse the order', () => state().wrong === 1, 5);
  await t.quiet();

  // Swap the two that are wrong. They come out by pulling.
  const park = async (who: string, stand: number, x: number) => {
    await t.walkTo(spot(stand), 0.9);
    await t.carry(`figure_${who}`, [spot(stand), 1.3, 0.4], [x, 0.3, 1.2]);
  };
  await park('amos', 0, -1.8);
  await park('sheriff', 4, 1.8);
  await t.walkTo(1.8, 1.9);
  await seat('sheriff', 0);
  await t.walkTo(-1.8, 1.9);
  await seat('amos', 4);
  if (RIGHT.some((who, i) => t.area.find<{ socket: { prop: { name: string } | null } }>(`lamp_${i + 1}`).socket.prop?.name !== `figure_${who}`)) {
    throw new Error('The figures are not on their stands');
  }
  await t.until('the order accepted', () => state().solved, 5);
  await t.choose(1);
  await t.quiet();

  // Both hands on the two grips, pulled round and down together.
  await t.walkTo(1.2, 0.9);
  await t.walkTo(1.2, -0.7);
  await t.walkTo(0, -0.8);
  const lever = t.area.find<TwoHandLever>('lever');
  const hands = [-0.36, 0.36].map((x) => {
    const hand = new Group();
    hand.position.set(x, 1.45, -1.6);
    t.area.scene.add(hand);
    return hand;
  });
  const grips = lever.grips.map((handle, i) => {
    if (handle.distance(hands[i].position) > 0.1) throw new Error('The lever grip is not where the hand is');
    return handle.grab(hands[i], t.game.player);
  });
  if (hands[0].position.distanceTo(t.game.player.head()) > 1.4) throw new Error('The lever is out of reach');
  const pull = async (angle: number, which = [0, 1]) => {
    for (const i of which) hands[i].position.copy(new Vector3(hands[i].position.x, 0.9 + 0.55 * Math.cos(angle), -1.6 + 0.55 * Math.sin(angle)));
    for (const grip of grips) grip.update(1 / 72);
    await t.run(1 / 36);
  };
  for (let a = 0; a <= 1; a += 0.05) await pull(a, [0]);
  if (lever.value > 0.01) throw new Error('One hand moved the lever');
  for (let a = 0; a <= 1.6 && !state().off; a += 0.02) await pull(a);
  await t.until('the shutdown', () => state().off, 5);
  await t.flag('androids.off', 60);
  await t.until('leaving', () => t.leftFor === 'aftermath', 10);
}
