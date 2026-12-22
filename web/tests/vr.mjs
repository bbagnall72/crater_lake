// Opens the page in Meta's simulated Quest 3 and checks entering VR, walking, turning, grabbing and leaving.
import fs from 'fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5261);
const page = await open('?emulate&area=test-room', 640, 360);
await page.click('#vr');
await page.waitForFunction('game.renderer.xr.isPresenting', null, { timeout: 30000 });
await page.waitForTimeout(1500);
check('VR draws through the same kind of layer as the headset', await page.evaluate('window.questLayers > 0 && !window.questErrors'));

const result = await page.evaluate(async () => {
  const { player, area: room } = game;
  const { left, right } = xrDevice.controllers;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const out = {};
  const prop = room.find('crate.low');
  const before = prop.mesh.position.clone();
  right.position.set(before.x - player.rig.position.x, before.y, before.z - player.rig.position.z);
  await wait(400);
  right.updateButtonValue('squeeze', 1);
  await wait(400);
  out.held = prop.held;
  right.position.y += 0.4;
  await wait(400);
  out.lifted = prop.mesh.getWorldPosition(before.clone()).y - before.y;
  right.updateButtonValue('squeeze', 0);
  await wait(1500);
  out.dropped = !prop.held && Math.abs(prop.mesh.position.y - before.y) < 0.01;
  out.landedAt = prop.mesh.position.y - before.y;
  const z = player.rig.position.z;
  left.updateAxes('thumbstick', 0, -1);
  await wait(500);
  left.updateAxes('thumbstick', 0, 0);
  await wait(200);
  out.walked = z - player.rig.position.z;
  right.updateAxes('thumbstick', 1, 0);
  await wait(500);
  right.updateAxes('thumbstick', 0, 0);
  out.turned = player.rig.rotation.y;
  await wait(200);
  out.keptPlace = player.feet().z;
  left.updateButtonValue('y-button', 1);
  await wait(200);
  left.updateButtonValue('y-button', 0);
  await wait(200);
  out.menu = game.menu?.selectables.length;
  // Point the right hand at the button that starts the area again.
  const row = game.menu.selectables.find((s) => s.name === 'restart').object;
  const to = row.getWorldPosition(player.head());
  const hand = player.rig.worldToLocal(player.head().lerp(to, 0.3));
  const aim = new player.camera.constructor();
  aim.position.copy(hand);
  aim.up.set(0, 1, 0);
  aim.lookAt(player.rig.worldToLocal(to.clone())); // a camera looks along -z, like a hand
  right.position.copy(hand);
  right.quaternion.copy(aim.quaternion);
  await wait(500);
  out.pointed = player.hands.map((h) => h.target?.name).find(Boolean);
  right.updateButtonValue('trigger', 1);
  await wait(200);
  right.updateButtonValue('trigger', 0);
  await wait(2500);
  out.restarted = game.area !== room && !game.menu;
  return out;
});
check('grip picks up a prop', result.held && result.lifted > 0.3, JSON.stringify(result));
check('letting go drops it back on the bench', result.dropped);
check('left stick walks forward', result.walked > 0.3);
check('right stick turns 30 degrees, once', Math.abs(result.turned + Math.PI / 6) < 0.01);
check('Y opens the menu, and pointing at a line and pressing the trigger chooses it', result.menu === 21 && result.pointed === 'restart' && result.restarted);
const picture = await page.evaluate('game.renderer.xr.getSession().__proj.picture()');
fs.writeFileSync('tests/out/vr.png', Buffer.from(picture.split(',')[1], 'base64'));
await page.evaluate('game.renderer.xr.getSession().end()');
await page.waitForTimeout(500);
check('leaving VR brings the page back', (await page.textContent('#vr')) === 'Enter VR', await page.textContent('#note'));
await page.click('#vr');
await page.waitForTimeout(1500);
check('VR can be entered a second time', await page.evaluate('game.renderer.xr.isPresenting'));
await page.evaluate(() => {
  const works = game.update;
  game.update = function (dt) {
    if (game.renderer.xr.isPresenting) throw new Error('broken on purpose');
    works.call(this, dt);
  };
});
await page.waitForFunction('!game.renderer.xr.isPresenting', null, { timeout: 40000 });
await page.waitForTimeout(300);
check('a lasting error closes VR and is shown on the page', /broken on purpose/.test(await page.textContent('#log')));
await page.close();

const silent = await open('?emulate&area=test-room', 640, 360);
await silent.evaluate('XRSession.prototype.requestAnimationFrame = () => 1');
await silent.click('#vr');
await silent.waitForFunction('/simple mode/.test(document.getElementById("vr").textContent)', null, { timeout: 25000 }).catch(() => {});
check('no picture at all closes VR and says so', /No picture arrived/.test(await silent.textContent('#note')));
await silent.close();

const flat = await open('?area=test-room', 1100, 700);
await flat.screenshot({ path: 'tests/out/page.png' });
await flat.click('#flat');
await flat.keyboard.down('KeyW'); // north
await flat.waitForTimeout(400);
await flat.keyboard.up('KeyW');
check('W walks on a normal screen', await flat.evaluate('game.player.rig.position.z < 0'));
await flat.screenshot({ path: 'tests/out/flat.png' });

await finish(/broken on purpose/);
