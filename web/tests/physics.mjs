// Checks how objects behave in the test room. Time is stepped by hand, so the result does not depend on the machine.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5262);
const page = await open('', 640, 360);
const r = await page.evaluate(() => {
  const { renderer, room, player } = game;
  renderer.setAnimationLoop(null);
  const { physics } = room;
  const [low, high, single, plug, ball, can] = physics.props;
  const hand = player.hands[0].grip.clone(false);
  hand.matrixAutoUpdate = true; // the headset normally moves it
  room.scene.add(hand);
  const run = (seconds, each = () => {}) => {
    for (let i = 0; i < seconds * 72; i++) {
      each(i / 72);
      room.update(1 / 72);
    }
  };
  const put = (prop, x, y, z) => {
    prop.body.setTranslation({ x, y, z }, true);
    prop.mesh.position.set(x, y, z);
  };
  const speed = (prop) => Math.hypot(...Object.values(prop.body.linvel()));
  const out = {};

  run(3);
  out.stillAtStart = Math.max(...physics.props.map((p) => p.mesh.position.distanceTo(p.home)));

  put(single, low.home.x, 1.5, low.home.z);
  run(3);
  out.stackedAt = (single.mesh.position.y - high.mesh.position.y) / 0.14;
  out.settled = speed(single);

  room.reset();
  put(ball, 1.2, 1.5, -0.5);
  let touched = false;
  out.ballBounce = 0;
  run(2, () => {
    if (ball.mesh.position.y < 0.09) touched = true;
    else if (touched) out.ballBounce = Math.max(out.ballBounce, ball.mesh.position.y);
  });

  room.reset();
  run(0.2);
  hand.position.copy(single.mesh.position);
  const push = physics.carry(single, hand);
  const lowX = low.mesh.position.x;
  run(0.5, (t) => { hand.position.x = single.home.x - t * 0.3; });
  out.pushed = lowX - low.mesh.position.x;
  physics.release(push);

  room.reset();
  run(0.2);
  hand.position.copy(can.mesh.position);
  const press = physics.carry(can, hand);
  run(0.5, (t) => { hand.position.y = can.home.y - t * 0.8; });
  out.pressedIntoBench = can.home.y - can.mesh.position.y;
  physics.release(press);

  room.reset();
  hand.position.set(1.2, 1.4, 0);
  put(plug, 1.2, 1.4, 0);
  const thrown = physics.carry(plug, hand);
  run(0.3, (t) => {
    hand.position.z = -t * 3;
    hand.rotation.x = -t * 6;
  });
  physics.release(thrown);
  run(1 / 72);
  out.throwSpeed = -plug.body.linvel().z;
  out.throwSpin = -plug.body.angvel().x;
  hand.rotation.set(0, 0, 0);

  room.reset();
  put(plug, 0, 1.4, -1.1);
  plug.body.setLinvel({ x: 0, y: -40, z: 0 }, true);
  out.fastPlugHeight = 9;
  run(0.2, () => { out.fastPlugHeight = Math.min(out.fastPlugHeight, plug.mesh.position.y); });

  for (let i = 0; i < 12; i++) room.dropBoxes();
  out.crowd = physics.props.length;
  const started = performance.now();
  run(3);
  out.stepMs = (performance.now() - started) / 216;
  out.lowest = Math.min(...physics.props.map((p) => p.mesh.position.y));
  room.reset();
  out.left = physics.props.length;
  return out;
});
check('everything stays put when nothing touches it', r.stillAtStart < 0.01, JSON.stringify(r));
check('a crate dropped on a stack lands on top and settles', Math.abs(r.stackedAt - 1) < 0.05 && r.settled < 0.01);
check('the ball bounces', r.ballBounce > 0.5 && r.ballBounce < 1.4);
check('a held crate pushes a loose one', r.pushed > 0.05);
check('a held object cannot be pushed through the bench', r.pressedIntoBench < 0.02);
check('a throw keeps the speed and spin of the hand', Math.abs(r.throwSpeed - 3) < 0.3 && Math.abs(r.throwSpin - 6) < 1);
check('a fast object does not pass through the bench', r.fastPlugHeight > 0.8);
check('a hundred extra boxes stay above the ground, and reset clears them', r.crowd === 106 && r.lowest > 0 && r.left === 6);
await finish();
