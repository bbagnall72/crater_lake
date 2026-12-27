// Check the area's audio scheduling through play and its returned stop function.
import { launch } from './lib.mjs';

const { open, finish, check } = await launch(5397);
const page = await open('?area=campground', 640, 400);
const result = await page.evaluate(async () => {
  const { THINGS } = await import('/src/areas/campground/layout.ts');
  const { renderer, player } = game;
  renderer.setAnimationLoop(null);
  const [x, z, turn] = THINGS.dock[0];
  const angle = turn * Math.PI / 180;
  const dock = [x + 6 * Math.sin(angle), z + 6 * Math.cos(angle)];
  let seed = 81;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  let at = dock;
  const V = player.camera.position.constructor;
  player.feet = () => new V(at[0], 0, at[1]);
  const tick = () => {
    game.area.time += 1 / 72;
    for (const update of game.area.updaters) update(1 / 72);
  };
  const run = (seconds) => { for (let i = 0; i < seconds * 72; i++) tick(); };
  let events = [];
  game.sound.play = (call, source) => {
    const event = { call, time: game.area.time, at: source?.position.toArray(), stopped: false };
    events.push(event);
    return () => { event.stopped = true; };
  };
  const shy = (prefix, point) => {
    const [px, , pz] = point;
    at = [px, pz + 3];
    const own = (event) => event.call.startsWith(prefix) && event.at?.[0] === px && event.at?.[2] === pz;
    events = [];
    for (let i = 0; i < 60 * 72 && !events.some(own); i++) tick();
    const first = events.find(own);
    at = [px, pz + 2.3];
    tick();
    run(24);
    const silent = events.filter(own).length === 1;
    const away = game.area.time;
    at = [px, pz + 3];
    run(21);
    const delay = events.filter(own)[1]?.time - away;
    return !!first?.stopped && silent && delay >= 4 && delay <= 20.05;
  };
  const frogs = game.area.find('frogs');
  const clear = frogs.every(([fx, , fz]) => {
    const dx = fx - x;
    const dz = fz - z;
    const across = dx * Math.cos(angle) - dz * Math.sin(angle);
    const along = dx * Math.sin(angle) + dz * Math.cos(angle);
    return Math.hypot(Math.max(0, Math.abs(across) - 0.95), Math.max(0, -along, along - 12)) >= 14;
  });
  const frog = shy('frog_', frogs[0]);
  const cricket = shy('cricket_', [-18, 0.15, 19]);
  const water = () => {
    at = dock;
    events = [];
    run(180);
    const times = events.filter(({ call }) => call.startsWith('water_lap_')).map(({ time }) => time);
    const gaps = times.slice(1).map((time, i) => time - times[i]);
    return { count: times.length, min: Math.min(...gaps), max: Math.max(...gaps) };
  };
  const night = water();
  game.area.mark('slept');
  await game.load('campground');
  const day = water();
  return { frog, cricket, clear, frogs: frogs.length, night, day };
});
check('frog stops at 2.3 m and resumes after retreat', result.frog);
check('cricket stops at 2.3 m and resumes after retreat', result.cricket);
check('8–12 frogs, all at least 14 m from the dock', result.clear && result.frogs >= 8 && result.frogs <= 12);
for (const [period, stats] of Object.entries({ night: result.night, day: result.day })) {
  const max = period === 'night' ? 16 : 7;
  check(`dock water in three minutes by ${period}`, stats.count > 0 && stats.min >= 1.7 && stats.max <= max + 0.02,
    `${stats.count} sounds, gaps ${stats.min.toFixed(2)}–${stats.max.toFixed(2)} s`);
}
check('dock water is less frequent at night', result.night.count < result.day.count);
await finish();
