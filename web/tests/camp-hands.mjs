// Hands at the campground: the lamp on the hook in the tent and its two switches, the guest book with its X, a key between the fingertips.
import { launch } from './lib.mjs';

const { open, finish, check } = await launch(+(process.env.PORT ?? 5392));
const page = await open('?area=campground', 1000, 650);
await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
const view = (from, to, wide = 60) => page.evaluate(([from, to, wide]) => {
  const { renderer, area, player } = game;
  const c = new player.camera.constructor(wide, 1000 / 650, 0.02, 260);
  c.position.set(...from);
  c.lookAt(...to);
  renderer.render(area.scene, c);
}, [from, to, wide]);
const shot = (n) => page.screenshot({ path: `tests/out/hands-${n}.png` });

const lamp = await page.evaluate(async () => {
  const { Tester } = await import('/tests/tester.ts');
  const { Vector3 } = await import('/@id/three');
  const { area, player } = game;
  game.renderer.setAnimationLoop(null);
  const t = globalThis.t = new Tester(game);
  await t.run(0.5);
  area.mark('checked_in');
  await t.run(0.2);
  const hanging = area.find('own_lantern');
  const home = hanging.mesh.position.clone();
  player.placeAt(new Vector3(home.x, 0.3, home.z + 1.6), 180);
  await t.run(0.3);
  const lantern = t.take('own_lantern');
  const button = area.find('own_lantern_button');
  const lit = [button.on];
  lantern.use(true); lantern.use(false);
  await t.run(0.2);
  lit.push(button.on);
  lantern.use(true); lantern.use(false);
  lit.push(button.on);
  await t.run(0.2);
  // Off its nail and to the middle of the tent.
  await t.reach(home.clone().add(new Vector3(0, 0, -1)), undefined, 2);
  await t.run(0.3);
  return { lit, home: home.toArray(), stuck: !!lantern.stuck };
});
check('the trigger puts the lamp out and on again', String(lamp.lit) === 'true,false,true', JSON.stringify(lamp));
const hung = await page.evaluate(async () => {
  const { Vector3 } = await import('/@id/three');
  const { area, player } = game;
  const lantern = area.find('own_lantern');
  const { TENT } = await import('/src/areas/campground/checkin.ts');
  const [x, y, z] = [TENT.at[0], TENT.at[1], TENT.at[2] - 0.35];
  t.drop(lantern);
  area.physics.free(lantern);
  const place = new Vector3(x + 0.12, y + 1.75, z - 0.02);
  area.physics.moveTo(lantern, place);
  player.placeAt(new Vector3(x, y, z + 0.9), 180);
  t.take('own_lantern');
  await t.run(0.1);
  t.drop(lantern);
  await t.run(0.5);
  // A fingertip on the button.
  const button = area.find('own_lantern_button');
  const { hand } = { hand: player.hands[0] };
  let tip = new Vector3();
  hand.fingertip = () => tip.clone();
  const was = button.on;
  for (let i = 0; i <= 24; i++) {
    tip = button.place.localToWorld(new Vector3(0, 0, 0.08 - 0.075 * (i / 24)));
    await t.run(1 / 72);
  }
  const touched = button.on;
  for (let i = 0; i <= 10; i++) { tip.z += 0.02; tip.x += 0.02; await t.run(1 / 72); }
  button.click();
  delete hand.fingertip;
  await t.run(0.2);
  return { at: lantern.mesh.position.toArray(), stuck: !!lantern.stuck, was, touched, tent: [x, y, z] };
});
check('the lamp hangs on the hook in the tent, and a fingertip switches it', hung.stuck && hung.was && !hung.touched, JSON.stringify(hung));
const [x, y, z] = hung.tent;
await view([x + 0.9, y + 1.5, z + 1.6], [x, y + 1.7, z - 0.1], 70); await shot(1);
await view([x + 0.1, y + 1.85, z + 0.45], [x, y + 1.85, z - 0.1], 60); await shot(2);

const book = await page.evaluate(async () => {
  const { Vector3, Quaternion } = await import('/@id/three');
  const { area, player } = game;
  area.unmark?.('checked_in');
  const page = area.find('crate_top');
  const at = page.position();
  player.placeAt(at.clone().add(new Vector3(0, 0, -0.9)).setY(0.17), 180);
  await t.run(0.3);
  const guests = area.find('guest_book');
  area.physics.moveTo(guests, at.clone().add(new Vector3(0.1, 0.55, -0.35)), new Quaternion());
  const held = t.take('guest_book');
  await t.run(0.1);
  return { at: at.toArray(), marked: page.marker.visible, held: held.held };
});
check('the outline for the book is seen while it is held', book.marked, JSON.stringify(book));
const [bx, by, bz] = book.at;
await view([bx + 0.3, by + 0.8, bz - 0.7], [bx, by, bz], 60); await shot(3);
await page.evaluate(async () => {
  const { Vector3 } = await import('/@id/three');
  const socket = game.area.find('crate_top');
  await t.reach(socket.position().add(new Vector3(0, 0.1, 0)), () => !!socket.prop);
  await t.run(1);
  game.area.find('guest_book_pages').write(0.45);
});
await view([bx + 0.02, by + 0.42, bz + 0.3], [bx, by, bz + 0.03], 50); await shot(4);
await page.evaluate(() => { game.area.find('guest_book_pages').write(0); });
await view([bx + 0.02, by + 0.42, bz + 0.3], [bx, by, bz + 0.03], 50); await shot(5);
const bottles = await page.evaluate(async () => {
  const { Vector3, Quaternion, Euler } = await import('/@id/three');
  const { area, player } = game;
  player.placeAt(area.find('store_wine_1').mesh.position.clone().add(new Vector3(0, -0.3, 1)), 180);
  await t.run(0.4);
  const spot = player.feet().add(new Vector3(0, 1.4, -0.6));
  ['store_wine_1', 'store_whiskey_1', 'store_wine_2', 'store_whiskey_2'].forEach((name, i) => {
    const prop = area.find(name);
    area.physics.moveTo(prop, spot.clone().add(new Vector3(0.14 * i, 0, 0)), new Quaternion().setFromEuler(new Euler(i < 2 ? 0.9 : -0.9, 0, 0)));
    area.physics.fix(prop, Infinity);
  });
  await t.run(0.1);
  return spot.toArray();
});
await view([bottles[0] + 0.2, bottles[1] + 0.05, bottles[2] + 0.6], [bottles[0] + 0.2, bottles[1], bottles[2]], 50); await shot(6);
await finish();
