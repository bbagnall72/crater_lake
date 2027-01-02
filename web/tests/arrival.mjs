import { writeFileSync } from 'node:fs';
import { launch } from './lib.mjs';

// Drives from the waving man to the campground while every stretch is drawn, as in the headset, and looks at what is there.
const { open, check, finish } = await launch(5382);
const page = await open('?area=lake-road&from=man', 960, 600);
const seen = await page.evaluate(async () => {
  const { PerspectiveCamera } = await import('/@id/three');
  const { CAMP_REVEAL, ROAD_TO_CAMP, shorePosition } = await import('/src/areas/lake-road/shoreRoute.ts');
  const { Tester } = await import('/tests/tester.ts');
  const { game } = window;
  const { renderer, player } = game;
  renderer.setAnimationLoop(null);
  const t = new Tester(game);
  t.through.add('campground');
  const draw = () => { renderer.render(game.area.scene, player.camera); return renderer.info.render.calls; };
  const road = game.area;
  const truck = road.find('pickup');
  const eye = new PerspectiveCamera(68, 1.6, 0.04, 255);
  const pair = document.createElement('canvas');
  pair.width = 960;
  pair.height = 300;
  const ctx = pair.getContext('2d', { willReadFrequently: true });
  let readyAt, diff;
  const drawWithoutCab = (area, cab, column) => {
    const visible = cab.visible, rig = player.rig.visible;
    cab.visible = player.rig.visible = false;
    renderer.setSize(480, 300, false);
    renderer.render(area.scene, eye);
    ctx.drawImage(renderer.domElement, column * 480, 0);
    renderer.setSize(960, 600, false);
    cab.visible = visible;
    player.rig.visible = rig;
  };
  const go = game.go.bind(game);
  game.go = (id, place, ...args) => {
    if (id !== 'campground' || typeof place !== 'function') return go(id, place, ...args);
    return go(id, () => {
      player.camera.getWorldPosition(eye.position);
      player.camera.getWorldQuaternion(eye.quaternion);
      drawWithoutCab(road, truck.group, 0);
      place();
      eye.applyMatrix4(ROAD_TO_CAMP);
      drawWithoutCab(game.area, game.area.truck.parent, 1);
      const a = ctx.getImageData(0, 0, 480, 300).data;
      const b = ctx.getImageData(480, 0, 480, 300).data;
      let changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 3) changed++;
      }
      diff = changed / (480 * 300);
    }, ...args);
  };
  await t.until('the gas can be used', () => truck.riding && !truck.gas.locked, 20);
  await t.move('gas', 1);
  let frames = 0;
  try { await t.until('the truck is parked at the campground', () => { if (frames++ % 200 === 0) draw();
    if (readyAt === undefined && road.scene.getObjectByName('Campground on approach')) {
      const { x, z } = truck.group.position;
      readyAt = shorePosition(x, z, false)?.at;
    }
    return game.area.id === 'campground'; }, 400); } catch (error) {
    const { x, z } = truck.group.position;
    throw new Error(error.message + JSON.stringify({ station: shorePosition(x, z)?.at, x, z, drive: road.find('drive'), readyAt, timing: road.find('camp_stream'), motion: truck.motion.speed }));
  }
  const draws = draw();
  await t.run(1);
  const seat = game.area.find('truck_seats').side;
  let stale = 0;
  game.area.scene.traverse((o) => {
    if (!o.isMesh || !o.parent) return;
    const { elements: now } = o.matrixWorld;
    const should = o.matrix.clone().premultiply(o.parent.matrixWorld).elements;
    if (now.some((value, i) => Math.abs(value - should[i]) > 0.01)) stale++;
  });
  return { draws, stale, seat, head: player.head().y, diff, spare: (CAMP_REVEAL - readyAt) / 7, pair: pair.toDataURL('image/png') };
});
const { pair, ...stats } = seen;
writeFileSync('tests/out/arrival-comparison.png', Buffer.from(pair.split(',')[1], 'base64'));
console.log(stats);
const wrong = [];
if (seen.draws < 90) wrong.push(`only ${seen.draws} things are drawn at the campground`);
if (seen.stale > 10) wrong.push(`${seen.stale} things are drawn at their old place`);
if (seen.seat !== -1) wrong.push('the player is not on the driver\'s seat');
if (Math.abs(seen.head - 1.47) > 0.15) wrong.push(`the head is at ${seen.head.toFixed(2)} m, the seat has it at 1.47 m`);
if (!(seen.diff < 0.02)) wrong.push(`the two pictures differ by ${(seen.diff * 100).toFixed(2)}%`);
if (!(seen.spare >= 10)) wrong.push(`camp was only ready ${seen.spare.toFixed(1)} seconds before reveal`);
check('the campground is there on arrival and the head stays inside the cab', !wrong.length, wrong.join('; '));
await finish();
