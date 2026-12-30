// Real local-floor tracking in the simulated Quest 3, including the overnight area reload.
import fs from 'fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5394);
const page = await open('?emulate&culling-pixels&area=campground', 800, 500);
await page.click('#vr');
await page.waitForFunction('game.renderer.xr.isPresenting', null, { timeout: 30000 });
await page.evaluate(() => {
  const { player, area } = game;
  const V = player.rig.position.constructor;
  window.cot = { x: -29.3, y: 0.28, z: -37.23 };
  window.head = (x, y, z, up = 0) => {
    const at = player.rig.worldToLocal(new V(x, 0, z));
    xrDevice.position.set(at.x, y, at.z);
    xrDevice.quaternion.set(Math.sin(up / 2), 0, 0, Math.cos(up / 2));
  };
  window.heldFor = async (seconds) => {
    const end = game.area.time + seconds;
    await game.area.until(() => game.area.time >= end);
  };
  window.night = area;
  let sleeps = 0;
  const play = game.sound.play.bind(game.sound);
  game.sound.play = (effect, from, ...args) => {
    const bed = game.area.selectables.find((item) => item.name === 'go_to_sleep');
    if (effect === 'pillow' && from && from === bed?.object.parent) sleeps++;
    return play(effect, from, ...args);
  };
  window.sleepStarted = () => sleeps;
  window.refusals = 0;
  const say = area.say.bind(area);
  area.say = (node, ...args) => {
    if (node === 'not_my_tent') window.refusals++;
    return say(node, ...args);
  };
  player.placeAt(new V(cot.x, cot.y, cot.z + 0.55), 0);
  head(cot.x, 1.65, cot.z + 0.55);
  window.tracked = () => xrDevice.position.y;
});

const pictures = async (name) => {
  const picture = await page.evaluate('game.renderer.xr.getSession().__proj.picture()');
  fs.writeFileSync(`tests/out/bed-${name}.png`, Buffer.from(picture.split(',')[1], 'base64'));
};

await page.evaluate(async () => {
  head(cot.x, 0.61, cot.z + 0.45);
  await heldFor(0.9);
});
check('A low head beside the cot does not count', await page.evaluate('!refusals && !sleepStarted()'));
await page.evaluate(async () => {
  head(cot.x, 0.61, cot.z);
  await heldFor(0.31);
  head(cot.x, 1.65, cot.z);
  await heldFor(0.15);
});
check('A brief dip over the cot does not count', await page.evaluate('!refusals && !sleepStarted()'));
await page.evaluate(async () => {
  head(cot.x, 0.61, cot.z);
  await heldFor(1.65);
});
check('Wally refuses once per attempt before check-in', await page.evaluate('refusals === 1 && !sleepStarted()'));
await page.evaluate(async () => {
  head(cot.x, 1.65, cot.z);
  await heldFor(0.17);
  head(cot.x, 0.61, cot.z);
  await heldFor(0.95);
});
check('Raising the head allows a new attempt', await page.evaluate('refusals === 2 && !sleepStarted()'));

await page.evaluate(async () => {
  game.area.mark('checked_in');
  head(cot.x, 1.65, cot.z);
  await heldFor(0.2);
  head(cot.x, 0.61, cot.z);
});
await page.waitForFunction('sleepStarted() === 1');
check('Head within 28 cm above the cot starts the sleep sequence', await page.evaluate('!game.player.locked && tracked() > 0.6'));
await page.evaluate(async () => {
  head(cot.x, 1.25, cot.z);
  await heldFor(0.35);
});
check('Sitting up during sleep is free at once', await page.evaluate('game.player.restingAt === null && !game.player.locked && !game.player.camera.children.some((o) => o.material?.uniforms?.closure && o.visible)'));

await page.evaluate(async () => {
  game.progress.forget('campground');
  await game.load('campground');
  window.night = game.area;
  const { player } = game;
  player.placeAt(new player.rig.position.constructor(cot.x - 0.74, cot.y, cot.z + 0.45), 0);
  head(cot.x - 0.74, 1.65, cot.z + 0.45);
  game.area.mark('checked_in');
  await heldFor(0.3);
  head(cot.x - 0.74, 0.2, cot.z, 0.85);
});
await page.waitForFunction('sleepStarted() === 2');
await page.waitForFunction('game.player.camera.children.some((o) => o.material?.uniforms?.closure?.value > 0.5)');
await pictures('closing');
check('A headset on the real floor eases up to the pillow', await page.evaluate(() => {
  const h = game.player.head();
  return tracked() < 0.25 && h.y > cot.y + 0.53 && h.y < cot.y + 0.68;
}));
await page.waitForFunction("game.area.id === 'dream'", null, { timeout: 90000 });
check('The dream starts in the same lying pose', await page.evaluate(() => {
  const { player } = game;
  const h = player.head(), forward = player.camera.getWorldDirection(h.clone());
  return player.restingAt && Math.abs(h.x - cot.x + 0.74) < 0.05 &&
    Math.abs(h.z - cot.z) < 0.05 && forward.y > 0.65;
}));
await page.evaluate(() => {
  game.toggleMenu();
  game.menu.selectables.find((row) => row.name === 'skip.dream').action();
});
await page.waitForFunction("game.area.id === 'campground' && game.area.time > 1.45", null, { timeout: 90000 })
  .catch(async (error) => {
    console.log(await page.evaluate(() => ({
      time: game.area.time, morning: game.area.marked('slept'), resting: game.player.restingAt,
      subtitle: game.dialogue.subtitle, vr: game.renderer.xr.isPresenting,
    })));
    throw error;
  });
await pictures('morning');
check('Morning keeps the player lying in the same spot and direction', await page.evaluate(() => {
  const { player } = game;
  const h = player.head();
  const forward = player.camera.getWorldDirection(h.clone());
  return game.area.marked('slept') && h.y > cot.y + 0.53 && Math.abs(h.x - cot.x + 0.74) < 0.05 &&
    Math.abs(h.z - cot.z) < 0.05 && forward.y > 0.65 && sleepStarted() === 2;
}));
await page.evaluate(async () => {
  head(cot.x - 0.74, 1.25, cot.z);
  await heldFor(0.55);
});
check('Standing returns the rig to its regular height', await page.evaluate(() => (
  game.player.restingAt === null && Math.abs(game.player.head().y - game.player.feet().y - 1.25) < 0.03
)));
await page.evaluate(async () => {
  await game.go('dream');
  await new Promise((done) => requestAnimationFrame(done));
});
await page.waitForFunction("game.area.id === 'campground' && !game.fading", null, { timeout: 15000 });
check('A second visit goes straight back to morning', await page.evaluate(() => (
  game.area.marked('slept') && game.progress.marked('dream.completed') && !game.progress.marked('dream.woke')
)));
await finish();
