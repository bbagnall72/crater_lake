// Things stay where the player puts them: in the backpack, in the truck's toolbox, on the ground, and after a reload.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5266);
const page = await open('?area=roadside', 960, 600);

/** Runs in the page: goes to an area as the game does, and steps the time by hand. */
await page.addInitScript(() => {
  window.setUp = async () => {
    const { game } = window;
    game.renderer.setAnimationLoop(null);
    const { Tester } = await import('/tests/tester.ts');
    const t = new Tester(game);
    delete game.go;
    window.t = t;
    window.travel = async (id) => {
      let there = false;
      void game.go(id).then(() => { there = true; });
      // Loading takes real time, which on a busy computer lasts longer than the same seconds of the game.
      await t.run(240, () => there);
      if (!there) throw new Error(`${id} did not load`);
      await t.run(1);
    };
    /** Where something is, as seen from the bed of the truck. */
    window.inBed = (prop) => game.area.truck.worldToLocal(prop.mesh.position.clone()).toArray().map((n) => Math.round(n * 100) / 100);
    window.items = (id) => game.area.physics.props.filter((p) => p.item === id);
  };
});
await page.reload();
await page.waitForFunction('!document.getElementById("flat").disabled');

const first = await page.evaluate(async () => {
  await window.setUp();
  const { game, t } = window;
  const out = {};
  const { area, player } = game;
  const Vector3 = player.rig.position.constructor;
  await t.walkTo(1.8, 2.6);
  await t.walkTo(0.4, 2.4);
  await t.lower('tailgate_handle', 'tailgate');
  await t.move('toolbox', 1);
  await t.stow('wrench');
  out.stowed = game.progress.sack.includes('wrench') && !window.items('wrench').length;
  area.physics.moveTo(area.find('crowbar'), new Vector3(2.4, 0.05, 1)); // out of the way
  // The flashlight goes in the toolbox, a loose cup too, and the photo on the ground.
  const box = (dx) => area.truck.localToWorld(new Vector3(0.28 + dx, 0.06, 0.6));
  for (const [name, at] of [['flashlight', box(-0.14)], ['cup', box(0.14)], ['picnic_photo', new Vector3(3, 0.02, -3)]]) {
    const prop = area.find(name);
    area.physics.free(prop);
    prop.taken = true;
    area.physics.moveTo(prop, at, name === 'flashlight' ? prop.mesh.quaternion.clone().identity() : undefined); // the lamp lies flat
  }
  await t.run(1);
  await t.move('toolbox', 0);
  await t.move('tailgate', 0);
  // Something loose in the backpack, and the crowbar in the hand.
  const plate = area.find('plate');
  player.give(plate);
  out.plateFits = game.sack.stow(plate);
  await t.run(0.2);
  player.give(area.find('crowbar'));
  await t.run(2.5);
  out.before = window.inBed(window.items('flashlight')[0]);
  return out;
});
await page.goto(page.url().replace('?area=roadside', ''));
await page.waitForFunction('!document.getElementById("flat").disabled');
const second = await page.evaluate(async () => {
  await window.setUp();
  const { game, t } = window;
  const out = { area: game.area.id, sack: [...game.progress.sack] };
  await t.run(1);
  const [light, ...more] = window.items('flashlight');
  out.light = light && window.inBed(light);
  out.copies = more.length + window.items('wrench').length + window.items('crowbar').length;
  out.photo = window.items('picnic_photo').map((p) => p.mesh.position.toArray().map((n) => Math.round(n * 10) / 10));
  out.visits = {};
  for (const id of ['lake-road', 'campground', 'main-street', 'motel', 'scout-camp', 'fire-tower', 'codger']) {
    await window.travel(id);
    const { area, player } = game;
    const lights = window.items('flashlight').filter((p) => game.things.onTruck(p));
    const bed = area.truck?.getWorldPosition(player.head());
    out.visits[id] = {
      light: lights.length === 1 && window.inBed(lights[0]),
      cup: area.physics.props.filter((p) => p.made?.label === 'Cup' && game.things.onTruck(p)).length,
      far: bed && Math.hypot(bed.x - player.head().x, bed.z - player.head().z),
      photo: window.items('picnic_photo').length,
      sack: game.progress.sack.length,
    };
  }
  // Take the lamp out at the last stop: it is gone from the truck.
  const behind = (x, z) => game.area.truck.localToWorld(game.player.feet().set(x, 0, z));
  for (const at of [behind(1.7, 0.9), behind(0.9, 1.5)]) await t.walkTo(at.x, at.z);
  await t.stow('flashlight');
  await window.travel('campground');
  out.taken = !window.items('flashlight').length && game.progress.sack.includes('flashlight');
  // The plate comes out of the backpack again.
  while (!game.player.held.some((p) => p.made?.label === 'Plate') && (out.tries = (out.tries ?? 0) + 1) < 9) game.sack.next(game.player.held[0] ?? null);
  out.plate = game.player.held[0]?.made?.label;
  await window.travel('roadside');
  out.photoLater = window.items('picnic_photo').length;
  await game.sack.stow(window.items('picnic_photo')[0]);
  const again = game.restart();
  await t.run(2);
  await again;
  out.fresh = ['wrench', 'crowbar', 'flashlight', 'picnic_photo'].map((id) => window.items(id).length);
  return out;
});
const near = (a, b) => a && b && a.every((n, i) => Math.abs(n - b[i]) < 0.03);
check('continuity: items and loose things go in the backpack', first.stowed && first.plateFits, JSON.stringify(first));
check('continuity: after a reload the hands are emptied into the backpack', second.area === 'roadside' && ['wrench', 'crowbar'].every((i) => second.sack.includes(i)), JSON.stringify(second.sack));
check('continuity: after a reload things lie where they were, once', near(first.before, second.light) && !second.copies && JSON.stringify(second.photo) === '[[3,0,-3]]', JSON.stringify([second.light, second.copies, second.photo]));
for (const [id, v] of Object.entries(second.visits)) check(`continuity: ${id}: the truck is beside the player, with the flashlight and the cup in its toolbox`, near(v.light, first.before) && v.cup === 1 && v.far < 5, JSON.stringify(v));
check('continuity: what is taken out of the truck is not there any more', second.taken);
check('continuity: a loose thing comes out of the backpack in another area', second.plate === 'Plate', String(second.plate));
check('continuity: what was left on the ground is still there on the way back', second.photoLater === 1);
check('continuity: starting an area again puts its things back', second.fresh.join() === '1,1,1,1', second.fresh.join());
await page.close();
const nightPage = await open('?area=campground', 960, 600);
const nightToDream = await nightPage.evaluate(async () => {
  const { game } = window;
  game.renderer.setAnimationLoop(null);
  const { Tester } = await import('/tests/tester.ts');
  const t = new Tester(game);
  t.through.add('campground');
  const { Group, Vector3 } = await import('/@id/three');
  const { TENT } = await import('/src/areas/campground/checkin.ts');
  await game.sound.listener.context.suspend();
  game.player.placeAt(new Vector3(...TENT.at), TENT.turn);
  await t.run(.15);
  const moon = game.area.scene.getObjectByName('moon');
  if (!moon) throw new Error('The continuity check needs the campground at night');
  const night = moon.getWorldPosition(new Vector3()).sub(game.player.head());
  await game.load('dream');
  await t.until("Wally asks who's there", () => game.dialogue.subtitle.includes("Who's there?"), 12);
  await t.quiet();
  const flap = game.area.find('dream_flap_2');
  const hand = new Group();
  hand.position.copy(flap.part.getWorldPosition(new Vector3()));
  const grip = flap.grab(hand);
  for (let i=0; i<30; i++) {
    hand.position.x+=.018;
    grip.update(1/72);
    await t.run(1/72);
  }
  grip.release();
  const timeline = game.area.find('dream_state');
  await t.until('the moon completes its minute-long rise at the beach', () => timeline.music >= 60, 88);
  const dream = game.area.scene.getObjectByName('Dream Moon').getWorldPosition(new Vector3()).sub(game.player.head());
  game.area.find('skip_dream')();
  await t.until('skip returns to campground', () => game.area.id === 'campground', 5);
  return { angle: night.angleTo(dream), distance: Math.abs(night.length()-dream.length()),
    morning: game.progress.marked('campground.slept') && !game.area.scene.getObjectByName('moon') };
});
check('continuity: the dream moon reaches the campground moon and skip wakes Wally in the morning',
  nightToDream.angle < .002 && nightToDream.distance < .3 && nightToDream.morning, JSON.stringify(nightToDream));
await finish();
