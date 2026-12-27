// Walk through both washrooms and work the plumbing by hand.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5278);
const page = await open('?area=campground', 960, 600);
try {
  const result = await page.evaluate(async () => {
    const { Group, Vector3 } = await import('/@id/three');
    const { Tester } = await import('/tests/tester.ts');
    const { game } = window;
    game.renderer.setAnimationLoop(null);
    const t = new Tester(game);
    const hand = new Group();
    t.area.scene.add(hand);
    const assert = (ok, message) => { if (!ok) throw new Error(message); };
    const origin = new Vector3(-5.6, 0, -14.3);
    const put = (x, z) => game.player.placeAt(origin.clone().add(new Vector3(x, 0.1, z)), 0);
    const walk = (x, z) => t.walkTo(origin.x + x, origin.z + z, 0.045);
    const hinge = async (name, arm, axis, angle, slide) => {
      const part = t.area.find(name);
      const centre = part.part.getWorldPosition(new Vector3());
      hand.position.copy(centre).add(arm);
      assert(part.distance(hand.position) < 0.05, `${name} grip is out of reach of its collider`);
      const grip = part.grab(hand);
      for (let i = 1; i <= 48; i++) {
        const offset = arm.clone().applyAxisAngle(axis, angle * i / 48);
        if (slide) offset.addScaledVector(slide, i / 48);
        hand.position.copy(centre).add(offset);
        grip.update(1 / 72);
        await t.run(1 / 72);
      }
      assert(part.value > 0.92, `${name} failed to open`);
      grip.release();
    };
    const y = new Vector3(0, 1, 0);
    const down = new Vector3(0, -0.064, 0);
    const lever = (name) => hinge(`washroom_flush_${name}`, new Vector3(0.065, 0, 0), y, 0, down);
    const played = [];
    const play = t.area.sound.play.bind(t.area.sound);
    t.area.sound.play = (effect, ...args) => {
      if (effect.startsWith('flush_')) played.push(t.area.time);
      return play(effect, ...args);
    };
    put(-1.2, 2.22);
    await t.run(0.15);
    for (const [name, x] of [['women', -1.2], ['men', 1.2]]) {
      await hinge(`washroom_${name}`, new Vector3(0.79, 0.96, 0.074), y, -1.8);
      await walk(x, 0.70);
      assert(game.player.feet().y >= 0.11, `${name} floor has no support`);
      await t.crank(`washroom_tap_${name}`);
      await t.crank(`washroom_tap_${name}`, 0);
      for (const [bay, bx] of name === 'women' ? [['women_1', -1.565], ['women_2', -0.5925]] : [['men', 1.5625]]) {
        await walk(x, 0.09);
        await walk(bx, 0.09);
        await hinge(`washroom_stall_${bay}`, new Vector3(0.708, 0.8, 0.018), y, 1.77);
        await walk(bx, -0.75);
        await hinge(`washroom_lid_${bay}`, new Vector3(0, 0.011, 0.32), new Vector3(1, 0, 0), -1.65);
        const before = played.length;
        await lever(bay);
        assert(played.length === before + 1, `${bay} did not flush`);
        await t.run(0.7);
        await lever(bay);
        assert(played.length === before + 1, `${bay} flushed before refilling`);
        await t.run(5);
        await lever(bay);
        assert(played.length === before + 2, `${bay} did not flush after refilling`);
        await walk(bx, 0.09);
      }
      if (name === 'men') {
        const before = played.length;
        await lever('urinal');
        assert(played.length === before + 1, 'Urinal did not flush');
      }
      await walk(x, 1.15);
      await hinge(`washroom_${name}`, new Vector3(0.79, 0.96, -0.074), y, -1.8);
      await walk(x, 2.65);
      if (name === 'women') {
        await walk(1.2, 2.65);
        await walk(1.2, 2.22);
      }
    }
    return 'Two entrances, three stalls and toilet lids, flush lockouts, urinal, and two taps';
  });
  check('washroom', true, result);
} catch (error) {
  check('washroom', false, error.message);
}
await finish();
