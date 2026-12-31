// What lies in the truck stays where it lies for the whole drive, and the cab keeps its full detail while one sits in it.
import { launch } from './lib.mjs';
const { open, check, finish } = await launch(5491);
const page = await open('?emulate&area=roadside', 620, 382);
const inCab = () => page.evaluate(() => {
  const { area } = game, cab = area.truckCab;
  cab.updateWorldMatrix(true, true);
  let corners = 0;
  cab.traverse((o) => { if (o.geometry?.index) corners += o.geometry.index.count; });
  const things = Object.fromEntries(area.physics.props.filter((p) => game.things.onTruck(p)).map((p) => [p.item || p.tag, cab.worldToLocal(p.mesh.position.clone()).toArray()]));
  return { things, corners };
});
await page.evaluate(async () => {
  const { area } = game, cab = area.truckCab;
  const light = area.physics.props.find((p) => p.item === 'flashlight');
  light.taken = true;
  area.physics.free(light);
  area.physics.moveTo(light, cab.localToWorld(light.mesh.position.clone().set(0.4, 1.05, -0.2)));
  for (let i = 0; i < 150; i++) game.update(1 / 72);
  await game.load('lake-road');
  for (let i = 0; i < 150; i++) game.update(1 / 72);
});
const before = await inCab();
await page.evaluate(() => {
  const drive = game.area.find('drive'), truck = game.area.find('pickup');
  drive.engine = true;
  drive.stopped = truck.gas.locked = false;
  truck.gas.moveTo(0.95);
  for (let i = 0; i < 3400; i++) game.update(1 / 72);
});
const after = await inCab();
const far = await page.evaluate(() => 1748 - game.area.find('pickup').group.position.z);
check('the truck drove', far > 300, `${far.toFixed(0)} m`);
check('ten things lie in the truck', Object.keys(before.things).length >= 10, Object.keys(before.things).join(' '));
for (const [name, at] of Object.entries(before.things)) {
  const now = after.things[name];
  const off = now ? Math.hypot(...at.map((v, i) => v - now[i])) : Infinity;
  check(`${name} keeps its place`, off < 0.004, `${off.toFixed(4)} m`);
}
const seated = await page.evaluate(() => {
  const { area, player, renderer } = game;
  const wheel = area.truckCab.getObjectByName('steering'), full = wheel.geometry.index.count;
  let drawn = 0;
  const old = wheel.onBeforeRender;
  wheel.onBeforeRender = () => { drawn = wheel.geometry.index.count; };
  renderer.render(area.scene, player.camera);
  wheel.onBeforeRender = old;
  return [full, drawn];
});
check('the cab is drawn in full detail from the seat', seated[0] > 7000 && (seated[1] === seated[0] || seated[1] === 0), seated.join(' '));
await finish();
