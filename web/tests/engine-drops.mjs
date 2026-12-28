import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5296);
const page = await open('?area=roadside', 1000, 700);
await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
const result = await page.evaluate(async () => {
  const { area, renderer } = game;
  const { Euler, Object3D, PerspectiveCamera, Quaternion, Vector3 } = await import('/@id/three');
  const { Tester } = await import('/tests/tester.ts');
  renderer.setAnimationLoop(null);
  const tester = new Tester(game);
  const hood = area.find('hood');
  hood.locked = false;
  hood.moveTo(1);
  for (let i = 0; i < 120; i++) area.update(1 / 72);
  const wrench = area.physics.props.find((prop) => prop.tag === 'wrench');
  game.player.placeAt(new Vector3(1.34, 0, -3.55), 90);
  area.physics.moveTo(wrench, new Vector3(1.34, 0.04, -3.75));
  await tester.unscrew('plug_thread', 'wrench');
  await tester.carry('old_plug', [0.6, 1.4, -3.6], [1.4, 1, -3.8]);
  const socket = area.find('plug_socket');
  const plug = area.find('old_plug');
  game.player.letGo(plug);
  game.player.letGo(wrench);
  const physics = area.physics;
  const truck = socket.place.parent;
  const hand = new Object3D();
  const step = () => physics.update(1 / 72);
  const drop = (prop, x, z, surface, height, turn) => {
    const axis = new Vector3(0, 1, 0).applyQuaternion(turn);
    const lowest = prop === plug ? 0.055 * Math.abs(axis.y) + 0.016 * Math.hypot(axis.x, axis.z) : 0.009;
    const at = truck.localToWorld(new Vector3(x, surface + height + lowest, z));
    physics.moveTo(prop, at, turn);
    hand.position.copy(at);
    physics.release(physics.carry(prop, hand));
    for (let i = 0; i < 360; i++) step();
    const settled = truck.worldToLocal(prop.mesh.position.clone());
    const speed = prop.body.linvel();
    const nearest = physics.nearest(prop.mesh.position, 0.06);
    const picked = nearest === prop && physics.carry(nearest, hand).prop === prop;
    physics.takeAway(prop);
    return { at: [x, z], height, settled: settled.toArray(), speed: Math.hypot(speed.x, speed.y, speed.z), picked };
  };
  const places = [
    [0.18, -2.06, 0.954], [0.23, -2.14, 0.94], [0.23, -1.95, 0.94], [0.22, -1.73, 0.94],
    [-0.135, -2.19, 1.04], [-0.14, -1.96, 1.04], [-0.13, -1.76, 1.04], [-0.2, -1.87, 1.02],
    [-0.46, -2.18, 0.89], [-0.45, -2.03, 0.89], [-0.45, -1.85, 0.89], [-0.44, -1.66, 0.9],
  ];
  const drops = [];
  physics.moveTo(wrench, new Vector3(2, 0.05, -2));
  for (const [i, [x, z, surface]] of places.entries()) {
    for (const [j, height] of [0.05, 0.2, 0.5].entries()) {
      const turn = new Quaternion().setFromEuler(new Euler(j * 0.71, i * 0.61, j * 0.37));
      drops.push(drop(plug, x, z, surface, height, turn));
    }
  }
  const tool = drop(wrench, 0.21, -1.88, 0.96, 0.2, new Quaternion());
  drop(plug, 0.18, -2.06, 0.954, 0.05, new Quaternion());
  game.dialogue.subtitle = '';
  game.update(1 / 72);
  const camera = new PerspectiveCamera(47, 1000 / 700, 0.025, 260);
  camera.position.copy(truck.localToWorld(new Vector3(0.96, 1.65, -2.72)));
  camera.lookAt(truck.localToWorld(new Vector3(0, 0.93, -1.99)));
  renderer.render(area.scene, camera);
  return { absent: !socket.prop, ccd: plug.body.isCcdEnabled() && wrench.body.isCcdEnabled(), drops, tool };
});
const settled = ({ settled: [x, y, z], picked, speed }) =>
  picked && speed < 0.04 && x > -0.75 && x < 0.45 && z > -2.39 && z < -1.48 && y > 0.87;
const failures = result.drops.filter((drop) => !settled(drop));
check('the well is empty and small tools have CCD', result.absent && result.ccd);
check('36 plug drops settle on the engine and can be picked up', failures.length === 0, JSON.stringify(failures));
check('the dropped wrench rests on the engine', settled(result.tool), JSON.stringify(result.tool));
await page.screenshot({ path: 'tests/out/engine-drops-player.png' });
await finish();
