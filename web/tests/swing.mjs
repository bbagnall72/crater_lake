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
  const lidPoint = (degrees) => new Vector3(0, Math.sin(degrees * rad) * .62, Math.cos(degrees * rad) * .62);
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
  const thrownSpeed = bin.angularSpeed;
  tick(160);
  results['a thrown lid keeps opening past upright'] =
    [thrownSpeed > 1 && deg(bin) > 100, { thrownSpeed, ended: deg(bin) }];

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
  set(left, 100);
  tick(140);
  results['the chest lids pivot independently'] = [left.value > .99 && right.value < .01, [deg(left), deg(right)]];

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
