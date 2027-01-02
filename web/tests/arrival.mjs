import { launch } from './lib.mjs';

// Drives from the waving man to the campground while every stretch is drawn, as in the headset, and looks at what is there.
const { open, finish } = await launch(5382);
const page = await open('?area=lake-road&from=man', 960, 600);
const seen = await page.evaluate(async () => {
  const { Tester } = await import('/tests/tester.ts');
  const { game } = window;
  const { renderer, player } = game;
  renderer.setAnimationLoop(null);
  const t = new Tester(game);
  t.through.add('campground');
  const draw = () => { renderer.render(game.area.scene, player.camera); return renderer.info.render.calls; };
  const truck = game.area.find('pickup');
  await t.until('the gas can be used', () => truck.riding && !truck.gas.locked, 20);
  await t.move('gas', 1);
  let frames = 0;
  await t.until('the truck is parked at the campground', () => { if (frames++ % 200 === 0) draw(); return game.area.id === 'campground'; }, 400);
  const draws = draw();
  await t.run(1);
  const seat = game.area.find('truck_seats').side;
  let stale = 0;
  game.area.scene.traverse((o) => {
    if (!o.isMesh || !o.parent) return;
    const { elements: now } = o.matrixWorld;
    const should = o.matrix.clone().premultiply(o.parent.matrixWorld).elements;
    if (Math.hypot(now[12] - should[12], now[13] - should[13], now[14] - should[14]) > 0.01) stale++;
  });
  return { draws, stale, seat, head: player.head().y };
});
console.log(seen);
await finish();
const wrong = [];
if (seen.draws < 90) wrong.push(`only ${seen.draws} things are drawn at the campground`);
if (seen.stale > 10) wrong.push(`${seen.stale} things are drawn at their old place`);
if (seen.seat !== -1) wrong.push('the player is not on the driver\'s seat');
if (Math.abs(seen.head - 1.47) > 0.15) wrong.push(`the head is at ${seen.head.toFixed(2)} m, the seat has it at 1.47 m`);
if (wrong.length) { console.error('FAIL', wrong.join('; ')); process.exit(1); }
console.log('PASS the campground is there on arrival and the head stays inside the cab');
