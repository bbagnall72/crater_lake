// Run from the repository root or web/. The two variants use exactly the same host.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, Script } from 'node:vm';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { gunzipSync } from 'node:zlib';

const areasOnly = process.argv.includes('--areas');
const proofDir = process.env.UNITY_PROOF_DIR && resolve(process.env.UNITY_PROOF_DIR);
const assets = new Set();
process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const compare = (a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b));
const browserHost = areasOnly ? undefined : await (await import('./lib.mjs')).launch(5274);
const { check, finish } = browserHost ?? {};
const page = await browserHost?.open('?area=roadside', 960, 600);
await page?.evaluate(() => window.game.player.renderer.setAnimationLoop(null));

const dirs = ['src/sounds', 'src/areas/roadside/voice'];
const files = (await Promise.all(dirs.map(async (dir) =>
  (await readdir(dir, { recursive: true })).filter((file) => /\.(mp3|wav|ogg)$/.test(file)).map((file) => dir + '/' + file)))).flat();
const missingSounds = new Set();
const clips = new Map(await page?.evaluate(async (files) => {
  const audio = new OfflineAudioContext(1, 1, 44100);
  return Promise.all(files.map(async (file) => {
    const response = await fetch('/' + file);
    const clip = await audio.decodeAudioData(await response.arrayBuffer());
    return [file, { duration: clip.duration, sampleRate: clip.sampleRate }];
  }));
}, files) ?? []);

const browser = await page?.evaluate(async (proof) => {
  const { Game } = await import('/src/engine/game.ts');
  const { handsReady } = await import('/src/engine/handLook.ts');
  const { Tester } = await import('/tests/tester.ts');
  const { STORY } = await import('/src/story.ts');
  const { default: play } = await import('/src/areas/roadside/playthrough.ts');
  const game = new Game(window.game.player.renderer);
  game.progress.assume('roadside');
  await game.load('roadside');
  await handsReady;
  const rows = [];
  game.area.scene.updateMatrixWorld();
  const visit = (object, visible) => {
    visible &&= object.visible;
    const shape = object.geometry;
    const triangles = shape ? Math.min(shape.index?.count ?? shape.attributes.position?.count ?? 0, shape.drawRange.start + shape.drawRange.count) - shape.drawRange.start : 0;
    // three.js does not draw a mesh whose material is switched off (the places to grab), but it does draw its children.
    const drawn = visible && (!object.material || [object.material].flat().some((m) => m.visible));
    rows.push([object.name, [...object.matrixWorld.elements], +drawn, Math.floor(triangles / 3) * (object.isInstancedMesh ? object.count : 1)]);
    for (const child of object.children) visit(child, visible);
  };
  visit(game.area.scene, true);
  const t = new Tester(game);
  const pictures = {};
  const scenePictures = {};
  let takeScenes;
  if (proof.enabled) {
    const { initialViews, observe, visitSceneViews } = await import('/unity/views.ts');
    const renderer = game.player.renderer;
    const original = game.player.camera;
    const camera = new original.constructor(70, 960 / 600, 0.05, original.far);
    const take = (view) => {
      renderer.setSize(960, view.height, false);
      camera.aspect = 960 / view.height;
      camera.fov = view.fov;
      camera.far = original.far;
      camera.updateProjectionMatrix();
      camera.position.set(view.x, view.y, view.z);
      camera.rotation.set(view.pitch * Math.PI / 180, view.yaw * Math.PI / 180, 0, 'YXZ');
      renderer.render(game.area.scene, camera);
      const output = view.optional ? scenePictures : pictures;
      output[view.name] = renderer.domElement.toDataURL('image/png').split(',')[1];
    };
    if (proof.scenes) takeScenes = () => visitSceneViews(game, (dt) => game.update(dt), take,
      (scene, error) => console.warn('Browser scene picture', scene, error));
    for (const name of initialViews) await observe(t, name, take);
    await play(t, (name) => observe(t, name, take));
  } else {
    await play(t);
  }
  await t.run(1);
  const flags = [...new Set(STORY.flatMap((step) => [...step.sets]))].filter((flag) => game.progress.has(flag));
  const leftFor = t.leftFor;
  await takeScenes?.();
  return { rows, flags, leftFor, pictures, scenePictures };
}, { enabled: Boolean(proofDir), scenes: process.env.UNITY_PROOF_SCENES !== '0' });

function recordingHost() {
  const objects = new Map(), shapes = new Map(), moves = new Map(), pictures = new Map(), materials = new Map();
  const storage = new Map(), sounds = [], fades = [], changed = [];
  const missingFiles = new Set();
  const graphics = [
    { id: 'look', title: 'Look', choices: ['Unity', 'browser'], value: 0 },
    { id: 'display', title: 'Display', choices: ['72 Hz', '90 Hz'], value: 0 },
    { id: 'reset', title: 'Back to normal', choices: [''], value: 0 },
  ];
  const optionCalls = [];
  const bytes = async (file) => {
    const path = file.replace(/^\//, '');
    const data = await readFile(path).catch((error) => {
      if (!path.endsWith('.worker.ts')) missingFiles.add(path);
      throw error;
    });
    assets.add(path);
    return Uint8Array.from(data).buffer;
  };
  return {
    changed, objects, shapes, moves, pictures, materials, storage, sounds, fades, missingFiles,
    now: () => performance.now(),
    options: () => graphics,
    optionCalls,
    setOption(id, value) {
      optionCalls.push([id, value]);
      if (id === 'reset') graphics.forEach((option) => { option.value = 0; });
      else graphics.find((option) => option.id === id).value = value;
    },
    stats: () => 'CPU 8.0 ms   GPU 9.0 ms   100 draws   200000 tris',
    fetch: bytes,
    image: async (file) => {
      const data = Buffer.from(typeof file === 'string' ? await bytes(file) : file.bytes);
      if (data.toString('ascii', 1, 4) === 'PNG') return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
      if (data.toString('ascii', 8, 12) === 'WEBP') {
        const kind = data.toString('ascii', 12, 16);
        if (kind === 'VP8X') return { width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
        if (kind === 'VP8 ') return { width: data.readUInt16LE(26) & 16383, height: data.readUInt16LE(28) & 16383 };
        if (kind === 'VP8L') {
          const bits = data.readUInt32LE(21);
          return { width: 1 + (bits & 16383), height: 1 + (bits >>> 14 & 16383) };
        }
      }
      if (!page) {
        const info = execFileSync('identify', ['-ping', '-format', '%w %h', '-'], { input: data, encoding: 'utf8' }).split(' ');
        return { width: Number(info[0]), height: Number(info[1]) };
      }
      return page.evaluate(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return { width: image.width, height: image.height };
      }, 'data:image/jpeg;base64,' + data.toString('base64'));
    },
    read: (key) => storage.get(key) ?? null,
    save: (key, value) => value === null ? storage.delete(key) : storage.set(key, value),
    audioClip: (file) => {
      if (areasOnly && !clips.has(file)) {
        try {
          const duration = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
            '-of', 'csv=p=0', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
          if (duration > 0) {
            const clip = { duration };
            if (file.includes('/voice/')) {
              const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-af', 'pan=mono|c0=c0', '-ar', '44100',
                '-f', 'f32le', 'pipe:1'], { maxBuffer: 8 << 20 });
              clip.sampleRate = 44100;
              clip.samples = new Float32Array(Uint8Array.from(pcm).buffer);
            }
            clips.set(file, clip);
          }
        } catch { /* Report missing sounds below. */ }
      }
      if (clips.has(file)) assets.add(file);
      else missingSounds.add(file);
      return clips.get(file) ?? null;
    },
    audioStart: (_id, audio) => sounds.push(audio),
    audioSet() {}, audioStop() {}, audioRelease() {}, audioShelter() {}, buzz() {},
    fade: (value) => fades.push(value),
    shape: (id, value) => shapes.set(id, value),
    material: (id, value) => materials.set(id, value),
    picture: (id, value) => pictures.set(id, value),
    scene(frame) {
      for (const id of frame.removed) { objects.delete(id); moves.delete(id); }
      for (const object of frame.added) objects.set(object.id, object);
      for (const object of frame.updated) objects.set(object.id, object);
      changed.push(frame.ids.length);
      for (let i = 0; i < frame.ids.length; i++) {
        const id = frame.ids[i];
        const move = moves.get(id) ?? { matrix: new Float64Array(16), visible: 0 };
        for (let n = 0; n < 16; n++) move.matrix[n] = frame.matrices[i * 16 + n];
        move.visible = frame.visible[i];
        moves.set(id, move);
      }
    },
    statsFrame() {
      let calls = 0, triangles = 0;
      for (const [id, node] of objects) {
        const shape = shapes.get(node.shape);
        if (!shape || !moves.get(id)?.visible) continue;
        const material = node.materials?.map((id) => materials.get(id));
        if (!material?.some((value) => value?.visible)) continue;
        const attr = shape.index ?? shape.attributes.position;
        if (!attr) continue;
        const count = attr.array.length / (attr.stride ?? attr.size);
        const start = shape.range.start;
        const end = Math.min(count, start + shape.range.count);
        const copies = node.instances?.count ?? node.emitters?.count ?? 1;
        calls += (material.length > 1 ? shape.groups?.length ?? 0 : 1) * Math.ceil(copies / 128);
        if (!shape.topology) triangles += Math.floor((end - start) / 3) * copies;
      }
      return { calls, triangles };
    },
    dump() {
      return Array.from(objects, ([id, object]) => {
        const shape = shapes.get(object.shape);
        const attr = shape?.index ?? shape?.attributes.position;
        const length = attr ? attr.array.length / (attr.stride ?? attr.size) : 0;
        const start = shape?.range.start ?? 0;
        const triangles = Math.floor((Math.min(length, start + (shape?.range.count ?? 0)) - start) / 3);
        const { matrix, visible } = moves.get(id);
        return [object.name, Array.from(matrix), visible, triangles * (object.instances?.count ?? 1)];
      }).sort(compare);
    },
  };
}

async function boot(file, startScreen = false, storage = []) {
  const context = createContext({});
  if (areasOnly) {
    new Script('globalThis.WebAssembly = undefined').runInContext(context);
    new Script(gunzipSync(await readFile('unity/vendor/rapier.js.gz')).toString()).runInContext(context);
  }
  const script = new Script(await readFile(file, 'utf8'), { filename: file });
  script.runInContext(context);
  if (!areasOnly) assert.deepEqual(Object.keys(context), ['CraterLake']);
  assert.equal(new Script('[typeof document, typeof navigator, typeof fetch, typeof performance].join()').runInContext(context),
    'undefined,undefined,undefined,undefined');
  const host = recordingHost();
  const stats = {};
  let sampledArea;
  if (areasOnly) {
    host.nextTask = setImmediate;
    host.renderPicture = (id, view) => {
      const target = host.pictures.get(id);
      assert.ok(target?.target && target.width > 0 && target.height > 0, 'Offscreen view needs a render target');
      assert.ok(view.matrix.length === 16 && view.matrix.every(Number.isFinite), 'Invalid offscreen camera');
    };
    host.release = (shapes, materials, pictures) => {
      for (const id of shapes) host.shapes.delete(id);
      for (const id of materials) host.materials.delete(id);
      for (const id of pictures) host.pictures.delete(id);
    };
    const scene = host.scene;
    host.scene = (frame) => {
      scene(frame);
      if (!sampledArea) return;
      const id = sampledArea;
      const { calls, triangles } = host.statsFrame();
      if (!stats[id]) console.log('Entered', id);
      const old = stats[id] ??= { calls: 0, triangles: 0, samples: 0 };
      old.calls = Math.max(old.calls, calls);
      old.triangles = Math.max(old.triangles, triangles);
      old.samples++;
    };
  }
  for (const [key, value] of storage) host.storage.set(key, value);
  await context.CraterLake.start(host, 'roadside', startScreen);
  return { api: context.CraterLake, host, stats, sampleArea: (id) => { sampledArea = id; } };
}

if (areasOnly) {
  let stats;
  try {
    execFileSync(process.execPath, ['unity/build.mjs', '--test'], { stdio: 'inherit' });
    const { api, host, stats: observed, sampleArea } = await boot('tests/out/unity-test.js');
    stats = observed;
    try {
      const result = await api.testAreas(sampleArea);
      for (const row of result.steps) console.log(row.area, row.step, row.ms.toFixed(2), 'ms');
      for (const row of result.menu) console.log(row.area, 'menu jump', row.ms.toFixed(2), 'ms');
      console.table(stats);
      assert.equal(result.leftFor, 'main-street');
      assert.deepEqual(Object.keys(stats), ['roadside', 'lake-road', 'campground', 'dream', 'morning']);
      assert.deepEqual([...missingSounds, ...host.missingFiles], []);
      const manifest = JSON.parse(await readFile('dist-unity/assets.json', 'utf8'));
      assert.deepEqual([...assets].filter((file) => !manifest.includes(file)), [], 'Assets missing from the app manifest');
      await writeFile('tests/out/unity-areas.json', JSON.stringify({ ...result, stats }, null, 2));
    } finally {
      console.log('Missing files:', [...missingSounds, ...host.missingFiles].join(', ') || 'none');
      sampleArea(undefined);
      await api.stop();
    }
    assert.deepEqual([host.objects.size, host.shapes.size, host.materials.size, host.pictures.size], [0, 0, 0, 0]);
  } catch (error) {
    try {
      const report = { ...JSON.parse(error.message), stats };
      await writeFile('tests/out/unity-areas-failure.json', JSON.stringify(report, null, 2));
      console.error(report.error);
    } catch { console.error(error); }
    process.exitCode = 1;
  }
} else {
execFileSync(process.execPath, ['unity/build.mjs'], { stdio: 'inherit' });
const { api, host } = await boot('dist-unity/game.js');
try {
  assert.deepEqual(Object.keys(api).sort(), ['frame', 'start', 'stop']);
  const unity = host.dump();
  const browserRows = browser.rows.sort(compare);
  await Promise.all([
    writeFile('tests/out/unity-roadside.json', JSON.stringify(unity)),
    writeFile('tests/out/browser-roadside.json', JSON.stringify(browserRows)),
  ]);
  const mismatch = unity.findIndex((row, i) => JSON.stringify(row) !== JSON.stringify(browserRows[i]));
  check('roadside start scene matches the browser exactly', mismatch === -1 && unity.length === browserRows.length,
    mismatch === -1 ? `${unity.length} / ${browserRows.length} objects` : `row ${mismatch}: ${JSON.stringify(unity[mismatch])} vs ${JSON.stringify(browserRows[mismatch])}`);
  check('shape, material, lights, instances, skin, pictures and text reach the host',
    host.shapes.size > 0 && host.materials.size > 0 &&
    ['light', 'instances', 'skin'].every((key) => Array.from(host.objects.values()).some((object) => object[key])) &&
    ['file', 'text', 'drawing'].every((key) => Array.from(host.pictures.values()).some((picture) => picture[key])));
  const neutral = { position: [0, 1.7, 0], orientation: [0, 0, 0, 1] };
  const left = { grip: { ...neutral, position: [-0.3, 1.4, -0.2] }, aim: neutral, buttons: [], axes: [0, 0] };
  const camera = Array.from(host.objects.values()).find(({ kind }) => kind === 'PerspectiveCamera');
  api.frame(1 / 72, { head: neutral, left, right: null });
  const before = host.moves.get(camera?.id)?.matrix[13];
  api.frame(1 / 72, { head: { ...neutral, position: [0, 1.95, 0] }, left, right: null });
  const after = host.moves.get(camera?.id)?.matrix[13];
  check('the public frame API exports tracked pose changes in a sparse update',
    Math.abs(after - before - 0.25) < 1e-6 && host.changed.at(-1) < host.objects.size);

  const find = (name) => Array.from(host.objects.values()).find((object) => object.name === name);
  const textOf = (name) => {
    const material = host.materials.get(find(name)?.materials?.[0]);
    return host.pictures.get(material?.maps?.map)?.text?.text;
  };
  const press = (button, aim = neutral) => {
    const buttons = [];
    buttons[button] = { pressed: true, value: 1 };
    api.frame(1 / 72, { head: neutral, left: { ...left, grip: aim, aim }, right: null });
    api.frame(1 / 72, { head: neutral, left: { ...left, grip: aim, aim, buttons }, right: null });
    api.frame(1 / 72, { head: neutral, left: { ...left, grip: aim, aim }, right: null });
  };
  const choose = (name) => {
    const row = find(name);
    assert.ok(row, name);
    const rig = new Matrix4().fromArray(host.moves.get(camera.parent).matrix);
    const target = new Vector3().fromArray(host.moves.get(row.id).matrix, 12).applyMatrix4(rig.invert());
    const aimAt = target.sub(new Vector3().fromArray(neutral.position)).normalize();
    const orientation = new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), aimAt).toArray();
    press(0, { ...neutral, orientation });
  };
  press(5);
  check('Y opens the shared menu with Unity graphics and without recording', Boolean(find('graphics') &&
    find('fps') && find('hands') && find('turning') && find('height') && find('restart') && !find('record')));
  choose('graphics');
  choose('graphics.look');
  choose('graphics.display');
  check('the Graphics menu applies host choices and updates the visible labels',
    textOf('graphics.look') === 'Look: browser' && textOf('graphics.display') === 'Display: 90 Hz');
  choose('graphics.reset');
  check('Back to normal calls the host and refreshes the other rows', textOf('graphics.look') === 'Look: Unity' &&
    JSON.stringify(host.optionCalls) === JSON.stringify([['look', 1], ['display', 1], ['reset', 0]]));
  choose('graphics.back');
  choose('fps');
  api.frame(1 / 72, { head: neutral, left, right: null }, 0.5, 45);
  check('FPS reports display frames and native rendering metrics', textOf('frame_rate')?.startsWith('90 FPS   CPU 8.0 ms'));
  choose('hands');
  choose('turning');
  choose('height');
  check('the common player settings can be changed through the Unity menu', textOf('hands') === 'Hands: hidden' &&
    textOf('turning') === 'Turning: 45° snap' && textOf('height') === 'Height: crouched');
  choose('scenes');
  check('Scenes offers each area and both campground times', [
    ['roadside', 'Scene 1 The shack'], ['lake-road', 'Scene 2 The drive'],
    ['campground', 'Scene 3 The campground'], ['dream', 'The dream'], ['morning', 'The morning'],
  ].every(([id, label]) => textOf('jump.' + id) === label));
  choose('scenes.back');
  const waitForReload = async (previous) => {
    for (let i = 0; i < 240; i++) {
      api.frame(1 / 72, { head: neutral, left, right: null });
      await new Promise((resolve) => setTimeout(resolve, 1));
      const shack = find('shack_wood');
      if (shack && shack.id !== previous && host.fades.at(-1) === 0) return true;
    }
    return false;
  };
  const beforeRestart = find('shack_wood').id;
  choose('restart');
  check('Restart reloads Scene 1 from the menu', await waitForReload(beforeRestart));
  press(5);
  const beforeJump = find('shack_wood').id;
  choose('scenes');
  choose('jump.roadside');
  check('the Scene 1 jump reloads the supported scene', await waitForReload(beforeJump));
} finally {
  await api.stop();
}
check('stop removes the scene and saves progress', host.objects.size === 0 && host.storage.has('crater-lake-progress'));

// The start screen, as the app shows it: first with nothing saved, then with a story to go on with.
async function startScreen(storage) {
  const { api, host } = await boot('dist-unity/game.js', true, storage);
  const rest = { position: [0, 1.7, 0], orientation: [0, 0, 0, 1] };
  const find = (name) => Array.from(host.objects.values()).find((object) => object.name === name);
  const frame = (button, aim = rest) => {
    const buttons = [];
    if (button !== undefined) buttons[button] = { pressed: true, value: 1 };
    api.frame(1 / 72, { head: rest, left: { grip: aim, aim, buttons, axes: [0, -1] }, right: null });
  };
  const songs = () => host.sounds.filter(({ kind }) => kind === 'music').length;
  const feet = () => {
    const camera = Array.from(host.objects.values()).find(({ kind }) => kind === 'PerspectiveCamera');
    return Array.from(host.moves.get(camera.parent).matrix.slice(12, 15));
  };
  return {
    api, host, find, songs, feet,
    async wait(seconds) {
      for (let i = 0; i < seconds * 72; i++) {
        frame();
        if (i % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 1));
      }
    },
    choose(name) {
      const row = find(name);
      assert.ok(row, name);
      const camera = Array.from(host.objects.values()).find(({ kind }) => kind === 'PerspectiveCamera');
      const rig = new Matrix4().fromArray(host.moves.get(camera.parent).matrix);
      const target = new Vector3().fromArray(host.moves.get(row.id).matrix, 12).applyMatrix4(rig.invert());
      const orientation = new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), target.sub(new Vector3().fromArray(rest.position)).normalize()).toArray();
      const aim = { ...rest, orientation };
      frame(undefined, aim); frame(0, aim); frame(undefined, aim);
    },
  };
}
{
  const first = await startScreen([]);
  try {
    await first.wait(1);
    const at = first.feet();
    check('the start screen of a first visit offers New game, Graphics and Quit', !first.find('start.continue') &&
      ['start.new', 'start.graphics', 'start.quit'].every((name) => first.find(name)));
    await first.wait(2);
    check('nobody walks and no song plays behind the start screen', first.songs() === 0 &&
      first.feet().every((value, i) => Math.abs(value - at[i]) < 0.01));
    first.choose('start.graphics');
    check('Graphics opens from the start screen', !!first.find('graphics.look') && !first.find('start.new'));
    first.choose('graphics.back');
    const shack = first.find('shack_wood').id;
    first.choose('start.new');
    await first.wait(1);
    check('New game begins at once on a first visit', !first.find('start.new') && first.songs() === 1 && first.find('shack_wood').id === shack);
  } finally { await first.api.stop(); }
  const saved = JSON.stringify({ area: 'roadside', flags: [], sack: ['wrench'], notes: [{ id: 'fix_truck', text: 'x', done: false }] });
  const again = await startScreen([['crater-lake-progress', saved]]);
  const sack = () => JSON.parse(again.host.storage.get('crater-lake-progress')).sack;
  try {
    await again.wait(1);
    again.choose('start.new');
    check('New game asks before it erases a saved game', !!again.find('start.yes') && sack().includes('wrench'));
    again.choose('start.no');
    const shack = again.find('shack_wood').id;
    again.choose('start.new');
    again.choose('start.yes');
    await again.wait(3);
    check('a new game starts the scene afresh', again.find('shack_wood').id !== shack && !sack().includes('wrench') &&
      again.songs() === 1 && again.host.fades.at(-1) === 0 && !again.find('start.new'));
  } finally { await again.api.stop(); }
  const more = await startScreen([['crater-lake-progress', saved]]);
  try {
    await more.wait(1);
    more.choose('start.continue');
    await more.wait(1);
    check('Continue goes on with what was saved', !more.find('start.new') && more.songs() === 1 &&
      JSON.parse(more.host.storage.get('crater-lake-progress')).sack.includes('wrench'));
  } finally { await more.api.stop(); }
  const done = await startScreen([['crater-lake-progress', JSON.stringify({ area: 'roadside', flags: ['truck.fixed'] })]]);
  try {
    await done.wait(1);
    check('a finished scene says so', !!done.find('start.finished') && !done.find('start.continue') && !!done.find('start.new'));
  } finally { await done.api.stop(); }
}

execFileSync(process.execPath, ['unity/build.mjs', '--test'], { stdio: 'inherit' });
const test = await boot('tests/out/unity-test.js');
try {
  const start = performance.now();
  const captured = [], settings = [];
  const result = await test.api.test(proofDir ? async ({ name, setting }) => { if (setting) settings.push(setting); else captured.push(name); } : undefined);
  const ms = performance.now() - start;
  const changed = test.host.changed.slice(1);
  const meanChanges = changed.reduce((a, b) => a + b, 0) / changed.length;
  check('roadside plays to the browser exit with the same flags',
    result.leftFor === browser.leftFor && JSON.stringify(result.flags) === JSON.stringify(browser.flags),
    `${result.leftFor}, ${result.flags.join(', ')}`);
  check('the host receives music and timed positional speech', test.host.sounds.some(({ kind }) => kind === 'music') &&
    test.host.sounds.some(({ kind, object, duration }) => kind === 'speech' && object !== undefined && duration > 0));
  if (proofDir) {
    assert.deepEqual(captured, Object.keys(browser.pictures));
    assert.equal(settings.length, 6);
  }
  console.log(`${test.host.objects.size} objects, ${test.host.shapes.size} shapes, ${meanChanges.toFixed(2)} changed objects/frame, ${(ms / changed.length).toFixed(2)} ms/frame across ${changed.length} frames`);
} finally {
  await test.api.stop();
}
check('every sound the game asks for goes into the app', missingSounds.size === 0, [...missingSounds].join(', '));
if (proofDir) {
  await mkdir(proofDir, { recursive: true });
  assert.equal(Object.keys(browser.pictures).length, 11);
  await Promise.all([
    copyFile('../docs/art_reference/01.old shack scene.jpeg', join(proofDir, 'reference-shack-reference.jpg')),
    writeFile(join(proofDir, 'browser-result.json'), JSON.stringify({ leftFor: browser.leftFor, flags: browser.flags })),
    copyFile('tests/out/unity-test.js', 'dist-unity/unity-test.js'),
    ...Object.entries({ ...browser.pictures, ...browser.scenePictures }).map(([name, png]) =>
      writeFile(join(proofDir, 'browser-' + name + '.png'), Buffer.from(png, 'base64'))),
  ]);
}
await finish();

}
