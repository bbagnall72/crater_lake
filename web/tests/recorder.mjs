import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5276);
const play = '?emulate&record&area=test-room';
const ordinary = '?emulate&area=test-room';
const fixture = process.env.PLAY_FIXTURE;
const secret = 'test_recorder_secret_7p1';
const api = 'https://api.github.com/**';
const unpack = (bytes) => gunzipSync(Buffer.from(bytes)).toString();
const records = (text) => text.trim().split('\n').map((line) => JSON.parse(line));

async function parts(page, count, ready) {
  const deadline = Date.now() + 15000;
  for (;;) {
    const parts = await page.evaluate(() => window.keptParts());
    if (ready ? ready(parts) : parts.length === count) return parts;
    if (Date.now() >= deadline) throw new Error(`Expected ${count} kept parts, found ${parts.map((part) => part.name).join(', ')}`);
    await new Promise((done) => setTimeout(done, 80));
  }
}

async function storage(page) {
  await page.evaluate(() => {
    window.keptParts = () => new Promise((done) => {
      const request = indexedDB.open('crater-lake-recordings', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('parts', { keyPath: 'name' });
      request.onsuccess = () => {
        const database = request.result;
        const rows = database.transaction('parts').objectStore('parts').getAll();
        rows.onsuccess = () => { done(rows.result.map((row) => ({ ...row, bytes: [...row.bytes] }))); database.close(); };
      };
    });
  });
}

async function enter(page) {
  await page.click('#vr');
  await page.waitForFunction(() => game.renderer.xr.isPresenting && game.player.hands.every((hand) => hand.source));
}

async function end(page) {
  await page.evaluate(() => game.renderer.xr.getSession().end());
  await page.locator('#vr').waitFor();
  await page.waitForFunction(() => game.recorder === null);
}

const local = await open(play, 480, 300);
await storage(local);
await enter(local);
const measurement = await local.evaluate(async (makeFixture) => {
  const { player, area, recorder } = game;
  const { right, left } = xrDevice.controllers;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const crate = area.find('crate.low');
  const before = crate.mesh.position;
  right.position.set(before.x - player.rig.position.x, before.y, before.z - player.rig.position.z);
  await wait(350);
  right.updateButtonValue('squeeze', 1);
  await wait(250);
  const held = crate.held;
  let frames = 0;
  const cost = { sample: 0, goal: 0, touch: 0 };
  const originals = new Map();
  for (const name of ['sample', 'goal', 'touch']) {
    const original = recorder[name];
    originals.set(name, original);
    recorder[name] = function (...args) {
      const start = performance.now();
      try { return original.apply(this, args); }
      finally {
        cost[name] += performance.now() - start;
        if (name === 'sample') frames++;
      }
    };
  }
  const start = performance.now();
  await wait(20000);
  const elapsed = performance.now() - start;
  for (const [name, original] of originals) recorder[name] = original;
  let reference;
  if (makeFixture) {
    const { PerspectiveCamera, Quaternion, Vector3, Vector2, Vector4 } = await import('/node_modules/three/build/three.module.js');
    const { closeView } = await import('/tools/play/replay.mjs');
    const { renderer } = game;
    // Slide the lower crate clear of the stack before lifting it into view.
    for (let i = 0; i < 22; i++) {
      right.position.z += 0.028;
      await wait(35);
    }
    for (let i = 0; i < 12; i++) {
      right.position.y += 0.027;
      await wait(35);
    }
    const head = xrDevice.position;
    const target = crate.mesh.position.clone().sub(player.rig.position);
    const look = new PerspectiveCamera();
    look.position.set(head.x, head.y, head.z);
    look.lookAt(target);
    xrDevice.quaternion.set(...look.quaternion.toArray());
    await wait(250);
    const render = renderer.render;
    reference = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { renderer.render = render; resolve(null); }, 4000);
      renderer.render = function (scene, camera) {
        render.call(this, scene, camera);
        const row = recorder.pool[recorder.used - 1];
        if (!row || row[recorder.header.columns.indexOf('right.held')] !== 'crate.low') return;
        renderer.render = render;
        clearTimeout(timeout);
        const target = renderer.getRenderTarget();
        const size = renderer.getSize(new Vector2());
        const viewport = renderer.getViewport(new Vector4());
        const ratio = renderer.getPixelRatio();
        const fov = 2 * Math.atan(1 / renderer.xr.getCamera().cameras[0].projectionMatrix.elements[5]) * 180 / Math.PI;
        const photo = new PerspectiveCamera(fov, 16 / 9, player.camera.near, player.camera.far);
        photo.position.fromArray(row, 5);
        photo.quaternion.fromArray(row, 8).normalize();
        const eye = photo.position.clone();
        const hand = player.hands.find((hand) => hand.source?.handedness === 'right');
        renderer.xr.enabled = false;
        renderer.setRenderTarget(null);
        renderer.setDrawingBufferSize(640, 360, 1);
        const snap = () => {
          render.call(renderer, scene, photo);
          return renderer.domElement.toDataURL('image/jpeg', 0.93);
        };
        try {
          const viewer = snap();
          closeView(photo, eye, hand.look.getWorldPosition(new Vector3()), crate.mesh.getWorldPosition(new Vector3()),
            hand.look.getWorldQuaternion(new Quaternion()), 'right');
          resolve({ time: row[0], viewer, close: snap() });
        } catch (error) {
          reject(error);
        } finally {
          renderer.setDrawingBufferSize(size.x, size.y, ratio);
          renderer.setViewport(viewport);
          renderer.xr.enabled = true;
          renderer.setRenderTarget(target);
        }
      };
    });
  }
  right.updateButtonValue('squeeze', 0);
  await wait(180);
  right.position.set(0, 2.8, 0);
  await wait(220);
  right.updateButtonValue('squeeze', 1);
  await wait(190);
  right.updateButtonValue('squeeze', 0);
  left.updateButtonValue('thumbstick', 1);
  await wait(180);
  left.updateButtonValue('thumbstick', 0);
  return { held, elapsed, frames, reference, average: Object.values(cost).reduce((sum, value) => sum + value, 0) / frames, cost };
}, Boolean(fixture));
console.log(`Recorder: ${measurement.average.toFixed(3)} ms/frame over ${(measurement.elapsed / 1000).toFixed(1)} s (${measurement.frames} emulated frames)`);
check('Recorder stays under 0.15 ms per held frame', measurement.held && measurement.frames > 50 && measurement.average < 0.15, JSON.stringify(measurement.cost));
await local.evaluate(async () => {
  xrDevice.controllers.left.updateButtonValue('y-button', 1);
  await new Promise((done) => setTimeout(done, 250));
  xrDevice.controllers.left.updateButtonValue('y-button', 0);
});
const menuPicture = await local.evaluate(() => game.renderer.xr.getSession().__proj.picture());
fs.writeFileSync('tests/out/recorder-menu.png', Buffer.from(menuPicture.split(',')[1], 'base64'));
await end(local);
const savedParts = await parts(local, 1, (parts) => parts.some((part) =>
  unpack(part.bytes).includes('"event":"mark"')));
const [saved] = savedParts;
if (fixture) {
  check('Live reference shows a held crate', !!measurement.reference);
  fs.mkdirSync(fixture, { recursive: true });
  for (const part of savedParts) fs.writeFileSync(fixture + '/' + part.name.split('/').at(-1), Buffer.from(part.bytes));
  fs.writeFileSync(fixture + '/reference.json', JSON.stringify(measurement.reference));
}
const batches = savedParts.map((part) => records(unpack(part.bytes)));
const header = batches[0][0];
const rows = batches.flatMap(([, ...rows]) => rows);
const events = rows.filter((row) => !Array.isArray(row));
const heldColumn = header.columns.indexOf('right.held');
const frameColumn = header.columns.indexOf('frame');
const held = rows.filter((row) => row[heldColumn] === 'crate.low');
check('Gzip header and sample columns', header.version === 1 && header.area === 'test-room' && header.part === 1 &&
  ['gameSeconds', 'frameSeconds', 'head.qw', 'rig.x', 'left.buttons', 'right.controller.x', 'right.drawn.x', 'right.held.vy',
    'right.targetAngle', 'right.partGap'].every((name) => header.columns.includes(name)) &&
  rows.filter(Array.isArray).every((row) => row.length === header.columns.length) && savedParts.every((part) => part.local) &&
  batches.every(([part], index) => part.session === header.session && part.part === index + 1));
check('Grab, release, missed grab and left-stick mark', events.some((row) => row.event === 'grab' && row.hand === 'right' && row.data.id === 'crate.low') &&
  events.some((row) => row.event === 'release' && row.data.id === 'crate.low' && row.data.velocity.length === 3 && row.data.spin.length === 3) &&
  events.some((row) => row.event === 'missedGrab' && row.data.length === 3 && row.data.every((candidate) => candidate.id && Number.isFinite(candidate.distance))) &&
  events.some((row) => row.event === 'mark' && row.hand === 'left') && events.some((row) => row.event === 'toast' && row.data === 'Marked'));
check('A sample on every held frame', held.length >= measurement.frames && held.at(-1)[0] - held[0][0] >= 19.5 &&
  held.every((row, index) => !index || row[frameColumn] === held[index - 1][frameColumn] + 1), `${held.length} held samples`);
await local.locator('#recording summary').click();
const download = local.waitForEvent('download');
await local.click('#record-download');
const file = await download;
check('Kept recordings download without a token', file.suggestedFilename() === 'crater-lake-recordings.zip' &&
  fs.readFileSync(await file.path()).includes(Buffer.from(saved.name)));
await local.close();

const remote = await open(ordinary, 412, 730);
await storage(remote);
await enter(remote);
check('A visitor is unrecorded by default', await remote.evaluate(() => game.recorder === null));
await end(remote);
await parts(remote, 0);

const repository = '/repos/bbagnall72/crater_lake';
let mayWrite = false;
let mode = 'moved';
let head = 'initial-head';
const branches = new Map([[head, 'initial-tree']]);
const blobs = [], trees = [], commits = [], updates = [], published = [];
const urls = [], consoles = [];
remote.on('console', (line) => consoles.push(line.text()));
await remote.route(api, async (route) => {
  const request = route.request();
  urls.push(request.url());
  const headers = {
    'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,PATCH,OPTIONS',
    'access-control-allow-headers': 'authorization,content-type,accept', 'content-type': 'application/json',
  };
  const respond = (status, json = {}) => route.fulfill({ status, headers, json });
  if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
  const { pathname, searchParams } = new URL(request.url());
  const path = pathname.slice(repository.length);
  if (!pathname.startsWith(repository)) return respond(404);
  if (path === '') return respond(200, { private: false, permissions: { push: mayWrite } });
  if (path === '/git/blobs') {
    if (mode === 'denied') return respond(401);
    if (mode === 'offline') return route.abort('internetdisconnected');
    const { content, encoding } = request.postDataJSON();
    const previous = blobs.find((blob) => blob.content === content);
    const sha = previous?.sha ?? 'blob-' + blobs.length;
    blobs.push({ sha, content, encoding, auth: request.headers().authorization, text: unpack(Buffer.from(content, 'base64')) });
    return respond(201, { sha });
  }
  if (path === '/git/ref/heads/main') return respond(200, { object: { sha: head } });
  if (path.startsWith('/contents/play-logs/')) {
    const folder = path.slice('/contents/'.length);
    const saved = published.flatMap((commit) => commit.tree.tree.filter(({ path }) => path.startsWith(folder + '/')));
    return saved.length && searchParams.get('ref') === head ? respond(200, saved) : respond(404);
  }
  if (path.startsWith('/git/commits/')) return respond(200, { tree: { sha: branches.get(path.split('/').at(-1)) } });
  if (path === '/git/trees') {
    const sha = 'tree-' + trees.length;
    trees.push({ sha, ...request.postDataJSON() });
    return respond(201, { sha });
  }
  if (path === '/git/commits') {
    const sha = 'commit-' + commits.length;
    const body = request.postDataJSON();
    commits.push({ sha, ...body, tree: trees.find((tree) => tree.sha === body.tree) });
    return respond(201, { sha });
  }
  if (path === '/git/refs/heads/main' && request.method() === 'PATCH') {
    const body = request.postDataJSON();
    updates.push(body);
    if (mode === 'moved') {
      mode = 'success';
      head = 'moved-head';
      branches.set(head, 'moved-tree');
      return respond(422);
    }
    const commit = commits.find(({ sha }) => sha === body.sha);
    if (body.force !== false || commit.parents[0] !== head) return respond(409);
    head = body.sha;
    branches.set(head, commit.tree.sha);
    published.push(commit);
    if (mode === 'lost-response') {
      mode = 'success';
      return route.abort('internetdisconnected');
    }
    return respond(200);
  }
  return respond(404);
});

const status = (pattern) => remote.waitForFunction((source) => new RegExp(source).test(document.querySelector('#recording output').textContent), pattern);
async function saveToken(paste = false) {
  if (await remote.locator('#recording').getAttribute('open') === null) await remote.click('#recording summary');
  if (paste) {
    await remote.evaluate((value) => {
      Object.defineProperty(navigator.clipboard, 'readText', { value: async () => ' \n' + value + '\r\n ' });
    }, secret);
    await remote.click('#record-paste');
    check('Paste fills the ordinary password input and removes whitespace', await remote.inputValue('#record-token') === secret &&
      await remote.getAttribute('#record-token', 'autocomplete') === 'off');
  } else await remote.fill('#record-token', secret);
  await remote.click('#record-save');
}

await remote.click('#recording summary');
await remote.screenshot({ path: 'tests/out/recorder-expanded.png' });
await saveToken();
await status('does not show write access');
check('A read-only token is not saved', await remote.evaluate(() => !localStorage.getItem('crater-lake-record-token')));
mayWrite = true;
await saveToken(true);
await status('Ready to publish to public play-logs');
check('Saved-token panel only exposes status and Forget', await remote.locator('#record-forget').isVisible() &&
  !await remote.locator('#record-credentials').isVisible() && !await remote.locator('#record-download').isVisible());
await remote.screenshot({ path: 'tests/out/recorder-saved.png' });
await enter(remote);
check('Saving a token does not start recording', await remote.evaluate(() => game.recorder === null));

async function stick(side, down) {
  await remote.evaluate(({ side, down }) => {
    for (const hand of side === 'both' ? ['left', 'right'] : [side]) {
      xrDevice.controllers[hand].updateButtonValue('thumbstick', Number(down));
    }
  }, { side, down });
}
async function picture(path) {
  const url = await remote.evaluate(() => game.renderer.xr.getSession().__proj.picture());
  fs.writeFileSync(path, Buffer.from(url.split(',')[1], 'base64'));
}
await stick('right', true);
await remote.waitForTimeout(240);
check('Right stick waits for release to crouch', await remote.evaluate(() => !game.player.crouched));
await stick('right', false);
await remote.waitForFunction(() => game.player.crouched);
await remote.waitForTimeout(800);
await picture('tests/out/recorder-dot-off.png');
const clock = () => remote.evaluate(() => game.player.camera.getObjectByName('recording_clock').visible);
check('No clock while nothing is recorded', !await clock());
// Two thumbs are never quite together: the right one is up again before the left one comes.
await stick('right', true);
await remote.waitForTimeout(90);
await stick('right', false);
await remote.waitForTimeout(90);
await stick('left', true);
await remote.waitForTimeout(90);
await stick('left', false);
await remote.waitForFunction(() => !!game.recorder);
await remote.waitForTimeout(1200);
check('A short click of both sticks starts once and leaves crouch alone', await remote.evaluate(() => game.recorder && game.player.crouched) && await clock());
await stick('both', true);
await remote.waitForFunction(() => game.recorder === null);
await remote.waitForTimeout(1200);
check('Sticks held down do not start it again', await remote.evaluate(() => game.recorder === null) && !await clock());
await stick('both', false);
await remote.waitForTimeout(200);
await storage(remote);
await status('Last sent');
await parts(remote, 0);
[published, blobs, trees, commits, updates].forEach((list) => { list.length = 0; });
mode = 'moved';
head = 'initial-head';
await remote.evaluate(() => game.toggleMenu());
await remote.evaluate(() => game.select(game.selectables().find(({ name }) => name === 'record')));
await remote.waitForFunction(() => !!game.recorder);
check('The Y menu starts it too', await clock());
await remote.waitForFunction(() => game.toastLeft <= 0);
await picture('tests/out/recorder-dot-on.png');
await remote.evaluate(() => { game.recorder.partStart -= 30; });
await parts(remote, 1);
check('A completed part stays in storage while its recording is active', blobs.length === 0 && commits.length === 0);
await stick('left', true);
await remote.waitForTimeout(1150);
await stick('left', false);
await remote.waitForTimeout(180);
await stick('left', true);
await remote.waitForTimeout(200);
await stick('left', false);
await remote.waitForTimeout(180);
await remote.evaluate((token) => game.toast(token), secret);
await stick('both', true);
await remote.waitForFunction(() => game.recorder === null);
await stick('both', false);
await remote.waitForTimeout(220);
check('The two-stick stop leaves crouch unchanged', await remote.evaluate(() => game.player.crouched));
await end(remote);
await status('Last sent');
await parts(remote, 0);

const committed = published[0];
const names = committed.tree.tree.map(({ path }) => path);
check('One commit on main contains both gzip parts', published.length === 1 && blobs.length === 2 &&
  names.length === 2 && names.every((name, index) =>
    new RegExp('^play-logs/\\d{4}-\\d\\d-\\d\\d/\\d{6}-[a-f0-9-]+/00' + (index + 1) + '\\.jsonl\\.gz$').test(name)) &&
  /^Play recording \d{4}-\d\d-\d\d \d\d:\d\d:\d\d \[skip ci\]$/.test(committed.message),
  JSON.stringify({ names, message: committed.message, blobs: blobs.length }));
check('Concurrent main update rebuilds the tree and commit without force', trees.length === 2 &&
  trees[0].base_tree === 'initial-tree' && trees[1].base_tree === 'moved-tree' &&
  commits[0].parents[0] === 'initial-head' && commits[1].parents[0] === 'moved-head' &&
  updates.length === 2 && updates.every(({ force }) => force === false));
const recordedEvents = blobs.flatMap(({ text }) => records(text).slice(1).filter((row) => !Array.isArray(row)));
check('Solo left stick marks once and chord does not mark or crouch', recordedEvents.filter(({ event }) => event === 'mark').length === 1 &&
  !recordedEvents.some(({ event }) => event === 'crouch') &&
  recordedEvents.some(({ event, data }) => event === 'toast' && data === 'Recording') &&
  recordedEvents.some(({ event, data }) => event === 'toast' && data === 'Recording stopped: sending it'));

await remote.click('#flat');
mode = 'denied';
await remote.keyboard.press('r');
await remote.waitForFunction(() => !!game.recorder);
await remote.evaluate(() => {
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
});
await remote.waitForFunction(() => game.recorder === null);
await status('token was rejected');
const [denied] = await parts(remote, 1);
check('Page hide ends a flat-key recording and 401 keeps the part', !denied.local && unpack(denied.bytes).includes('"event":"pageHidden"'));

async function revisit() {
  await remote.reload();
  await remote.waitForFunction(() => !document.getElementById('flat').disabled);
  await storage(remote);
}
mode = 'offline';
await revisit();
await status('Offline');
const [offline] = await parts(remote, 1);
check('Offline leaves the same part in storage', offline.name === denied.name);
mode = 'lost-response';
await revisit();
await status('Last sent');
await parts(remote, 0);
check('A later visit publishes the kept recording once even if the response is lost', published.length === 2 &&
  published[1].tree.tree[0].path === 'play-logs/' + offline.name && updates.length === 3);
check('Token appears only in authorization', blobs.length >= 3 &&
  blobs.every(({ auth, text, encoding }) => auth === 'Bearer ' + secret && encoding === 'base64' && !text.includes(secret)) &&
  blobs.some(({ text }) => text.includes('[redacted]')) &&
  urls.every((url) => !url.includes(secret)) && consoles.every((line) => !line.includes(secret)) &&
  !unpack(offline.bytes).includes(secret));
await remote.click('#record-forget');
await status('Recording is off');
check('Forget removes the saved token and restores local downloads', await remote.locator('#record-download').isVisible() &&
  await remote.evaluate(() => !localStorage.getItem('crater-lake-record-token')));
await remote.click('#flat');
await remote.keyboard.press('r');
await remote.waitForFunction(() => !!game.recorder);
await remote.keyboard.press('r');
await remote.waitForFunction(() => game.recorder === null);
const [manual] = await parts(remote, 1);
check('Manual recording without a token waits on the device', !manual.local &&
  unpack(manual.bytes).includes('Recording: kept on this device') &&
  unpack(manual.bytes).includes('Recording stopped: kept on this device') && published.length === 2);
await remote.keyboard.press('Escape');
const before = updates.length;
await remote.fill('#record-token', secret);
await remote.click('#record-save');
await status('Last sent');
await parts(remote, 0);
check('It is sent once a token is saved', updates.length === before + 1);
await finish(/status of (401|404|409|422)|ERR_INTERNET_DISCONNECTED/);
