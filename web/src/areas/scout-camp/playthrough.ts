import { Vector3 } from 'three';
import type { Tester } from '../../../tests/tester';
import type { Prop } from '../../engine/physics';

/** Shoot the lever, open the gas valve, burn the net, stack three crates in the sunbeam, lift the lid, take the logbook and walk to the fire tower. */
export default async function play(t: Tester) {
  await t.quiet();

  // The bow, and an arrow into the board on the far bank.
  await t.walkTo(0, 4.4); // round the truck
  await t.walkTo(-3.4, 4.6);
  await t.hold('bow');
  await t.walkTo(0, 3);
  await t.walkTo(2, 1);
  const bow = t.area.find<Prop>('bow');
  const { camera } = t.game.player;
  const target = new Vector3(2.8, 1.45, -4);
  for (let i = 0; i < 3; i++) {
    const way = target.clone().sub(bow.mesh.position);
    camera.rotation.set(Math.atan2(way.y, Math.hypot(way.x, way.z)), Math.atan2(-way.x, -way.z), 0, 'YXZ');
    await t.run(0.4);
  }
  bow.use!(true);
  await t.run(1);
  bow.use!(false);
  await t.flag('scout.bridge_down', 5);
  await t.stow('bow');
  camera.rotation.set(0, 0, 0, 'YXZ');
  await t.quiet();

  // Across, and light the torch at the gas lamp.
  await t.walkTo(0, 1);
  await t.walkTo(0, -4);
  await t.walkTo(2.3, -5.2);
  await t.crank('valve');
  await t.quiet();
  const torch = t.take('torch');
  await t.reach(new Vector3(2.4, 1.6, -6));
  await t.reach(new Vector3(1.74, 1.6, -6));
  await t.reach(new Vector3(1.74, 1.33, -6));
  await t.until('the torch burning', () => torch.tag === 'fire', 3);
  await t.reach(new Vector3(1.74, 1.6, -6));
  t.drop(torch);
  t.game.player.give(torch);

  await t.walkTo(0, -5);
  await t.walkTo(-3.3, -5.6);
  await t.work('torch', 'net');
  await t.stow('torch');
  await t.quiet();

  // Three crates make a shadow.
  await t.walkTo(-5.6, -4.3);
  for (const [i, y] of [0.205, 0.61, 1.015].entries()) {
    const name = `crate_${4 - i}`;
    const from = t.area.find<Prop>(name).mesh.position.clone();
    await t.carry(name, [from.x, 1.7, from.z], [-4.3, 1.7, -6.6], [-4.3, y, -6.6]);
  }
  await t.until('the lock letting go', () => !t.area.find<{ locked: boolean }>('cache').locked, 5);
  await t.quiet();

  await t.walkTo(-2.3, -5.6);
  await t.walkTo(-2.3, -9);
  await t.move('cache', 1);
  await t.flag('scout.cache_open');
  await t.carry('logbook', [-1.75, 0.92, -9.6], [-1.9, 1.3, -9.2]);
  await t.choose(1);
  await t.quiet();

  await t.walkTo(-2.3, -5.6);
  await t.walkTo(0, -6);
  await t.walkTo(0.2, -12);
  await t.walkTo(3, -13.6);
  await t.until('walking to the tower', () => t.leftFor === 'fire-tower');
}
