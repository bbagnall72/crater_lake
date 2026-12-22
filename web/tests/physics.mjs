// Checks how objects behave in the test room. Time is stepped by hand, so the result does not depend on the machine.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5262);
const page = await open('?area=test-room', 640, 360);
const r = await page.evaluate(() => {
  const { renderer, area: room, player } = game;
  renderer.setAnimationLoop(null);
  const { physics } = room;
  const [low, high, single, plug, ball, can] = ['crate.low', 'crate.high', 'crate.single', 'plug', 'ball', 'can'].map((n) => room.find(n));
  room.reset = () => room.find('put_back').action();
  const hand = player.hands[0].hold.clone(false);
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

  const loose = physics.props.length;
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

  for (let i = 0; i < 12; i++) room.find('drop_boxes').action();
  out.crowd = physics.props.length - loose;
  const started = performance.now();
  run(3);
  out.stepMs = (performance.now() - started) / 216;
  out.lowest = Math.min(...physics.props.map((p) => p.mesh.position.y));
  room.reset();
  out.left = physics.props.length - loose;
  return out;
});
check('everything stays put when nothing touches it', r.stillAtStart < 0.01, JSON.stringify(r));
check('a crate dropped on a stack lands on top and settles', Math.abs(r.stackedAt - 1) < 0.05 && r.settled < 0.01);
check('the ball bounces', r.ballBounce > 0.5 && r.ballBounce < 1.4);
check('a held crate pushes a loose one', r.pushed > 0.05);
check('a held object cannot be pushed through the bench', r.pressedIntoBench < 0.02);
check('a throw keeps the speed and spin of the hand', Math.abs(r.throwSpeed - 3) < 0.3 && Math.abs(r.throwSpin - 6) < 1);
check('a fast object does not pass through the bench', r.fastPlugHeight > 0.8);
check('a hundred extra boxes stay above the ground, and reset clears them', r.crowd === 100 && r.lowest > 0 && r.left === 0);

// The shared parts, worked by a hand that moves the way a real one does.
const p = await page.evaluate(async () => {
  const { area, player } = game;
  const { physics } = area;
  const { Tester } = await import('/tests/tester.ts');
  const t = new Tester(game);
  const out = {};
  const hand = player.hands[0].hold.clone(false);
  area.scene.add(hand);
  const Vector3 = hand.position.constructor;
  const go = async (from, to, seconds, grip) => {
    for (let i = 0; i <= seconds * 72; i++) {
      hand.position.lerpVectors(from, to, i / (seconds * 72));
      grip?.update(1 / 72);
      await t.run(1 / 144);
    }
  };

  await t.walkTo(2.2, 0.5);
  const lever = area.find('lever');
  const top = lever.part.localToWorld(new Vector3(0, 0.4, 0));
  const end = lever.base.localToWorld(new Vector3(0, 0.4 * Math.cos(1.2), 0.4 * Math.sin(1.2)));
  out.leverReach = lever.distance(top);
  hand.position.copy(top);
  let grip = lever.grab(hand, player);
  await go(top, end, 0.6, grip);
  out.lever = lever.value;
  grip.release();
  await t.run(1.5);
  out.leverBack = lever.value;

  await t.walkTo(0.6, 0.2);
  await t.carry('plug', [1.5, 1.3, 0.2]);
  const plug = area.find('plug');
  physics.moveTo(plug, new Vector3(2.6, 1.2, -0.3));
  await t.walkTo(2.2, -0.2);
  await t.fill('plug', 'socket');
  out.plugStays = area.find('socket').prop === plug;
  await t.carry('plug', [2.6, 1.4, -0.3]);
  out.plugOut = area.find('socket').prop === null;

  await t.walkTo(2, 1.6);
  const can = area.find('can');
  physics.moveTo(can, new Vector3(2, 0.4, 2.2));
  await t.run(1);
  out.pad = area.find('pad').pressed;
  physics.moveTo(can, new Vector3(1, 0.4, 2.2));
  await t.run(1);
  out.padBack = !area.find('pad').pressed;

  const boulder = area.find('boulder');
  boulder.body.setLinvel({ x: 0, y: 0, z: 0.5 }, true);
  await t.run(1);
  out.gently = area.find('wall').broken;
  boulder.body.setLinvel({ x: 0, y: 0, z: 4 }, true);
  await t.run(2);
  out.wall = area.find('wall').broken;

  // Up the ladder, hand over hand.
  await t.walkTo(2, 4.6);
  const ladder = area.find('ladder');
  for (let i = 0; i < 7; i++) {
    const hold = player.head().setZ(5).add(new Vector3(0, 0.1, 0));
    if (ladder.distance(hold) > 0.1) break;
    hand.position.copy(hold);
    grip = ladder.grab(hand, player);
    for (let j = 0; j < 36; j++) {
      // The hand is part of the body, so pulling it down lifts the body instead.
      hand.position.y = player.head().y + 0.1 - (j / 36) * 0.5;
      grip.update(1 / 72);
      hand.position.y = player.head().y + 0.1 - (j / 36) * 0.5;
      await t.run(1 / 144);
    }
    grip.release();
  }
  await t.run(1);
  out.climbed = player.feet().y;

  // Shoot the bow at the ground far away.
  const bow = area.find('bow');
  player.give(bow);
  bow.use(true);
  await t.run(1);
  const count = physics.props.length;
  bow.use(false);
  out.arrow = physics.props.length - count;
  const arrow = physics.props.at(-1);
  await t.run(0.5);
  out.arrowFlew = arrow.mesh.position.distanceTo(player.head());
  await t.run(4.5);
  out.arrowBack = !physics.props.includes(arrow);

  // The parts that are worked with a movement of the hand.
  await t.walkTo(1, 2.5);
  await t.walkTo(0, 2.5);
  const heard = (effect) => game.sound.played.filter((e) => e === effect).length;
  const quiet = heard('squeak');
  const thread = area.find('thread');
  out.stiffByHand = thread.stiff;
  const fingers = player.hands[1].hold.clone(false);
  thread.grab(fingers, player).release();
  out.turnsAtStart = thread.in;
  await t.unscrew('thread', 'wrench');
  out.squeaks = heard('squeak') - quiet;
  await t.carry('thread_plug', [0.1, 1.3, 3.3], [0.35, 1.1, 3.2]);
  await t.fill('thread_plug', 'thread_hole');
  out.inserted = thread.in;
  await t.screw('thread', 'wrench');
  out.tightAgain = thread.tight && thread.stiff;
  await t.unscrew('bolt', 'wrench');
  await t.pry('wrench', 'plank_edge');
  await t.work('wrench', 'nail');
  await t.crank('winch');
  await t.tie('rope_end', 'post');
  await t.untie('post');
  await t.stow('wrench');
  // The same on a normal screen, with two clicks.
  game.player.flat = true;
  await t.unpack('wrench');
  thread.click(player.held[0]);
  await t.run(6);
  out.clickLoose = !thread.stiff && !player.held[0].fitted;
  thread.click(player);
  await t.run(4);
  out.clickOut = thread.out;
  await t.stow('wrench');
  player.give(bow);
  await t.stow('bow');
  out.sack = [...game.progress.sack];
  game.sack.toggle(null);
  out.takenOut = player.held.some((h) => h.item === 'bow');
  await t.stow('bow');
  for (const item of ['torch', 'glyph_sheet']) game.progress.putInSack(item);
  out.unpacked = [];
  for (const item of ['torch', 'glyph_sheet', 'bow', 'wrench']) {
    await t.unpack(item);
    out.unpacked.push(player.held[0].item);
  }
  const leaving = game.jump('test-room');
  await t.run(1.5);
  await leaving;
  return out;
});
check('a hand pulls the lever, and it springs back', p.leverReach < 0.1 && p.lever > 0.9 && p.leverBack < 0.01, JSON.stringify(p));
check('the plug clicks into the socket and comes out again', p.plugStays && p.plugOut);
check('the pressure pad feels the can', p.pad && p.padBack);
check('the boulder breaks the wall only at speed', !p.gently && p.wall);
check('the ladder leads to the platform', p.climbed > 2.9);
check('the bow shoots, and the arrow comes back', p.arrow === 1 && p.arrowFlew > 4 && p.arrowBack);
check('the spark plug needs the wrench, squeaks, comes out, and goes back in tight', p.stiffByHand && p.turnsAtStart === 7.5 && p.squeaks > 10 && p.inserted > 0 && p.inserted < 0.1 && p.tightAgain);
check('two clicks loosen it on a normal screen', p.clickLoose && p.clickOut);
check('the sack holds the bow and gives it back', p.sack.includes('bow') && p.takenOut);
check('Q reaches every item in a full sack', p.unpacked.join() === 'torch,glyph_sheet,bow,wrench', p.unpacked.join());
await finish();
