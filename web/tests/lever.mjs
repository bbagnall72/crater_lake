// A branch as a lever, worked the way people do it: pulled toward oneself in a straight line, with a hand that strays from the arc.
import { launch } from './lib.mjs';

const { open, finish, check } = await launch(+(process.env.PORT ?? 5391));
const WAYS = { 'pulled back': [-0.62, -0.2, 0.24], 'leaned on': [0, -0.75, 0], 'pulled down and aside': [-0.35, -0.5, 0.3], 'pulled back, sliding along it': [-0.8, -0.15, 0.3] };
for (const [way, to] of Object.entries(WAYS)) {
  const page = await open('?area=lake-road', 640, 400);
  const result = await page.evaluate(async (to) => {
    const { Tester } = await import('/tests/tester.ts');
    const { Vector3, Quaternion } = await import('/@id/three');
    const { area, player } = game;
    game.renderer.setAnimationLoop(null);
    const t = new Tester(game);
    await t.run(0.5);
    const pickup = area.find('pickup');
    pickup.riding = false;
    player.ride(null);
    const place = area.find('stump_lever');
    player.placeAt(new Vector3(-6.4, 0, -18.4), -90);
    await t.run(0.3);
    area.physics.moveTo(area.find('branch'), new Vector3(-6.3, 1.1, -17.6));
    const branch = t.take('branch');
    const rest = new Vector3(...place.pry.rest).normalize();
    const { hand } = t;
    // Its end goes in along the way it will rest.
    await t.reach(hand.position.clone().setY(1.7));
    const tip = () => branch.tip.clone().normalize().applyQuaternion(branch.mesh.quaternion);
    hand.quaternion.premultiply(new Quaternion().setFromUnitVectors(tip(), rest.clone().negate()));
    await t.run(0.5);
    const goal = place.position().sub(branch.mesh.localToWorld(branch.tip.clone()).sub(hand.position));
    await t.reach(goal.clone().addScaledVector(rest, 0.5));
    await t.reach(goal, () => place.tool === branch);
    if (place.tool !== branch) return { why: 'it did not go in' };
    // Let go of it once: it stays where it is.
    t.drop(branch);
    await t.run(1);
    const left = branch.mesh.position.clone();
    await t.run(1);
    const stays = !!branch.stuck && left.distanceTo(branch.mesh.position) < 0.01;
    // Take hold near its free end and pull with a hand that shakes.
    const end = branch.mesh.localToWorld(branch.tip.clone().multiplyScalar(-0.75));
    hand.position.copy(end);
    hand.updateMatrixWorld(true);
    game.player.physics.carry(branch, hand);
    await t.run(0.1);
    let off = 0;
    for (let i = 0; i < 90 && !place.done; i++) {
      hand.position.copy(end).addScaledVector(new Vector3(...to), i / 80).add(new Vector3(Math.sin(i * 0.9), Math.sin(i * 1.3), Math.cos(i * 0.7)).multiplyScalar(0.03));
      hand.updateMatrixWorld(true);
      await t.run(1 / 72);
      if (!place.done && !place.tool) off++;
    }
    return { stays, done: place.done, off, pushed: place.pushed };
  }, to);
  check(`the log is levered off the stump, ${way}`, result.stays && result.done && !result.off, JSON.stringify(result));
  await page.close?.();
}
await finish();
