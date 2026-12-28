// Uses the real index fingertip in both poses, and the normal screen's click path.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5293);
const page = await open('?area=roadside', 1000, 700);
const results = await page.evaluate(async () => {
  const { Raycaster, Vector3 } = await import('/@id/three');
  const { area, renderer, player } = game;
  renderer.setAnimationLoop(null);
  const controls = area.find('truck_door_controls');
  const names = ['front_left', 'front_right', 'rear_left', 'rear_right'];
  const doors = names.map((name) => area.find('truck_door_' + name));
  const [driver, passenger] = doors;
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
  const setFinger = (key, trigger) => {
    hand.source = source;
    buttons[0].value = trigger ? 1 : 0;
    buttons[0].touched = trigger;
    hand.hold.position.set(0, 0, 0);
    hand.hold.quaternion.identity();
    for (let i = 0; i < 25; i++) hand.bend(1 / 72);
    const offset = hand.hold.getWorldPosition(new Vector3()).sub(hand.fingertip());
    hand.hold.position.copy(hand.hold.parent.worldToLocal(controls.position(key).add(offset)));
  };
  const release = () => { hand.source = null; run(1); };
  const results = {};
  run(45); // Let the player settle at the seat before positioning the hand.
  const near = (a, b, delta = 0.007) => Math.abs(a - b) < delta;
  const heights = () => names.map((name) => controls.height(name));
  results['Both front windows start down, rears up, and all doors unlocked'] =
    heights().join() === '0,0,1,1' && doors.every((door) => !door.locked);
  const vertices = caps.geometry.getAttribute('position');
  const rest = vertices.array.slice();
  for (const [index, name] of names.entries()) {
    const start = heights();
    const first = index < 2 ? 'close' : 'open';
    const second = index < 2 ? 'open' : 'close';
    const key = name + '_' + first;
    setFinger(key, index % 2 === 0);
    run(126);
    const halfway = heights();
    const tipped = rest.some((n, i) => n !== vertices.array[i]);
    const active = controls.active === key;
    release();
    run(24);
    const paused = heights()[index];
    const sprung = rest.every((n, i) => near(n, vertices.array[i], 1e-6));
    setFinger(name + '_' + second, index % 2 !== 0);
    run(140);
    const returned = heights();
    release();
    results[name + ' rocker tips, stops on release, and moves only its own window in both directions'] =
      tipped && sprung && active && near(halfway[index], 0.5) && paused === halfway[index] &&
      near(returned[index], start[index]) && start.every((n, i) => i === index || halfway[i] === n && returned[i] === n);
  }
  const press = (key, frames = 6, trigger = false) => { setFinger(key, trigger); run(frames); const active = controls.active; release(); return active === key; };
  const limit = Math.PI / 15;
  const up = press('mirror_up', 100, true) && near(left.rotation.x, -limit);
  const down = press('mirror_down', 140) && near(left.rotation.x, limit);
  const forward = press('mirror_forward', 100) && near(left.rotation.y, limit);
  const back = press('mirror_back', 140, true) && near(left.rotation.y, -limit);
  results['All four mirror arrows move the driver glass and respect 12 degree limits'] = up && down && forward && back;
  results['The selector changes mirror once per held press'] = press('mirror_select', 40) && controls.selected === 'front_right';
  results['The selected passenger mirror alone moves'] = press('mirror_up', 28) && right.rotation.x < -0.08 && near(left.rotation.x, limit);
  results['The selector returns to the driver mirror'] = press('mirror_select') && controls.selected === 'front_left';

  results['Lock key locks all doors and exterior handles refuse to open'] = press('lock') && doors.every((door) => door.locked);
  for (const door of doors) door.click();
  run(70);
  results['Locked exterior clicks leave all doors shut'] = doors.every((door) => door.value === 0);
  results['Unlock key unlocks every door'] = press('unlock', 6, true) && doors.every((door) => !door.locked);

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

  return results;
});
for (const [name, passed] of Object.entries(results)) check(name, passed);
await finish();
