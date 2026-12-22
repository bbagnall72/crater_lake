import type { Tester } from '../../../tests/tester';
import type { Flight } from './flight';

/** Everything the player does in area 9: board, cast off, miss once and go round, then hook the mountain and wind down. */
export default async function play(t: Tester) {
  const state = t.area.find<{ flight: Flight; ropes: number; bags: number }>('balloon_state');
  const { flight } = state;

  /** Keeps to a height with short pulls, as a player does, until something is so. */
  const fly = async (height: number, what: string, done: () => boolean) => {
    for (let i = 0; i < 400 && !done(); i++) {
      const soon = flight.at.y + flight.speed.y * 2;
      if (soon < height - 1.5) await t.move('burner', 1);
      else if (soon > height + 2.5) await t.move('vent', 1);
      await t.run(1.2, done);
    }
    if (!done()) throw new Error(`${what}: at ${flight.at.toArray().map((n) => n.toFixed(0))}, ${flight.mode}`);
  };

  await t.quiet();
  await t.walkTo(2.6, 0);
  await t.move('gate', 1);
  await t.walkTo(0.2, 0);
  await t.choose(1);
  await t.quiet();

  // The lever does nothing useful yet.
  await t.move('burner', 1);
  await t.run(2);
  if (flight.mode !== 'ground') throw new Error('It took off while tied down');

  await t.move('gate', 0);
  for (const i of [1, 2, 3]) await t.untie(`mooring_${i}`);
  if (state.ropes) throw new Error(`${state.ropes} ropes still hold`);
  await t.carry('bag_1', [-0.55, 1, -1.8]);
  await t.carry('bag_2', [1.8, 1, -0.78]);
  await t.carry('bag_3', [0, 1, 1.8]);
  if (state.bags) throw new Error(`${state.bags} bags are still on`);
  await t.quiet();

  // First try: straight up and north without lining up or using the anchor. The current brings it round again.
  await t.move('burner', 1);
  await t.until('liftoff', () => flight.mode === 'free', 5);
  await fly(46, 'the loop never came', () => flight.loops > 0);
  await fly(46, 'the loop never ended', () => flight.mode === 'free');

  // Second try, with the anchor over the side.
  await t.carry('anchor', [-1.3, 1.6, 0], [-1.8, 1.4, 0]);
  await fly(46, 'the anchor never caught', () => flight.mode === 'hooked');
  await t.quiet();
  await t.crank('winch');
  await t.flag('balloon.landed', 5);
  await t.quiet();

  await t.move('gate', 1);
  await t.walkTo(2.6, 0);
  await t.walkTo(7.4, 0);
  await t.until('entering the observatory', () => t.leftFor === 'observatory', 5);
}
