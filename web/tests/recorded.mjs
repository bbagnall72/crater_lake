// Plays what Brian's hands did in the headset on 2026-12-31 again: the wrench and the spark plug, walking into the truck,
// and on 2027-01-01 the branch over the rock.
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5281);

function recording(name) {
  const day = '../play-logs/2027-01-01/';
  const folder = day + fs.readdirSync(day).find((entry) => entry.startsWith(name));
  const rows = [];
  for (const part of fs.readdirSync(folder).sort()) {
    const [header, ...lines] = gunzipSync(fs.readFileSync(`${folder}/${part}`)).toString().trim().split('\n').map((line) => JSON.parse(line));
    const at = Object.fromEntries(header.columns.map((column, i) => [column, i]));
    for (const row of lines.filter(Array.isArray)) {
      const pose = (what) => ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw'].map((axis) => row[at[`${what}.${axis}`]]);
      rows.push({
        time: row[at.sessionSeconds], head: pose('head'), rig: pose('rig'), left: pose('left.controller'), right: pose('right.controller'),
        bar: pose('right.held'), grip: row[at['right.grip']], stick: [row[at['left.stickX']], row[at['left.stickY']]],
      });
    }
  }
  return rows;
}

async function ready(area = 'roadside') {
  const page = await open(`?emulate&area=${area}`, 480, 300);
  await page.click('#vr');
  await page.waitForFunction(() => game.renderer.xr.isPresenting && game.player.hands.every((hand) => hand.source));
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const { rig } = game.player;
    const [Vector3, Quaternion, Matrix4] = [rig.position.constructor, rig.quaternion.constructor, rig.matrix.constructor];
    // Without drawing, the game runs as smoothly as on the headset.
    const { renderer } = game;
    renderer.render = (_scene, camera) => renderer.xr.updateCamera(camera);
    const one = new Vector3(1, 1, 1);
    window.matrix = ([x, y, z, qx, qy, qz, qw]) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion(qx, qy, qz, qw), one);
    window.place = (device, pose, rigPose, offset) => {
      const local = matrix(rigPose).invert().multiply(matrix(pose));
      if (offset) local.multiply(offset);
      const [at, turn] = [new Vector3(), new Quaternion()];
      local.decompose(at, turn, new Vector3());
      device.position.set(at.x, at.y, at.z);
      device.quaternion.set(turn.x, turn.y, turn.z, turn.w);
    };
    window.gripOf = (side) => game.renderer.xr.getControllerGrip(game.player.hands.findIndex((hand) => hand.source.handedness === side));
    // The simulated controller is placed by its pointer, the recording has its grip.
    window.offsetOf = (side) => {
      const device = xrDevice.controllers[side];
      const grip = gripOf(side).matrix.clone();
      const at = new Matrix4().compose(new Vector3(device.position.x, device.position.y, device.position.z),
        new Quaternion(device.quaternion.x, device.quaternion.y, device.quaternion.z, device.quaternion.w), one);
      return grip.invert().multiply(at);
    };
  });
  return page;
}

async function wrench() {
  const page = await ready();
  const rows = recording('054543').filter(({ time }) => time > 3.5 && time < 34);
  const seen = await page.evaluate(async (rows) => {
    const { player, area, sack, progress } = game;
    const thread = area.find('plug_thread');
    const plug = area.find('old_plug');
    const { right } = xrDevice.controllers;
    const offset = offsetOf('right');
    const hood = area.find('hood');
    hood.locked = false;
    hood.moveTo(1);
    const put = (row) => {
      player.rig.position.set(...row.rig.slice(0, 3));
      player.rig.quaternion.set(...row.rig.slice(3));
      place(right, row.right, row.rig, offset);
      place(xrDevice, row.head, row.rig);
      right.updateButtonValue('squeeze', row.grip ?? 0);
    };
    put(rows[0]);
    await new Promise((done) => setTimeout(done, 900));
    const hand = player.hands.find((hand) => !hand.left);
    progress.putInSack('wrench');
    const wrench = sack.take('wrench', hand.hold);
    hand.carrying = area.physics.carry(wrench, hand.hold, true, hand.pinched(wrench));
    const out = { drift: 0, log: [], alone: 0 };
    let [tool, held, last] = [null, true, thread.in];
    const started = area.time - rows[0].time;
    for (let i = 0; i < rows.length;) {
      const time = area.time - started;
      while (i < rows.length && rows[i].time <= time) i++;
      const row = rows[Math.min(i, rows.length - 1)];
      put(row);
      // In the recording the wrench jumped onto the plug here, 13 cm away, and the hand stopped. What follows is the stroke from there.
      if (time > 6.9 && !thread.tool && !out.near) { out.near = true; out.tooFar = !thread.tool; thread.magnet = 1; }
      if (thread.tool) thread.magnet = 0.06;
      await new Promise((done) => requestAnimationFrame(done));
      const grip = gripOf('right').getWorldPosition(player.rig.position.clone());
      out.drift = Math.max(out.drift, i > 20 && i < rows.length ? grip.distanceTo(grip.clone().set(...row.right.slice(0, 3))) : 0);
      const say = (what) => out.log.push([what, +time.toFixed(2), +thread.in.toFixed(2)]);
      if (thread.tool !== tool) { tool = thread.tool; say(tool ? 'on' : 'off'); }
      if (wrench.held !== held) { held = wrench.held; say(held ? 'wrench taken' : 'wrench dropped'); }
      if (thread.in !== last && !thread.out && !hand.grip && !thread.tool) out.alone += Math.abs(thread.in - last);
      if (thread.out && last > 0) say('plug out');
      last = thread.in;
      if (plug.held && !out.plug) { out.plug = time; say('plug in hand'); }
    }
    out.height = plug.mesh.position.y;
    return out;
  }, rows);
  console.log(JSON.stringify(seen));
  const when = (what) => seen.log.find(([name]) => name === what)?.[1];
  check('The replayed hand is where it was', seen.drift < 0.06, String(seen.drift));
  check('The wrench stays in the hand until it is close', when('on') > 6.89);
  check('The wrench comes off by pulling, while it is still held', when('off') > 14 && when('off') < 20.4);
  check('The plug never turns by itself', seen.alone === 0, String(seen.alone));
  await page.close();
}

async function truck() {
  const page = await ready();
  const rows = recording('054643').filter(({ time }) => time < 3.6);
  const seen = await page.evaluate(async (rows) => {
    const { player, area } = game;
    const door = area.find('truck_door_front_left');
    const seats = area.find('truck_seats');
    door.moveTo(1);
    const { left } = xrDevice.controllers;
    const first = rows[0].rig;
    place(xrDevice, rows[0].head, first);
    await new Promise((done) => setTimeout(done, 1200));
    player.rig.position.set(...first.slice(0, 3));
    player.rig.quaternion.set(...first.slice(3));
    const started = area.time;
    for (let i = 0; i < rows.length;) {
      const time = area.time - started;
      while (i < rows.length && rows[i].time <= time) i++;
      const row = rows[Math.min(i, rows.length - 1)];
      place(xrDevice, row.head, row.rig);
      left.updateAxes('thumbstick', ...row.stick);
      await new Promise((done) => requestAnimationFrame(done));
      if (seats.side) return { time, side: seats.side };
    }
    return { time: null, at: player.head().toArray(), door: door.value };
  }, rows);
  console.log(JSON.stringify(seen));
  check('Walking at the open door at a slant sits down at once', seen.side === -1 && seen.time < 2.2);
  await page.close();
}

async function lever() {
  const page = await ready('lake-road');
  const rows = recording('192542').filter(({ time }) => time > 9 && time < 27);
  const seen = await page.evaluate(async (rows) => {
    const { player, area } = game;
    const spot = area.find('lever_spot');
    const branch = area.physics.props.find((p) => p.id === 'branch_3' || p.name === 'branch_3');
    const { right } = xrDevice.controllers;
    const pickup = area.find('pickup');
    pickup.riding = false;
    player.ride(null);
    const rock = area.physics.props.find((p) => p.id === 'rock_2' || p.name === 'rock_2');
    const pivot = area.find('pivot');
    area.physics.moveTo(rock, pivot.position ? pivot.position() : rock.mesh.position);
    spot.done = false;
    const put = (row) => {
      player.rig.position.set(...row.rig.slice(0, 3));
      player.rig.quaternion.set(...row.rig.slice(3));
      place(right, row.right, row.rig, window.off);
      place(xrDevice, row.head, row.rig);
      right.updateButtonValue('squeeze', 1);
    };
    window.off = offsetOf('right');
    put(rows[0]);
    await new Promise((done) => setTimeout(done, 900));
    const hand = player.hands.find((hand) => !hand.left);
    const V = player.rig.position.constructor, Q = player.rig.quaternion.constructor;
    const at = rows[0].bar;
    area.physics.moveTo(branch, new V(...at.slice(0, 3)), new Q(...at.slice(3)));
    hand.carrying = area.physics.carry(branch, hand.hold, false);
    const out = { in: [], adrift: 0, held: true, done: null };
    const started = area.time - rows[0].time;
    let was = false, since = null;
    for (let i = 0; i < rows.length;) {
      const time = area.time - started;
      while (i < rows.length && rows[i].time <= time) i++;
      put(rows[Math.min(i, rows.length - 1)]);
      await new Promise((done) => requestAnimationFrame(done));
      if (!!spot.tool !== was) { was = !!spot.tool; if (was) out.in.push(+time.toFixed(2)); }
      since = branch.lever === 'returning' ? since ?? time : null;
      if (since !== null) out.adrift = Math.max(out.adrift, time - since);
      if (spot.done) { out.done = +time.toFixed(2); break; }
      out.held &&= branch.held;
    }
    return out;
  }, rows);
  console.log(JSON.stringify(seen));
  check('The branch goes in at the angle it is held', seen.in.length > 0);
  check('Pulled out again, it is back in the hand at once', seen.adrift < 0.6, String(seen.adrift));
  check('It never falls out of the hand', seen.held);
  check('The push that did nothing in the recording lifts the trunk', seen.done !== null && seen.done < 20, String(seen.done));
  await page.close();
}

await Promise.all([wrench(), truck(), lever()]);
await finish();
