// Opens the page in Meta's simulated Quest 3 and checks entering VR, walking, turning, grabbing and leaving.
import fs from 'fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5261);
const page = await open('?emulate&area=test-room', 640, 360);
await page.click('#vr');
await page.waitForFunction('game.renderer.xr.isPresenting', null, { timeout: 30000 });
await page.waitForTimeout(1500);
check('VR draws through the same kind of layer as the headset', await page.evaluate('window.questLayers > 0 && !window.questErrors'));
check('Normal VR requests 72 Hz and native resolution', await page.evaluate('window.questRequestedRate === 72 && window.questScale === 1'));

const result = await page.evaluate(async () => {
  const { player, area: room } = game;
  const { left, right } = xrDevice.controllers;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const out = {};
  const prop = room.find('crate.low');
  const before = prop.mesh.position.clone();
  right.position.set(before.x - player.rig.position.x, before.y, before.z - player.rig.position.z);
  await wait(400);
  right.updateButtonValue('squeeze', 1);
  await wait(400);
  out.held = prop.held;
  right.position.y += 0.4;
  await wait(400);
  out.lifted = prop.mesh.getWorldPosition(before.clone()).y - before.y;
  right.updateButtonValue('squeeze', 0);
  await wait(1500);
  out.dropped = !prop.held && Math.abs(prop.mesh.position.y - before.y) < 0.01;
  out.landedAt = prop.mesh.position.y - before.y;
  // One stroke with the wrench: grab it, bring its tip near the bolt, turn the wrist, and pull away.
  const V = prop.mesh.position.constructor;
  const { physics } = room;
  const wrench = room.find('wrench');
  const bolt = room.find('bolt');
  player.placeAt(new V(-0.2, 0, 2.9), 180);
  await wait(300);
  const hold = player.hands.find((h) => !h.left).hold;
  const bring = async (point, to) => { // moves the controller so that a point that moves along with it arrives somewhere
    for (let i = 0; i < 16; i++) {
      const step = player.rig.worldToLocal(to.clone()).sub(player.rig.worldToLocal(point()));
      step.clampLength(0, 0.3); // faster, and what it holds slips out
      right.position.set(right.position.x + step.x, right.position.y + step.y, right.position.z + step.z);
      await wait(120);
      if (step.length() < 0.004 || bolt.tool) break;
    }
  };
  const inWorld = () => hold.getWorldPosition(new V());
  await bring(inWorld, wrench.mesh.position.clone().add(new V(0, 0.03, 0)));
  right.updateButtonValue('squeeze', 1);
  await wait(300);
  out.gotWrench = wrench.held;
  await bring(inWorld, inWorld().add(new V(0, 0.15, 0)));
  await bring(() => wrench.mesh.localToWorld(wrench.tip.clone()), bolt.position().add(new V(0, 0.04, 0)));
  await wait(200);
  out.fitted = bolt.tool === wrench;
  const was = bolt.in;
  const twist = new hold.quaternion.constructor().setFromAxisAngle(new V(0, 1, 0), 0.1);
  const wrist = new hold.quaternion.constructor().copy(right.quaternion);
  for (let i = 0; i < 15; i++) {
    wrist.premultiply(twist);
    right.quaternion.set(wrist.x, wrist.y, wrist.z, wrist.w);
    await wait(60);
  }
  out.boltTurned = was - bolt.in;
  right.position.y += 0.25;
  await wait(300);
  out.cameOff = !bolt.tool && wrench.held;
  // The hands: two of them, whose fingers follow the buttons.
  const looks = () => player.hands.map((h) => h.look);
  const curl = (look) => look.fingers[1][2].bone.quaternion.clone();
  out.twoHands = looks().every((l) => l?.fingers.length === 4) && looks()[0].side !== looks()[1].side && !player.flatHand.hold.visible;
  const leftLook = looks().find((l) => l.side === 'left');
  const open = curl(leftLook);
  left.updateButtonValue('squeeze', 0.5);
  await wait(400);
  const half = open.angleTo(curl(leftLook));
  left.updateButtonValue('squeeze', 1);
  await wait(400);
  out.fingers = [half, open.angleTo(curl(leftLook))];
  left.updateButtonValue('squeeze', 0);
  // Over the shoulder into the backpack, open the backpack there, and take the wrench out again.
  const { sack, progress } = game;
  for (const other of ['torch', 'picnic_photo', 'flashlight']) progress.putInSack(other);
  const shoulder = () => player.head().add(new V(0.15, -0.15, 0.2).applyQuaternion(new hold.quaternion.constructor().setFromAxisAngle(new V(0, 1, 0), facing())));
  const facing = () => { const d = player.camera.getWorldDirection(new V()); return Math.atan2(-d.x, -d.z); };
  await bring(inWorld, shoulder());
  await wait(200);
  right.updateButtonValue('squeeze', 0);
  await wait(300);
  out.packed = progress.sack.includes('wrench') && !room.physics.props.includes(wrench);
  right.updateButtonValue('squeeze', 1);
  await wait(200);
  right.updateButtonValue('squeeze', 0);
  await wait(300);
  out.packOpen = sack.open && sack.cells.length;
  window.packPicture = game.renderer.xr.getSession().__proj.picture();
  await bring(inWorld, sack.cells.find((c) => c.key === 'wrench').holder.getWorldPosition(new V()));
  await wait(200);
  right.updateButtonValue('squeeze', 1);
  await wait(300);
  const { carrying } = player.hands.find((h) => !h.left);
  out.unpacked = carrying?.prop.item === 'wrench' && !sack.open && !progress.sack.includes('wrench');
  right.updateButtonValue('squeeze', 0);
  await wait(200);
  // Something loose that is no story item comes out again too, and can be seen.
  sack.stow(prop);
  await bring(inWorld, shoulder());
  right.updateButtonValue('squeeze', 1);
  await wait(200);
  right.updateButtonValue('squeeze', 0);
  await wait(300);
  await bring(inWorld, sack.cells.find((c) => c.key.startsWith('loose')).holder.getWorldPosition(new V()));
  await wait(200);
  right.updateButtonValue('squeeze', 1);
  await wait(300);
  let top = prop.mesh;
  while (top.parent) top = top.parent;
  out.looseBack = prop.held && prop.mesh.visible && top === room.scene;
  right.updateButtonValue('squeeze', 0);
  await wait(200);
  player.placeAt(new V(0, 0, 0.2), 0);
  await wait(200);
  const z = player.rig.position.z;
  left.updateAxes('thumbstick', 0, -1);
  await wait(500);
  left.updateAxes('thumbstick', 0, 0);
  await wait(200);
  out.walked = z - player.rig.position.z;
  right.updateAxes('thumbstick', 1, 0);
  await wait(500);
  right.updateAxes('thumbstick', 0, 0);
  out.turned = player.rig.rotation.y;
  await wait(200);
  xrDevice.position.x += 0.24;
  xrDevice.position.z -= 0.17;
  xrDevice.quaternion.set(0, Math.sin(0.47 / 2), 0, Math.cos(0.47 / 2));
  await wait(300);
  const beforeReset = player.feet();
  const beforeFacing = facing();
  xrDevice.recenter();
  await wait(300);
  out.keptPlace = beforeReset.distanceTo(player.feet());
  out.keptFacing = Math.abs(beforeFacing - facing());
  left.updateButtonValue('y-button', 1);
  await wait(200);
  left.updateButtonValue('y-button', 0);
  await wait(200);
  out.menu = game.menu?.selectables.length;
  const fps = game.menu?.selectables.find((s) => s.name === 'fps');
  out.fpsOption = !!fps;
  const saver = game.menu?.selectables.find((s) => s.name === 'battery_saver');
  const initial = game.renderer.xr.getFoveation();
  saver?.action();
  const on = game.renderer.xr.getFoveation();
  game.menu?.selectables.find((s) => s.name === 'battery_saver')?.action();
  out.saver = initial === 0.6 && on === 1 && game.renderer.xr.getFoveation() === 0.6;
  fps?.action();
  let fpsDraws = 0;
  const meter = player.camera.getObjectByName('frame_rate');
  meter.onAfterRender = () => { fpsDraws++; };
  await wait(750);
  out.fpsVisible = meter.visible && fpsDraws > 0 && document.getElementById('frame-rate').hidden;
  meter.onAfterRender = () => {};
  game.menu.selectables.find((s) => s.name === 'fps')?.action();
  // Point the right hand at the button that starts the area again.
  const row = game.menu.selectables.find((s) => s.name === 'restart').object;
  const to = row.getWorldPosition(player.head());
  const hand = player.rig.worldToLocal(player.head().lerp(to, 0.3));
  const aim = new player.camera.constructor();
  aim.position.copy(hand);
  aim.up.set(0, 1, 0);
  aim.lookAt(player.rig.worldToLocal(to.clone())); // a camera looks along -z, like a hand
  right.position.copy(hand);
  right.quaternion.copy(aim.quaternion);
  await wait(500);
  out.pointed = player.hands.find((h) => !h.left).target?.name;
  right.updateButtonValue('trigger', 1);
  await wait(200);
  right.updateButtonValue('trigger', 0);
  await wait(2500);
  out.restarted = game.area !== room && !game.menu;
  // Words always hang in front of what is behind them.
  const wordsAt = () => -game.toasts.position.z * game.messages.scale.x;
  game.toast('Near or far, this can be read with both eyes', 60);
  player.placeAt(new V(0, 0, 0), 0);
  await wait(3500);
  out.wordsFar = wordsAt();
  game.area.block({ box: [3, 4, 0.2], at: [0, 1.6, -0.8] });
  await wait(700);
  out.wordsNear = wordsAt();
  return out;
});
check('grip picks up a prop', result.held && result.lifted > 0.3, JSON.stringify(result));
check('letting go drops it back on the bench', result.dropped);
check('the wrench snaps onto a bolt, turns it with the wrist, and comes off when pulled away', result.gotWrench && result.fitted && result.boltTurned > 0.15 && result.boltTurned < 0.3 && result.cameOff);
check('letting go behind the shoulder stows, gripping there opens the backpack, and things come out of it', result.packed && result.packOpen === 4 && result.unpacked);
check('a loose thing from the backpack can be seen in the hand', result.looseBack);
check('there are two hands and no third, and the fingers close as far as the grip is pressed', result.twoHands && result.fingers[0] > 0.3 && result.fingers[1] > result.fingers[0] + 0.3, JSON.stringify(result.fingers));
check('messages come nearer than the wall behind them', result.wordsFar > 1 && result.wordsNear < 0.7 && result.wordsNear > 0.3, JSON.stringify([result.wordsFar, result.wordsNear]));
check('left stick walks forward', result.walked > 0.3);
check('right stick turns 30 degrees, once', Math.abs(result.turned + Math.PI / 6) < 0.02);
check('reset on foot keeps the same place and heading', result.keptPlace < 0.01 && result.keptFacing < 0.01, JSON.stringify([result.keptPlace, result.keptFacing]));
check('the FPS checkbox draws the view-fixed number in VR', result.fpsOption && result.fpsVisible);
check('Battery saver starts off and switches headset foveation', result.saver);
check('Y opens the menu, and pointing at a line and pressing the trigger chooses it', result.menu === 26 && result.fpsOption && result.pointed === 'restart' && result.restarted);
const pack = await page.evaluate('window.packPicture');
fs.writeFileSync('tests/out/vr-pack.png', Buffer.from(pack.split(',')[1], 'base64'));
const picture = await page.evaluate('game.renderer.xr.getSession().__proj.picture()');
fs.writeFileSync('tests/out/vr.png', Buffer.from(picture.split(',')[1], 'base64'));
await page.evaluate('game.toggleMenu(); game.menu.selectables.find((s) => s.name === "quit").action()');
await page.waitForTimeout(500);
check('"Quit the game" in the menu leaves VR and brings the page back', (await page.textContent('#vr')) === 'Enter VR', await page.textContent('#note'));
await page.evaluate(async () => { (await import('/src/engine/settings.ts')).settings.set({ batterySaver: true }); });
await page.click('#vr');
await page.waitForTimeout(1500);
check('Battery saver starts the session at 85% XR scale', await page.evaluate('window.questScale === 0.85'));
check('VR can be entered a second time', await page.evaluate('game.renderer.xr.isPresenting'));
await page.evaluate(() => {
  const works = game.update;
  game.update = function (dt) {
    if (game.renderer.xr.isPresenting) throw new Error('broken on purpose');
    works.call(this, dt);
  };
});
await page.waitForFunction('!game.renderer.xr.isPresenting', null, { timeout: 40000 });
await page.waitForTimeout(300);
check('a lasting error closes VR and is shown on the page', /broken on purpose/.test(await page.textContent('#log')));
await page.close();

const cab = await open('?emulate&area=lake-road', 640, 360);
await cab.evaluate(() => {
  xrDevice.position.set(0.44, 1.21, -0.33);
  xrDevice.quaternion.set(0, Math.sin(-0.72 / 2), 0, Math.cos(-0.72 / 2));
});
await cab.click('#vr');
await cab.waitForFunction('game.renderer.xr.isPresenting', null, { timeout: 30000 });
const seat = await cab.evaluate(async () => {
  const { HEAD } = await import('/src/areas/lake-road/truck.ts');
  const truck = game.area.find('pickup');
  const V = truck.group.position.constructor;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  function offset() {
    const [left, right] = game.renderer.xr.getCamera().cameras;
    const eyes = new V().setFromMatrixPosition(left.matrixWorld).lerp(new V().setFromMatrixPosition(right.matrixWorld), 0.5);
    const ahead = new V(0, 0, -1).transformDirection(left.matrixWorld);
    return [eyes.distanceTo(truck.group.localToWorld(new V(...HEAD))), Math.abs(Math.atan2(-ahead.x, -ahead.z) - truck.heading)];
  }
  await wait(1000);
  const entry = offset();
  game.area.find('drive').stopped = false;
  game.area.find('drive').engine = true;
  truck.gas.locked = false;
  truck.gas.moveTo(1);
  xrDevice.position.x += 0.28;
  xrDevice.position.z += 0.21;
  xrDevice.quaternion.set(0, Math.sin(0.59 / 2), 0, Math.cos(0.59 / 2));
  await wait(350);
  const before = offset();
  xrDevice.recenter();
  await wait(400);
  return { entry, before, reset: offset(), speed: game.area.find('drive').speed };
});
check('entering VR in the cab centers the eyes and faces forward', seat.entry.every((n) => n < 0.01), JSON.stringify(seat.entry));
check('reset while driving returns to the moving seat and faces forward', seat.before.every((n) => n > 0.2) && seat.reset.every((n) => n < 0.01) && seat.speed > 0.5, JSON.stringify(seat));
await cab.close();

const silent = await open('?emulate&area=test-room', 640, 360);
await silent.evaluate('XRSession.prototype.requestAnimationFrame = () => 1');
await silent.click('#vr');
await silent.waitForFunction('/simple mode/.test(document.getElementById("vr").textContent)', null, { timeout: 25000 }).catch(() => {});
check('no picture at all closes VR and says so', /No picture arrived/.test(await silent.textContent('#note')));
await silent.close();

const flat = await open('?area=test-room', 1100, 700);
await flat.screenshot({ path: 'tests/out/page.png' });
await flat.click('#flat');
await flat.keyboard.down('KeyW'); // north
await flat.waitForTimeout(400);
await flat.keyboard.up('KeyW');
check('W walks on a normal screen', await flat.evaluate('game.player.rig.position.z < 0'));
await flat.screenshot({ path: 'tests/out/flat.png' });

await finish(/broken on purpose/);
