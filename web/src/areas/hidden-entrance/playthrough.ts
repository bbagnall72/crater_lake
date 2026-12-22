import type { Tester } from '../../../tests/tester';

/** Everything the player does in area 11: lose the boulder in the pit, winch it back, bridge the pit, try again. */
export default async function play(t: Tester) {
  const boulder = () => t.area.find<{ home: boolean; fell: boolean }>('boulder_state');
  await t.walkTo(0, 8);
  await t.quiet();

  // First try: lever it with the beam, without looking where it goes.
  await t.walkTo(3.8, 7);
  await t.walkTo(3.8, 4.8);
  await t.walkTo(1.2, 4.8);
  await t.walkTo(-0.9, 4.8);
  await t.pry('beam', 'lever_spot');
  await t.until('the boulder in the pit', () => boulder().fell, 8);
  await t.quiet();

  // Winch it back.
  await t.walkTo(1.2, 4.8);
  await t.walkTo(3.8, 4.8);
  await t.walkTo(3.8, 7.6);
  await t.walkTo(-3.3, 7.8);
  await t.walkTo(-3.3, 4.6);
  await t.until('the drum to stop', () => !t.area.find<{ locked: boolean }>('winch').locked, 8);
  await t.crank('winch', 1);
  await t.until('the boulder back on the ledge', () => boulder().home, 8);

  // Falling into the pit is no dead end: steps lead out.
  await t.walkTo(-3.3, -1.8);
  await t.walkTo(0, -1.8);
  await t.walkTo(0, -3.7);
  await t.walkTo(2.2, -3.7);
  await t.walkTo(0, -1.8);

  // Bridge the pit.
  await t.walkTo(-3.4, 0);
  await t.hold('plank_a');
  await t.walkTo(-1.9, -3.7);
  await t.fill('plank_a', 'plank_left');
  await t.walkTo(-2.4, -1.8);
  await t.walkTo(3.2, -0.6);
  if (t.game.progress.sack.includes('crowbar')) await t.unpack('crowbar');
  await t.pry('crowbar', 'nails');
  await t.stow('crowbar');
  await t.hold('plank_b');
  await t.walkTo(1.9, -3.7);
  await t.fill('plank_b', 'plank_right');

  // Second try: let the ore cart do it.
  await t.walkTo(3.8, -2);
  await t.walkTo(3.8, 4.8);
  await t.walkTo(1.3, 4.8);
  await t.move('brake', 1);
  await t.flag('entrance.open', 10);
  await t.choose(1);
  await t.quiet();

  await t.walkTo(3.8, 4.8);
  await t.walkTo(3, -1.5);
  await t.walkTo(0, -2.4);
  await t.walkTo(0, -5);
  await t.walkTo(0, -10.6);
  await t.until('going into the ring', () => t.leftFor === 'ring-hub', 5);
}
