// Opens the page in Meta's simulated Quest 3 and checks entering VR, walking, turning, grabbing and leaving.
import { createRequire } from 'module';
import fs from 'fs';
import { createServer } from 'vite';

// Playwright is not a dependency; it is found wherever it is installed on the machine. Set PW to its path if needed.
const { chromium } = createRequire(import.meta.url)(process.env.PW ?? 'playwright');
fs.mkdirSync('tests/out', { recursive: true });
const server = await createServer({ server: { port: 5261, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const check = (name, passed, details = '') => {
  console.log(passed ? 'PASS' : 'FAIL', name, details);
  if (!passed) bad++;
};
const errors = [];
const open = async (query, width, height) => {
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (e) => errors.push(e.stack));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:5261/${query}`);
  await page.waitForFunction('!document.getElementById("flat").disabled');
  return page;
};

const page = await open('?emulate', 640, 360);
await page.click('#vr');
await page.waitForFunction('game.renderer.xr.isPresenting', null, { timeout: 30000 });
await page.waitForTimeout(1500);
check('VR draws through the same kind of layer as the headset', await page.evaluate('window.questLayers > 0 && !window.questErrors'));

const result = await page.evaluate(async () => {
  const { player, room } = game;
  const { left, right } = xrDevice.controllers;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const out = {};
  const prop = room.props[0];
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
  return out;
});
check('grip picks up a prop', result.held && result.lifted > 0.3, JSON.stringify(result));
check('letting go drops it back on the bench', result.dropped);
check('left stick walks forward', result.walked > 0.3);
check('right stick turns 30 degrees, once', Math.abs(result.turned + Math.PI / 6) < 0.01);
const picture = await page.evaluate('game.renderer.xr.getSession().__proj.picture()');
fs.writeFileSync('tests/out/vr.png', Buffer.from(picture.split(',')[1], 'base64'));
await page.evaluate('game.renderer.xr.getSession().end()');
await page.waitForTimeout(500);
check('leaving VR brings the page back', (await page.textContent('#vr')) === 'Enter VR', await page.textContent('#note'));
await page.click('#vr');
await page.waitForTimeout(1500);
check('VR can be entered a second time', await page.evaluate('game.renderer.xr.isPresenting'));
await page.evaluate(() => {
  const works = game.room.update;
  game.room.update = function (dt) {
    if (game.renderer.xr.isPresenting) throw new Error('broken on purpose');
    works.call(this, dt);
  };
});
await page.waitForFunction('!game.renderer.xr.isPresenting', null, { timeout: 40000 });
await page.waitForTimeout(300);
check('a lasting error closes VR and is shown on the page', /broken on purpose/.test(await page.textContent('#log')));
await page.close();

const silent = await open('?emulate', 640, 360);
await silent.evaluate('XRSession.prototype.requestAnimationFrame = () => 1');
await silent.click('#vr');
await silent.waitForFunction('/simple mode/.test(document.getElementById("vr").textContent)', null, { timeout: 25000 }).catch(() => {});
check('no picture at all closes VR and says so', /No picture arrived/.test(await silent.textContent('#note')));
await silent.close();

const flat = await open('', 1100, 700);
await flat.screenshot({ path: 'tests/out/page.png' });
await flat.click('#flat');
await flat.keyboard.down('KeyW');
await flat.waitForTimeout(400);
await flat.keyboard.up('KeyW');
check('W walks on a normal screen', await flat.evaluate('game.player.rig.position.z < 0'));
await flat.screenshot({ path: 'tests/out/flat.png' });

await browser.close();
await server.close();
const unexpected = errors.filter((e) => !/broken on purpose/.test(e));
if (unexpected.length) console.log(unexpected);
process.exit(bad || unexpected.length ? 1 : 0);
