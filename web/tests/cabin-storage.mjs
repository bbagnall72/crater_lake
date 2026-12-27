// Run separately with node tests/cabin-storage.mjs.
import { launch } from './lib.mjs';
const { open, check, finish } = await launch(5272);
const page = await open('?area=roadside', 840, 560);
const result = await page.evaluate(async () => {
  const { Tester } = await import('/tests/tester.ts');
  const { CONSOLE_HANDLE } = await import('/src/objects/truckConsole.ts');
  const { GLOVE_HANDLE } = await import('/src/objects/dashboard.ts');
  const { area, renderer, player } = game;
  renderer.setAnimationLoop(null);
  const t = new Tester(game);
  const truck = area.find('truck_door_front_right').part.parent.parent;
  const Vector3 = player.head().constructor;
  await t.run(0.3);
  player.placeHead(truck.localToWorld(new Vector3(0.42, 1.47, -0.4)), 0);
  const at = (x, y, z) => truck.localToWorld(new Vector3(x, y, z));
  const hand = area.group([0, 0, 0]);
  const move = async (name, handle, degrees, from, to) => {
    const hinge = area.find(name);
    const point = new Vector3(...handle);
    const axis = new Vector3(1, 0, 0);
    const aim = (value) => hand.position.copy(hinge.part.parent.localToWorld(point.clone().applyAxisAngle(axis, value * degrees * Math.PI / 180)));
    aim(from);
    if (hinge.distance(hand.position) > 0.04) throw Error(name + ' handle is out of reach');
    const grip = hinge.grab(hand);
    for (let i = 1; i <= 24; i++) {
      aim(from + (to - from) * i / 24);
      grip.update(1 / 72);
      game.update(1 / 72);
    }
    grip.release();
    if (Math.abs(hinge.value - to) > 0.01) throw Error(name + ' did not follow the hand');
  };
  await move('console_lid', CONSOLE_HANDLE, 95, 0, 1);
  await move('glove_box', GLOVE_HANDLE, 60, 0, 1);
  const camera = t.take('camcorder');
  const outside = at(0.39, 1.09, -0.69);
  await t.reach(at(0.39, 1.031, -0.991));
  await t.reach(at(0.39, 1.056, -0.78));
  await t.reach(outside);
  const taken = camera.held && camera.mesh.position.distanceTo(outside) < 0.1;
  t.drop(camera);
  await move('glove_box', GLOVE_HANDLE, 60, 1, 0);
  await move('console_lid', CONSOLE_HANDLE, 95, 1, 0);
  return taken;
});
check('Both hinges follow a hand open and shut, and the camcorder comes out', result);
await finish();
