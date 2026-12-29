import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5295);
const page = await open('?area=roadside', 960, 600);
const result = await page.evaluate(async () => {
  const { Vector3 } = await import('/@id/three');
  const { settings } = await import('/src/engine/settings.ts');
  const { renderer, player } = game;
  renderer.setAnimationLoop(null);
  const checks = {};
  const step = async (seconds) => {
    for (let t = 0; t < seconds; t += 1 / 72) { game.update(1 / 72); await Promise.resolve(); }
  };
  const screenshots = {};
  const capture = (name) => {
    renderer.render(game.area.scene, player.camera);
    screenshots[name] = renderer.domElement.toDataURL();
    return renderer.info.render.calls;
  };

  await game.sound.load('/src/sounds/roadside/valleys_promise.mp3');
  const duration = game.sound.song('valleys_promise').duration;
  checks['The song reports the decoded duration'] = duration > 29 && duration < 30;

  let elapsed = null;
  let playing = true;
  let volume = 0;
  game.sound.song = () => ({
    duration,
    get elapsed() { return elapsed; },
    get running() { return playing; },
    set(loud) { volume = loud; },
    stop() { elapsed = null; },
  });
  await game.load('roadside');
  const { area } = game;
  const phone = area.find('phone_state');
  const song = area.find('opening_song');
  const spoken = [];
  const releases = {};
  area.say = (node) => {
    spoken.push(node);
    if (['intro', 'phone_end'].includes(node)) return new Promise((resolve) => { releases[node] = resolve; });
    return Promise.resolve();
  };
  await step(2);
  elapsed = 0;
  await step(9);
  elapsed = 9.99;
  await step(0.1);
  checks['Late song uses clip time'] = !spoken.includes('intro');
  elapsed = 10;
  await step(0.1);
  checks['Intro begins ten seconds into the song and ducks it'] = spoken.includes('intro') && !song.over && volume > 0 && volume < 0.75;
  elapsed = duration;
  await step(4.5);
  checks['Ringing waits for the opening lines'] = song.over && !phone.ringing;
  releases.intro();
  await step(4.2);
  checks['Phone rings after the opening lines'] = phone.ringing;

  const screen = area.scene.getObjectByName('phone_screen');
  const truck = area.find('truck_door_front_right').part.parent.parent;
  player.placeHead(truck.localToWorld(new Vector3(0.42, 1.47, -0.4)), 0);
  player.ride(truck);
  player.camera.lookAt(screen.getWorldPosition(new Vector3()));
  area.selectables.find((s) => s.name === 'phone').action();
  checks['Screen lights immediately when answered'] = screen.visible;
  await step(5.2);
  checks['Screen stays lit while waiting for an answer'] = !!game.menu && screen.visible;
  game.menu.selectables[0].action();
  await step(6);
  checks['Screen stays lit through Dot’s final line'] = spoken.includes('phone_end') && screen.visible;
  capture('phone-lit');
  releases.phone_end();
  await step(4.9);
  checks['Screen remains lit for nearly five seconds after the last line'] = screen.visible;
  await step(0.2);
  checks['Screen goes dark five seconds after the last line'] = !screen.visible;
  capture('phone-dark');

  const meter = player.camera.getObjectByName('frame_rate');
  const corner = document.getElementById('frame-rate');
  const frame = (vr, count) => { for (let i = 0; i < count; i++) game.frameRate.update(1 / 72, true, vr); };
  frame(true, 40);
  checks['FPS is off by default'] = !meter.visible && corner.hidden;
  game.toggleMenu();
  const option = () => game.menu.selectables.find((s) => s.name === 'fps');
  option().action();
  checks['Menu toggles and persists the FPS setting'] = settings.fps && JSON.parse(localStorage.getItem('crater-lake-settings')).fps;
  game.toggleMenu();
  frame(false, 30);
  checks['Flat FPS waits for a sample'] = !corner.hidden && !corner.textContent;
  frame(false, 8);
  checks['Flat FPS shows the rate in a fixed corner'] = corner.textContent === '72' && corner.style.position === 'fixed' && !meter.visible;
  player.camera.rotation.set(0, 0, 0);
  frame(false, 40);
  const without = capture('fps-off');
  frame(true, 40);
  const withMeter = capture('fps-vr');
  checks['VR meter is at the requested distance and angle with at most one draw'] = meter.visible && corner.hidden &&
    Math.abs(meter.position.length() - 1) < 0.01 &&
    Math.abs(Math.atan2(-meter.position.x, -meter.position.z) * 180 / Math.PI - 20) < 1 &&
    Math.abs(Math.asin(-meter.position.y / meter.position.length()) * 180 / Math.PI - 12) < 1 &&
    withMeter - without === 1;

  elapsed = null;
  playing = false;
  await game.load('roadside');
  const silent = game.area.find('opening_song');
  await step(9.9);
  checks['Without audio the intro still waits ten seconds'] = !silent.intro;
  await step(0.2);
  checks['Without audio the intro starts on the silent timeline'] = silent.intro && !silent.over;
  await step(duration - 10);
  checks['Without audio the silent timeline finishes'] = silent.over;
  return { checks, screenshots };
});
for (const [name, passed] of Object.entries(result.checks)) check(name, passed);
const { writeFileSync } = await import('node:fs');
for (const [name, data] of Object.entries(result.screenshots)) writeFileSync(`tests/out/${name}.png`, Buffer.from(data.split(',')[1], 'base64'));
await page.reload();
await page.waitForFunction('!document.getElementById("flat").disabled');
check('FPS stays enabled on a return visit', await page.evaluate(async () => (await import('/src/engine/settings.ts')).settings.fps));
await finish();
