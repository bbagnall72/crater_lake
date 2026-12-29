// Exercise the office swing parts in the same update loop as the headset.
import { launch } from './lib.mjs';

const { open, finish, check } = await launch(5388);
const page = await open('?area=campground', 960, 600);
const results = await page.evaluate(async () => {
  const { Group, Vector3, Quaternion } = await import('/@id/three');
  const { renderer, player, area } = game;
  renderer.setAnimationLoop(null);
  const frame = 1 / 72;
  const rad = Math.PI / 180;
  const tick = (frames, each = () => {}) => {
    for (let i = 1; i <= frames; i++) {
      each(i / frames);
      game.update(frame);
    }
  };
  const bin = area.find('office_garbage_lid');
  const hingeLimit = (part) => part.maxAngle / rad;
  const deg = (part) => part.angle / rad;
  const set = (part, degrees) => {
    part.moveTo(degrees / hingeLimit(part));
    for (let i = 0; i < 110 && (i === 0 || Math.abs(deg(part) - degrees) > .01); i++) tick(1);
  };
  const grip = new Group();
  const lidPoint = (degrees) => new Vector3(.265, .026, .657).applyAxisAngle(new Vector3(1, 0, 0), -degrees * rad);
  const placeGrip = (degrees) => grip.position.copy(bin.part.parent.localToWorld(lidPoint(degrees)));
  const lift = (degrees, frames) => {
    placeGrip(0);
    const hold = bin.grab(grip);
    tick(frames, (part) => { placeGrip(degrees * part); hold.update(frame); });
    return hold;
  };
  const release = (at) => {
    set(bin, 0);
    const hold = lift(at, 45);
    tick(12, () => hold.update(frame));
    const started = deg(bin);
    hold.release();
    tick(160);
    return { started, ended: deg(bin) };
  };
  const results = {};
  for (const at of [30, 80, 100]) {
    const { started, ended } = release(at);
    const expected = at < 90 ? 0 : hingeLimit(bin);
    results[`release at ${at}° lands at ${expected.toFixed(1)}°`] =
      [Math.abs(started - at) < 1 && Math.abs(ended - expected) < 0.5, { started, ended }];
  }
  set(bin, 0);
  const hold = lift(79, 20);
  hold.release();
  const releaseSpeed = bin.angularSpeed;
  let fastest = 0;
  tick(220, () => { fastest = Math.max(fastest, Math.abs(bin.angularSpeed)); });
  results['a quick lift releases into a bounded fall, without throwing the lid'] =
    [releaseSpeed === 0 && fastest <= 2.35 + 1e-6 && deg(bin) < .5, { releaseSpeed, fastest, ended: deg(bin) }];

  const door = area.find('refrigerator_door');
  const hand = player.hands[0];
  const pad = { buttons: Array.from({ length: 6 }, () => ({ value: 0, touched: false })), axes: [0, 0, 0, 0] };
  Object.defineProperty(hand.hold, 'visible', { get: () => !!hand.source, set() {}, configurable: true });
  const enable = () => { hand.source = { handedness: 'right', gamepad: pad }; };
  const disable = () => { hand.source = null; tick(1); };
  const doorPoint = (degrees) => door.part.parent.localToWorld(
    new Vector3(-.56, .78, .030).applyAxisAngle(new Vector3(0, 1, 0), degrees * rad),
  );
  const put = (point) => {
    hand.hold.position.copy(hand.hold.parent.worldToLocal(point.clone()));
    hand.hold.quaternion.copy(new Quaternion());
  };
  const push = (start, from, to, fist = false) => {
    disable();
    pad.buttons[1].value = fist ? 1 : 0;
    set(door, start);
    enable();
    tick(28, (part) => put(doorPoint(from + (to - from) * part)));
    const result = { angle: deg(door), speed: door.angularSpeed };
    disable();
    return result;
  };
  const opened = push(28, 4, 75);
  results['open hand pushes the fridge door open'] = [opened.angle > 73 && opened.speed > .3, opened];
  const closed = push(76, 101, 18);
  results['open hand pushes the fridge door shut'] = [closed.angle < 21 && closed.speed < -.3, closed];
  const rushed = push(32, 28, 85);
  const withHand = deg(door);
  tick(24);
  results['a passing hand cannot throw the refrigerator door against its stop'] =
    [Math.abs(rushed.speed) <= 2.8 && deg(door) < 99 && deg(door) - withHand < 17, { rushed, after: deg(door) }];
  const fist = push(28, 4, 70, true);
  results['a fist also pushes the door'] = [fist.angle > 68, fist];

  pad.buttons[1].value = 0;
  set(door, 85);
  enable();
  const waitAt = doorPoint(48);
  tick(125, () => put(waitAt));
  const still = deg(door);
  let drift = 0;
  tick(75, () => {
    put(waitAt);
    drift = Math.max(drift, Math.abs(deg(door) - still));
  });
  results['a resting hand stops the closing door without jitter'] = [still > 45 && still < 68 && drift < .4, { still, drift }];
  disable();
  tick(280);
  results['once the hand leaves, the door seals shut'] = [deg(door) < .5, deg(door)];
  set(door, 35);
  enable();
  // The hand stays above the door. Only the end of the carried block reaches it.
  const toolPoint = (degrees) => doorPoint(degrees).add(new Vector3(0, .90, 0));
  put(toolPoint(12));
  const tool = area.prop({ name: 'swing_test_block', box: [.07, .13, .07], at: doorPoint(12).add(new Vector3(0, .28, 0)).toArray() });
  hand.carrying = area.physics.carry(tool, hand.hold);
  tick(38, (part) => put(toolPoint(12 + 57 * part)));
  results['the end of a carried object pushes the door'] = [deg(door) > 56, deg(door)];
  area.physics.release(hand.carrying);
  hand.carrying = null;
  disable();

  const left = area.find('freezer_left_lid');
  const right = area.find('freezer_right_lid');
  const dumpster = ['left', 'right'].map(side => area.find(`dumpster_${side}_lid`));
  const recycling = area.find('office_bin_lid');
  const gripTests = [
    ['garbage', bin, [.265, .026, .657], [0, .04, .35], 'x', -1],
    ['recycling', recycling, [-.265, .026, .657], [0, .04, .35], 'x', -1],
    ['left dumpster lid', dumpster[0], [-.481, 0, 1.25], [-.481, 0, .53], 'x', -1],
    ['right dumpster lid', dumpster[1], [.481, 0, 1.25], [.481, 0, .53], 'x', -1],
    ['left freezer lid', left, [-.327, .048, .013], [-.17, .028, .13], 'z', -1],
    ['right freezer lid', right, [.327, .048, .013], [.17, .028, .13], 'z', 1],
  ];
  for (const [name, lid, handle, middle, axis, sign] of gripTests) {
    set(lid, 0);
    const pin = new Vector3().setComponent('xyz'.indexOf(axis), 1);
    const point = (p, angle = 0) => lid.part.parent.localToWorld(new Vector3(...p).applyAxisAngle(pin, angle * rad * sign));
    grip.position.copy(point(middle));
    const wrong = lid.grab(grip);
    const missed = !wrong.on && !lid.held;
    wrong.release();
    enable();
    tick(24, part => put(point(handle).add(new Vector3(0, -.18 + part * .52, 0))));
    const untouched = deg(lid) < .01;
    disable();
    grip.position.copy(point(handle));
    const grasp = lid.grab(grip);
    tick(110, part => {
      grip.position.copy(point(handle, hingeLimit(lid) * part));
      grasp.update(frame);
    });
    const opened = deg(lid) > hingeLimit(lid) - 1;
    grip.position.copy(point(middle, deg(lid)));
    const onlyGrip = !Number.isFinite(lid.distance(grip.position));
    grasp.release();
    tick(210);
    const ends = lid === left || lid === right ? 0 : hingeLimit(lid);
    results[`${name} opens only by its grip and settles`] =
      [missed && untouched && opened && onlyGrip && Math.abs(deg(lid) - ends) < .5,
        { missed, untouched, opened, onlyGrip, settled: deg(lid) }];
  }
  set(left, 0);
  const through = (height) => left.part.parent.localToWorld(new Vector3(-.20, height, 0));
  put(through(.25));
  area.physics.moveTo(tool, through(.25), new Quaternion());
  enable();
  hand.carrying = area.physics.carry(tool, hand.hold);
  tick(54, part => put(through(.25 - .48 * part)));
  const below = left.part.parent.worldToLocal(tool.mesh.position.clone()).y;
  results['a held block passes through the closed freezer lid'] = [below < -.13 && deg(left) < .01, { below, angle: deg(left) }];
  area.physics.release(hand.carrying);
  hand.carrying = null;
  disable();

  const both = [left, right].map((lid, i) => {
    const hand = new Group();
    const edge = new Vector3(i === 0 ? -.327 : .327, .048, .013);
    hand.position.copy(lid.part.localToWorld(edge.clone()));
    return { hand, hold: lid.grab(hand), lid, edge, sign: i === 0 ? -1 : 1 };
  });
  tick(90, part => both.forEach(({ hand, hold, lid, edge, sign }) => {
    hand.position.copy(lid.part.parent.localToWorld(edge.clone().applyAxisAngle(new Vector3(0, 0, 1), sign * 85 * rad * part)));
    hold.update(frame);
  }));
  const hinges = both.map(({ lid }) => lid.part.parent.position.x);
  results['both freezer lids open toward the middle seam and stop at 85°'] =
    [hinges.every(x => Math.abs(x) <= .01) && both.every(({ lid }) => Math.abs(deg(lid) - 85) < .5), [deg(left), deg(right)]];
  both.forEach(({hold}) => hold.release());

  set(door, 100);
  grip.position.copy(door.part.localToWorld(new Vector3(-.55, .99, .1)));
  const main = door.grab(grip);
  const ice = area.find('refrigerator_ice_door');
  set(ice, hingeLimit(ice));
  tick(60);
  results['the inner flap folds down and stays open'] = [ice.value > .99, deg(ice)];
  main.release();
  tick(160);
  results['the main door rests against the open inner flap'] = [door.value > .02 && door.value < .80, deg(door)];
  set(ice, 0);
  tick(180);
  results['both refrigerator doors can close again'] = [door.value < .01 && ice.value < .01, [deg(door), deg(ice)]];

  return results;
});
for (const [name, [passed, detail]] of Object.entries(results)) check(name, passed, JSON.stringify(detail));
await finish();
