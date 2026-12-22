import type { Tester } from '../../../tests/tester';

/** Check in, sleep, clear the window, look, and tell two people who do not believe it. */
export default async function play(t: Tester) {
  await t.run(2);
  await t.quiet();
  await t.walkTo(-5, -1);
  await t.walkTo(-7, -1);
  await t.select('clerk.talk');
  await t.until('checked in', () => t.game.progress.notes.some((n) => n.id === 'motel.sleep'), 60);
  await t.quiet();

  // Room 6.
  await t.walkTo(-5, -1);
  await t.walkTo(1.35, 0.8);
  await t.move('door6', 1);
  await t.walkTo(1.35, 3);
  await t.walkTo(0.4, 4.4);
  await t.walkTo(0.6, 3.1);
  await t.move('blanket', 1);
  await t.until('night', () => !t.game.player.locked, 60);
  await t.quiet();

  // The chair is on the rug, the rug is under the dresser.
  await t.carry('chair', [-1.2, 1.1, 3.6], [0, 1.1, 4.6], [0.1, 0.4, 5]);
  await t.walkTo(0.4, 4.6);
  await t.walkTo(-0.4, 4.25);
  await t.move('rug', 1);
  await t.quiet();

  // The bolt, with the spare wrench or your own.
  await t.walkTo(0.2, 4.6);
  await t.walkTo(0.2, 2.9);
  if (t.game.progress.sack.includes('wrench')) await t.unpack('wrench');
  else {
    await t.walkTo(0.2, 5.1);
    await t.walkTo(-1, 5.1);
    await t.hold('wrench');
    await t.walkTo(0.2, 5.1);
    await t.walkTo(0.2, 2.9);
  }
  await t.unscrew('bolt', 'wrench');
  await t.stow('wrench');
  await t.quiet();

  // With the lamp on she sees him first.
  await t.move('shutter', 1);
  await t.until('she waves and the shutter falls shut', () => !t.area.find<{ open: boolean }>('shutter').open, 30);
  await t.quiet();
  await t.walkTo(0.4, 4.6);
  await t.move('lamp_chain', 1);
  await t.walkTo(0.2, 2.9);

  await t.move('shutter', 1);
  await t.walkTo(-0.8, 2.8);
  await t.run(3);
  await t.until('the end of the hand', () => !t.game.player.locked, 90);
  await t.quiet();

  // Nobody believes him.
  await t.walkTo(0.2, 3);
  await t.walkTo(0.4, 4.8);
  await t.hold('handset');
  await t.choose(1);
  await t.flag('motel.window_seen', 120);
  await t.until('morning', () => !t.game.player.locked, 60);
  await t.quiet();

  await t.walkTo(0.5, 3.1);
  await t.walkTo(1.35, 3);
  await t.walkTo(1.35, 0.8);
  await t.walkTo(-5, -1);
  await t.walkTo(-5.5, -4);
  await t.select('to_scout_camp');
  await t.run(1);
}
