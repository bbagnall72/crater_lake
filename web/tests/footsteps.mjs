import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5293);
const page = await open('?area=roadside', 900, 560);
await page.click('#flat');
const result = await page.evaluate(async () => {
  const { Vector3, Object3D } = await import('/@id/three');
  const { settings } = await import('/src/engine/settings.ts');
  const { player, sound, renderer } = game;
  renderer.setAnimationLoop(null);
  const calls = [];
  const play = sound.play.bind(sound);
  sound.play = (effect, from, pitch, loud, reach, control, rolloff, wall) => {
    if (/^(step_|board_|chair_drop|fridge_|freezer_)/.test(effect)) {
      calls.push({ effect, at: from.getWorldPosition(new Vector3()).toArray(), pitch, loud, reach, rolloff, wall, time: game.area.time });
    }
    return play(effect, from, pitch, loud, reach, control, rolloff, wall);
  };
  const take = (prefix) => calls.filter((entry) => entry.effect.startsWith(prefix));
  const clear = () => { calls.length = 0; };
  const tick = (n, fn) => { for (let i = 0; i < n; i++) { fn?.(); game.update(1 / 72); } };
  const walk = (n, x = 0, z = -1) => tick(n, () => player.walk(x, z, 1 / 72));
  const spawn = (x, y, z) => player.placeAt(new Vector3(x, y, z), 0);
  const out = { defaultOn: settings.footsteps };
  spawn(-2.4, 0, 15);
  walk(25);
  out.beforeStride = take('step_').length;
  walk(127);
  out.steps = take('step_');
  clear();
  spawn(-2.4, 0, 15);
  const rider = new Object3D();
  player.ride(rider);
  tick(80, () => { rider.position.z -= 0.03; player.walk(0, -1, 1 / 72); });
  player.ride(null);
  out.ride = take('step_').length;
  clear();
  spawn(-2.4, 0, 15);
  const fade = game.fade(() => player.placeFeet(new Vector3(1, 0, 0)));
  for (let i = 0; i < 2; i++) { walk(26); await new Promise((done) => setTimeout(done, 0)); }
  await Promise.race([fade, new Promise((_, fail) => setTimeout(() => fail(Error('Fade did not finish')), 2000))]);
  out.fade = take('step_').length;
  clear();
  game.toggleMenu();
  game.menu.selectables.find((s) => s.name === 'footsteps').action();
  out.persisted = JSON.parse(localStorage.getItem('crater-lake-settings')).footsteps === false;
  game.toggleMenu();
  spawn(-2.4, 0, 15);
  walk(75);
  out.muted = take('step_').length;
  settings.set({ footsteps: true });

  const room = game.area.footsteps;
  out.roadside = [[-2.4, 0, -6], [7, 0, -34], [12.2, 0.3, -4], [12.2, 0.3, -7]]
    .map((at) => room.kindAt(new Vector3(...at)));
  clear();
  const boardPath = () => {
    room.reset();
    let z = -3.9;
    for (let i = 0; i < 48; i++) {
      z += 0.027;
      room.update(new Vector3(12, 0.3, z), new Vector3(1, 0, 0), 0.027, null);
    }
    return take('board_');
  };
  out.firstBoard = boardPath();
  clear();
  out.secondBoard = boardPath();

  const drop = (position, height) => {
    const { physics } = game.area;
    const chair = physics.props.find((p) => p.name === 'chair');
    physics.moveTo(chair, position.clone().add(new Vector3(0, 0.426 + height, 0)));
    const hand = new Object3D();
    hand.position.copy(chair.mesh.position);
    physics.release(physics.carry(chair, hand));
    tick(70);
    const hit = take('chair_drop')[0];
    clear();
    return hit?.loud ?? 0;
  };
  out.shackChair = [drop(new Vector3(12.2, 0.3, -3.55), 0.1), drop(new Vector3(12.2, 0.3, -3.55), 0.75)];

  await game.load('campground');
  const { THINGS } = await import('/src/areas/campground/layout.ts');
  const [[ox, oz, turn]] = THINGS.office;
  const office = new Object3D();
  office.position.set(ox, 0, oz);
  office.rotation.y = turn * Math.PI / 180;
  const local = (x, y, z) => office.localToWorld(new Vector3(x, y, z));
  const kind = (p) => game.area.footsteps.kindAt(p);
  out.camp = [
    kind(new Vector3(36.7, 0, -31)),
    kind(new Vector3(15, 0, -13)),
    kind(new Vector3(35, 0, 32)),
    kind(new Vector3(20.5, 0.17, 35)),
    kind(local(0.1, 0.35, 1.75)),
    kind(local(0, 0.35, 4.8)),
    kind(new Vector3(-6.8, 0.12, -14.3)),
    kind(new Vector3(-29.3, 0.28, -36)),
  ];
  const [x, y, z] = local(0, 0.35, 2.8).toArray();
  spawn(x, y, z);
  out.officeChair = drop(local(-1.9, 0.35, 2.58), 0.5);
  // Jump the area clock while leaving the normal update and listener placement in use.
  for (const time of [2, 17, 59, 84, 95, 127]) {
    game.area.time = time;
    tick(1);
  }
  out.cycles = calls;
  const outside = local(0, 0.35, 4.66);
  player.placeAt(outside, 0);
  game.area.time = 155;
  tick(1);
  out.wall = take('fridge_stop').at(-1)?.wall;
  return out;
});

check('Footsteps start enabled and the switch persists and silences them', result.defaultOn && result.persisted && !result.muted);
check('Stick steps begin at 0.7 m with no immediate repeats', result.beforeStride === 0 && result.steps.length === 6 &&
  new Set(result.steps.map(({ effect }) => effect)).size === 4 &&
  result.steps.every(({ effect, at }, i) => effect.startsWith('step_gravel_') && effect !== result.steps[i - 1]?.effect &&
    Math.abs(15 - at[2] - 0.7 * (i + 1)) < 0.035), JSON.stringify(result.steps));
check('Steps alternate 12 cm apart at floor height', result.steps.every(({ at: [x, y] }, i) =>
  Math.abs(x - (i % 2 ? -2.34 : -2.46)) < 0.01 && Math.abs(y) < 0.02));
check('Riding and fades suppress footsteps', result.ride === 0 && result.fade === 0);
check('Roadside and campground zones match their surfaces', result.roadside.join() === 'gravel,grass,wood,wood' &&
  result.camp.join() === 'gravel,grass,sand,wood,carpet,wood,stone,wood', JSON.stringify([result.roadside, result.camp]));
check('Creaking board plays fixed load and softer release at the same spot', result.firstBoard.length === 2 &&
  result.firstBoard[0].effect === 'board_load_7' && result.firstBoard[1].effect === 'board_release_7' &&
  result.firstBoard[1].loud < result.firstBoard[0].loud && JSON.stringify(result.firstBoard) === JSON.stringify(result.secondBoard),
JSON.stringify(result.firstBoard));
check('Drops on the chair legs make speed-sensitive impacts in both areas', result.shackChair[0] > 0 &&
  result.shackChair[1] > result.shackChair[0] && result.officeChair > 0, JSON.stringify([result.shackChair, result.officeChair]));
const cycles = result.cycles.filter(({ effect }) => /^(fridge|freezer)_/.test(effect));
check('Distinct compressor cycles start and stop with the intended run and rest lengths', ['fridge', 'freezer'].every((name) => {
  const [start, stop, next] = cycles.filter(({ effect }) => effect.startsWith(name));
  return start?.effect === name + '_start' && stop?.effect === name + '_stop' && next?.effect === name + '_start' &&
    stop.time - start.time >= 40 && stop.time - start.time <= 90 && next.time - stop.time >= 20 && next.time - stop.time <= 40 &&
    start.reach === 3 && start.rolloff > 1 && (name === 'fridge' ? start.wall === 0 : start.wall > 0.6);
}), JSON.stringify(cycles));
check('The office wall muffles the appliance when the player steps outside', result.wall > 0.6, String(result.wall));

const vr = await open('?emulate&area=test-room', 640, 360);
await vr.click('#vr');
await vr.waitForFunction('game.renderer.xr.isPresenting', null, { timeout: 30000 });
const space = await vr.evaluate(async () => {
  const before = () => game.sound.played.filter((e) => e.startsWith('step_')).length;
  const wait = () => new Promise((done) => setTimeout(done, 130));
  const base = xrDevice.position.clone();
  await wait();
  const first = before();
  for (const x of [0.1, 0.2, 0.3, 0.2, 0.1, 0]) { xrDevice.position.x = base.x + x; await wait(); }
  const leaning = before() - first;
  for (let i = 1; i <= 8; i++) { xrDevice.position.x = base.x + i * 0.1; await wait(); }
  return { leaning, walking: before() - first - leaning };
});
check('A tracked lean is quiet and a room-scale walk produces a step', space.leaning === 0 && space.walking === 1, JSON.stringify(space));
await finish();
