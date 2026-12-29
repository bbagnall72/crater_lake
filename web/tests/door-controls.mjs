// Uses the real index fingertip in both poses, and the normal screen's click path.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5293);
const page = await open('?area=roadside', 1000, 700);
await page.locator('#flat').click();
const results = await page.evaluate(async () => {
  const { PositionalAudio, Raycaster, Vector3 } = await import('/@id/three');
  const { HandLook } = await import('/src/engine/handLook.ts');
  const { STEERING } = await import('/src/truck/cab.ts');
  const { default: recording } = await import('/src/sounds/truck_horn.wav?url');
  await game.sound.load(recording);
  const { area, renderer, player } = game;
  renderer.setAnimationLoop(null);
  const controls = area.find('truck_door_controls');
  const names = ['front_left', 'front_right', 'rear_left', 'rear_right'];
  const doors = names.map((name) => area.find('truck_door_' + name));
  const [driver, passenger] = doors;
  const nubs = names.map((name) => area.find('truck_lock_nub_' + name));
  const caps = driver.part.getObjectByName('door_switches');
  const truck = driver.part.parent.parent;
  const left = driver.part.getObjectByName('side_mirror_front_left');
  const right = passenger.part.getObjectByName('side_mirror_front_right');
  const hand = player.hands[0];
  hand.wear('right');
  const buttons = Array.from({ length: 6 }, () => ({ value: 0, touched: false }));
  const source = { handedness: 'right', gamepad: { buttons } };
  const world = (x, y, z) => truck.localToWorld(new Vector3(x, y, z));
  player.placeHead(world(-0.42, 1.47, -0.40), 0);
  const run = (frames) => { for (let i = 0; i < frames; i++) game.update(1 / 72); };
  const fingerAt = (at, trigger) => {
    hand.source = source;
    buttons[0].value = trigger ? 1 : 0;
    buttons[0].touched = trigger;
    hand.hold.position.set(0, 0, 0);
    hand.hold.quaternion.identity();
    for (let i = 0; i < 25; i++) hand.bend(1 / 72);
    const offset = hand.hold.getWorldPosition(new Vector3()).sub(hand.fingertip());
    hand.hold.position.copy(hand.hold.parent.worldToLocal(at.clone().add(offset)));
  };
  const setFinger = (key, trigger) => fingerAt(controls.position(key), trigger);
  const release = () => { hand.source = null; run(1); };
  const results = {};
  run(45); // Let the player settle at the seat before positioning the hand.
  const near = (a, b, delta = 0.007) => Math.abs(a - b) < delta;
  const heights = () => names.map((name) => controls.height(name));
  results['Both front windows start down, rears up, and all doors unlocked'] =
    heights().join() === '0,0,1,1' && doors.every((door) => !door.locked);
  const vertices = caps.geometry.getAttribute('position');
  const rest = vertices.array.slice();
  const keyAt = (name) => truck.worldToLocal(controls.position(name));
  const [fl, fr, rl, rr] = names.map((name) => keyAt(name + '_open'));
  results['The window keys match the four windows from the driver’s seat'] =
    fl.x < fr.x && rl.x < rr.x && fl.z < rl.z && fr.z < rr.z;
  results['Both lock ends sit in the same sloping row, right of the mirror controls'] =
    keyAt('lock').z < keyAt('unlock').z && keyAt('unlock').z < keyAt('mirror_select_right').z &&
    keyAt('mirror_select_right').z < keyAt('mirror_select_left').z && keyAt('mirror_select_left').z < keyAt('mirror_forward').z &&
    near(keyAt('lock').y, keyAt('unlock').y, 1e-6) && near(keyAt('unlock').y, keyAt('mirror_select_left').y, 1e-6);
  for (const [index, name] of names.entries()) {
    const start = heights();
    const first = index < 2 ? 'close' : 'open';
    const second = index < 2 ? 'open' : 'close';
    const key = name + '_' + first;
    setFinger(key, index % 2 === 0);
    run(126);
    const halfway = heights();
    const tipped = rest.some((n, i) => n !== vertices.array[i]);
    const alongTruck = rest.every((n, i) => i % 3 !== 2 || near(n, vertices.array[i], 1e-6));
    const active = controls.active === key;
    release();
    run(24);
    const paused = heights()[index];
    const sprung = rest.every((n, i) => near(n, vertices.array[i], 1e-6));
    setFinger(name + '_' + second, index % 2 !== 0);
    run(140);
    const returned = heights();
    release();
    results[name + ' rocker tips along the truck axis, stops on release, and moves only its own window in both directions'] =
      tipped && alongTruck && sprung && active && near(halfway[index], 0.5) && paused === halfway[index] &&
      near(returned[index], start[index]) && start.every((n, i) => i === index || halfway[i] === n && returned[i] === n);
  }
  const press = (key, frames = 6, trigger = false) => { setFinger(key, trigger); run(frames); const active = controls.active; release(); return active === key; };
  const normals = caps.geometry.getAttribute('normal');
  const normal = new Vector3(Math.SQRT1_2, Math.SQRT1_2, 0);
  for (const way of ['up', 'down', 'forward', 'back']) {
    const key = 'mirror_' + way;
    const point = driver.part.worldToLocal(controls.position(key));
    let sample = 0;
    let nearest = Infinity;
    for (let i = 0; i < vertices.count; i++) {
      const distance = new Vector3().fromBufferAttribute(vertices, i).distanceToSquared(point);
      if (distance < nearest) [sample, nearest] = [i, distance];
    }
    const position = new Vector3().fromBufferAttribute(vertices, sample);
    const atRest = new Vector3().fromBufferAttribute(normals, sample);
    setFinger(key, false);
    run(1);
    const depth = new Vector3().fromBufferAttribute(vertices, sample).sub(position).dot(normal);
    const angle = atRest.angleTo(new Vector3().fromBufferAttribute(normals, sample));
    release();
    results[`The ${way} arrow dips 6 degrees and the knob springs back`] =
      depth < -0.0006 && near(angle, Math.PI / 30, 0.002) && rest.every((n, i) => near(n, vertices.array[i], 1e-6));
  }
  const limit = Math.PI / 15;
  const up = press('mirror_up', 100, true) && near(left.rotation.x, -limit);
  const down = press('mirror_down', 140) && near(left.rotation.x, limit);
  const forward = press('mirror_forward', 100) && near(left.rotation.y, limit);
  const back = press('mirror_back', 140, true) && near(left.rotation.y, -limit);
  results['All four mirror arrows move the driver glass and respect 12 degree limits'] = up && down && forward && back;
  const colors = caps.geometry.getAttribute('color');
  const leftColors = colors.array.slice();
  const choseRight = press('mirror_select_right', 40) && controls.selected === 'front_right';
  const rightTilt = vertices.array.slice();
  const rightColors = colors.array.slice();
  const stayedRight = press('mirror_select_right') && controls.selected === 'front_right';
  results['The same end always selects the right mirror and the rocker and its light latch on release'] =
    choseRight && stayedRight && rest.some((n, i) => n !== rightTilt[i]) &&
    rightTilt.every((n, i) => n === vertices.array[i]) &&
    leftColors.some((n, i) => n > rightColors[i]) && leftColors.some((n, i) => n < rightColors[i]) &&
    rightColors.every((n, i) => n === colors.array[i]);
  results['The selected passenger mirror alone moves'] = press('mirror_up', 28) && right.rotation.x < -0.08 && near(left.rotation.x, limit);
  results['The left end restores the driver mirror, original tilt and light'] =
    press('mirror_select_left') && controls.selected === 'front_left' &&
    rest.every((n, i) => near(n, vertices.array[i], 1e-6)) && leftColors.every((n, i) => n === colors.array[i]);

  results['Lock key locks all doors and exterior handles refuse to open'] = press('lock') && doors.every((door) => door.locked);
  for (const door of doors) door.click();
  run(70);
  results['Locked exterior clicks leave all doors shut'] = doors.every((door) => door.value === 0);
  results['Central lock makes all four pins nearly flush'] = nubs.every((nub) => near(nub.height, 0.002, 1e-5));
  results['Unlock key unlocks every door'] = press('unlock', 6, true) && doors.every((door) => !door.locked);
  run(10);
  results['All four unlocked pins stand 22 mm above the sill'] = nubs.every((nub) => near(nub.height, 0.022, 1e-5));
  for (const [i, name] of names.entries()) {
    const front = name.startsWith('front');
    const z = truck.worldToLocal(nubs[i].position()).z;
    results[name + ' pin has moved into the clear glass opening'] = front ? near(z, -0.2504, 0.002) : near(z, 0.5472, 0.002);
    if (i === 0) continue;
    player.placeHead(world(name.endsWith('left') ? -0.42 : 0.42, 1.47, front ? -0.40 : 0.50), 0);
    run(45);
    const localPress = (key, frames) => { fingerAt(controls.position(key, name), false); run(frames); release(); };
    const initial = heights();
    localPress(name + (front ? '_close' : '_open'), 126);
    const halfway = heights();
    localPress(name + (front ? '_open' : '_close'), 140);
    results[name + ' local window rocker operates only its own glass in both directions'] =
      near(halfway[i], 0.5) && near(heights()[i], initial[i]) &&
      initial.every((n, j) => i === j || n === halfway[j] && n === heights()[j]);
    localPress('lock', 10);
    const locked = doors.every((door) => door.locked);
    localPress('unlock', 10);
    results[name + ' local lock rocker locks and unlocks all four doors'] = locked && doors.every((door) => !door.locked);
  }
  player.placeHead(world(-0.42, 1.47, -0.40), 0);
  run(45);
  const putHand = (at) => hand.hold.position.copy(hand.hold.parent.worldToLocal(at.clone()));
  const upVector = world(0, 1, 0).sub(world(0, 0, 0)).normalize();
  for (const [i, nub] of nubs.entries()) {
    fingerAt(nub.position().addScaledVector(upVector, -0.011), false);
    run(12);
    release();
    const down = near(nub.height, 0.002, 1e-5) && doors.every((door, j) => door.locked === (i === j));
    hand.source = source;
    const offset = HandLook.pinchPoint(hand.look.side, hand.rest).applyQuaternion(hand.hold.getWorldQuaternion(hand.hold.quaternion.clone()));
    const at = nub.position().sub(offset);
    putHand(at);
    player.close(hand);
    putHand(at.addScaledVector(upVector, 0.022));
    run(12);
    player.open(hand);
    release();
    results[names[i] + ' pin can lock and unlock its own door by hand'] =
      down && near(nub.height, 0.022, 1e-5) && doors.every((door) => !door.locked);
  }

  press('lock');
  const latch = area.find('inner_handle_front_left');
  hand.source = source;
  hand.hold.position.copy(hand.hold.parent.worldToLocal(latch.part.getWorldPosition(new Vector3())));
  hand.grip = latch.grab(hand.hold);
  // A held handle suppresses fingertip input even if its index lands right on the other key.
  setFinger('unlock', false);
  run(1);
  results['A hand gripping the inner handle never presses the adjacent keys'] = !controls.active;
  hand.grip.release();
  hand.grip = null;
  release();
  if (!driver.locked) press('lock');
  latch.click();
  run(55);
  await Promise.resolve();
  run(60);
  results['The locked inner handle unlocks all doors and opens its own'] = driver.value > 0.9 && doors.every((door) => !door.locked);
  press('lock');
  const ajar = latch.grab(hand.hold);
  results['An inside grip can release a locked door that is already open'] = doors.every((door) => !door.locked);
  ajar.release();
  driver.moveTo(0);
  run(72);

  // Closing a hand over a key also presses it, using the same reach search as the XR squeeze.
  hand.hold.position.copy(hand.hold.parent.worldToLocal(controls.position('lock')));
  player.close(hand);
  run(3);
  results['Closing a hand near a key presses it'] = doors.every((door) => door.locked);
  player.open(hand);
  press('unlock');

  // Click the front-right close half using the same ray and click handler as a flat screen.
  const cap = controls.position('front_right_close');
  const from = cap.clone().add(new Vector3(0.20, 0.14, 0.015));
  player.mouseRay = () => new Raycaster(from, cap.clone().sub(from).normalize());
  player.click();
  run(270);
  results['A screen click closes the addressed window'] = near(controls.height('front_right'), 1) && near(controls.height('front_left'), 0);
  press('front_left_close', 260);
  press('lock');
  player.placeHead(world(-1.55, 1.62, -0.24), 0);
  run(2);
  results['A closed cab prevents the player from being locked out'] = doors.every((door) => !door.locked);

  player.placeHead(world(-0.42, 1.47, -0.40), 0);
  run(45);
  const stop = area.handStops[0];
  for (const name of names) {
    const side = name.endsWith('left') ? -1 : 1;
    const z = name.startsWith('front') ? -0.38 : 0.35;
    const reach = (y) => {
      const inside = world(side * 0.45, y, z);
      const outside = world(side * 1.05, y, z);
      return [stop(inside, outside), stop(outside, inside)];
    };
    const blocked = (y) => reach(y).every((part) => part > 0 && part < 1);
    const clear = (y) => reach(y).every((part) => part === 1);
    press(name + '_close', 260);
    const up = blocked(1.49);
    press(name + '_open', 126);
    const half = blocked(1.35) && clear(1.50);
    press(name + '_open', 140);
    results[name + ' stops a reach from either side only where glass is exposed'] = up && half && clear(1.35);
  }

  const horn = area.find('truck_horn');
  // The flat player hides XR hands. Keep the simulated hand visible while it is tracked.
  Object.defineProperty(hand.hold, 'visible', { get: () => !!hand.source, set() {} });
  const face = horn.surface();
  const front = face.clone().sub(horn.pad.parent.localToWorld(new Vector3(...STEERING.at))).normalize();
  fingerAt(face, false);
  run(1);
  const voice = horn.emitter.children.find((o) => o instanceof PositionalAudio);
  const sounding = horn.pressed && near(horn.pad.position.length(), 0.008, 1e-5);
  run(190);
  results['Parked fingertip holds an 8 mm press and a single positional sustain loop behind the grille'] =
    sounding && horn.pressed && voice?.source.loop && voice.source.loopStart > 0 &&
    voice.source.loopEnd < voice.source.buffer.duration && horn.emitter.children.length === 1 &&
    horn.emitter.position.z < -2.4 && horn.emitter.position.z > -2.6;
  release();
  results['Releasing the pad springs out and lets the recording play its tail'] =
    !horn.pressed && horn.pad.position.length() === 0 && voice?.source.loop === false;

  for (const [name, squeeze, offset] of [['palm', 0, 0.017], ['fist', 1, 0.027]]) {
    hand.source = source;
    buttons[1].value = squeeze;
    putHand(face.clone().addScaledVector(front, offset));
    if (squeeze) player.close(hand);
    run(3);
    results['Parked ' + name + ' presses the pad'] = horn.pressed;
    if (squeeze) player.open(hand);
    release();
  }
  const view = face.clone().addScaledVector(front, 0.3);
  player.mouseRay = () => new Raycaster(view, horn.surface().sub(view).normalize());
  player.click();
  run(1);
  const clicked = horn.pressed;
  run(20);
  results['A screen click sounds a short honk and releases the pad'] = clicked && !horn.pressed;
  return results;
});
for (const [name, passed] of Object.entries(results)) check(name, passed);
const road = await open('?area=lake-road', 1000, 700);
const moving = await road.evaluate(async () => {
  const { Vector3 } = await import('/@id/three');
  const { area, player, renderer } = game;
  renderer.setAnimationLoop(null);
  const pickup = area.find('pickup');
  const horn = area.find('truck_horn');
  const wheel = pickup.wheel;
  const hand = player.hands[0];
  hand.wear('right');
  hand.source = { handedness: 'right', gamepad: { buttons: [] } };
  Object.defineProperty(hand.hold, 'visible', { get: () => !!hand.source, set() {} });
  const run = (n) => { for (let i = 0; i < n; i++) game.update(1 / 72); };
  const at = (point) => hand.hold.position.copy(hand.hold.parent.worldToLocal(point));
  const rim = (a) => wheel.part.parent.localToWorld(new Vector3(0.17 * Math.cos(a), 0.17 * Math.sin(a), 0.017));
  run(2);
  at(rim(0));
  player.close(hand);
  const holding = wheel.held;
  const angle = wheel.value;
  at(rim(0.46));
  hand.grip?.update(1 / 20);
  run(2);
  const turned = wheel.value !== angle;
  const quiet = !horn.pressed;
  player.open(hand);

  const initial = pickup.group.position.z;
  let held = true;
  for (let i = 0; i < 12; i++) {
    pickup.drive(3, 1 / 72, 0);
    const headward = wheel.part.localToWorld(new Vector3(0, 0, 0.06));
    at(headward);
    run(1);
    held &&= horn.pressed;
  }
  return { rim: holding && turned && quiet, moving: held && pickup.group.position.z < initial - 0.3 };
});
check('Gripping and turning the steering rim never honks', moving.rim);
check('The horn follows the steering wheel and works while the pickup moves', moving.moving);
await finish();
