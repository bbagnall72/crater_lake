import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5308);
const pictures = process.argv.includes('--pictures');
const page = await open('?area=lake-road', 960, 600);
await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
await page.evaluate(async () => {
  const { Tester } = await import('/tests/tester.ts');
  const { Vector3, PerspectiveCamera } = await import('/@id/three');
  const { FORK_Z, GATE_AT, roadPoint } = await import('/src/areas/lake-road/shoreRoute.ts');
  const { area, player, renderer } = game;
  renderer.setAnimationLoop(null);
  const t = new Tester(game);
  const truck = area.find('pickup');
  const drive = area.find('drive');
  const lamps = truck.group.getObjectByName('headlight_lenses');
  const indicator = truck.group.getObjectByName('headlight_indicator');
  const knob = area.find('headlight_switch');
  const camera = new PerspectiveCamera(59, player.camera.aspect, 0.04, 260);
  const place = ({ x, z, heading }) => {
    truck.gas.setPosition(0);
    truck.haltDrive();
    truck.place({ x, z, heading }, 1, 0);
    truck.sit();
  };
  const shoot = (at, target, fov = 59) => {
    camera.position.copy(at);
    camera.lookAt(target);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    renderer.render(area.scene, camera);
  };
  window.lookoutTest = { t, truck, drive, lamps, indicator, knob, area, player, renderer, Vector3, place, shoot, FORK_Z, GATE_AT, roadPoint };
  await t.quiet();
});

const lights = await page.evaluate(async () => {
  const { t, area, truck, drive, lamps, indicator, knob } = lookoutTest;
  const sound = area.sound.play.bind(area.sound);
  let clicks = 0;
  area.sound.play = (name, emitter, ...args) => {
    if (name === 'click' && emitter === knob.part) clicks++;
    return sound(name, emitter, ...args);
  };
  truck.key.setPosition(0.5);
  await t.run(0.1);
  const day = !lamps.visible && !indicator.visible && clicks === 0;
  await t.crank('headlight_switch', 1);
  const on = lamps.visible && indicator.visible;
  knob.click();
  await t.run(0.5);
  const off = !lamps.visible && !indicator.visible;
  knob.click();
  await t.run(0.5);
  drive.evening = 0.62;
  await t.run(0.2);
  const dusk = !lamps.visible;
  const beforeDark = clicks;
  drive.evening = 0.64;
  await t.run(0.5);
  const dark = lamps.visible && indicator.visible && clicks === beforeDark + 1;
  truck.key.setPosition(0);
  await t.run(0.1);
  const keyOff = !lamps.visible && !indicator.visible;
  knob.click();
  await t.run(0.5);
  const unpowered = !lamps.visible;
  knob.setPosition(0.5);
  truck.key.setPosition(0.5);
  area.sound.play = sound;
  return { day, on, off, dusk, dark, keyOff, unpowered };
});
for (const [name, passed] of Object.entries(lights)) check(`headlights ${name}`, passed);

if (pictures) {
  await page.evaluate(async () => {
    const { t, drive, place, shoot, player, Vector3, roadPoint, GATE_AT } = lookoutTest;
    const park = roadPoint(GATE_AT - 19, 0, true);
    const gate = roadPoint(GATE_AT, 0, true);
    place(park);
    drive.evening = drive.night = 1;
    await t.run(3);
    shoot(player.head(), new Vector3(gate.x, gate.y + 1.13, gate.z));
  });
  await page.screenshot({ path: 'tests/out/round4-gate.png' });
}

const lookout = await page.evaluate(async () => {
  const { t, area, truck, drive, place, player, Vector3, FORK_Z, roadPoint } = lookoutTest;
  const lines = [];
  const say = area.say.bind(area);
  area.say = (line, ...args) => {
    if (line.startsWith('lookout_')) lines.push(line);
    return say(line, ...args);
  };
  drive.evening = 0.85;
  drive.night = 0;
  const stop = { ...roadPoint(0), x: 1.5, z: FORK_Z + 1 };
  place(stop);
  await t.quiet();
  const update = () => { game.update(1 / 72); };
  place(roadPoint(80));
  await t.quiet();
  place(stop);
  await t.quiet();
  const returned = lines.includes('lookout_return');
  const horn = area.find('truck_horn');
  const pad = area.handles.find((handle) => handle.meshes.includes(horn.pad));
  for (let i = 0; i < 2; i++) {
    pad.click();
    await t.quiet();
    await t.run(0.3);
  }
  const honk = lines.filter((line) => line === 'lookout_horn').length === 1;

  drive.engine = true;
  await t.pullOpen('inner_handle_front_left', 'truck_door_front_left');
  await t.select('get_out_driver');
  const runningExit = drive.engine && !truck.riding && !player.seat;
  await t.select('sit_driver');
  truck.key.setPosition(0);
  update();
  await t.until('door closes after getting back in', () => truck.driver.value === 0, 5);
  await t.pullOpen('inner_handle_front_left', 'truck_door_front_left');
  await t.select('get_out_driver');
  const stoppedExit = !drive.engine && !truck.riding && !player.seat;

  await t.walkTo(-5.9, FORK_Z - 2.8);
  const before = player.feet();
  for (let i = 0; i < 72; i++) {
    player.shift(new Vector3(-0.033, 0, 0));
    update();
  }
  const after = player.feet();
  const rail = after.x > -7.45 && after.x < before.x - 0.4 && Math.abs(after.y - before.y) < 0.28;
  await t.walkTo(-4.5, FORK_Z - 2.8);
  player.placeHead(player.head(), 14);
  return { returned, honk, runningExit, stoppedExit, rail };
});
for (const [name, passed] of Object.entries(lookout)) check(`lookout ${name}`, passed);

if (pictures) {
  await page.evaluate(() => {
    const { area, shoot, Vector3 } = lookoutTest;
    const man = area.find('local').group;
    const target = man.position.clone().add(new Vector3(0, 0.87, 0));
    const front = new Vector3(0, 0, 3.8).applyQuaternion(man.quaternion);
    shoot(target.clone().add(front), target, 31);
  });
  await page.screenshot({ path: 'tests/out/round4-lookout-front.png' });
}

const dialogue = await page.evaluate(async () => {
  const { t, area, roadPoint, Vector3 } = lookoutTest;
  const lines = [];
  const say = area.say.bind(area);
  area.say = (line, ...args) => { lines.push(line); return say(line, ...args); };
  await t.select('local.talk');
  const choices = game.menu?.selectables.length === 6;
  for (const answer of [0, 1, 2, 4]) {
    await t.choose(answer);
    await t.quiet();
    if (answer === 1) {
      await t.choose(1);
      await t.quiet();
    }
  }
  const answers = ['wave', 'sky', 'straight', 'lake', 'time'].every((line) => lines.includes(`lookout_${line}`));
  await t.choose(3);
  const directions = lines.includes('lookout_directions');
  for (let i = 0; i < 45; i++) area.update(1 / 72);
  const man = area.find('local').group;
  const wrist = man.getObjectByName('handR').getWorldPosition(new Vector3());
  const shoulder = man.getObjectByName('shoulderR').getWorldPosition(new Vector3());
  const fork = roadPoint(27);
  const rightFork = new Vector3(fork.x - wrist.x, 0, fork.z - wrist.z).normalize();
  const arm = wrist.sub(shoulder).setY(0);
  const pointsRight = arm.length() > 0.4 && arm.normalize().dot(rightFork) > 0.92;
  return { choices, answers, directions, pointsRight };
});
for (const [name, passed] of Object.entries(dialogue)) check(`lookout ${name}`, passed);

if (pictures) {
  await page.evaluate(async () => {
    const { area, player, shoot, Vector3 } = lookoutTest;
    game.subtitles.visible = false;
    const man = area.find('local').group.position;
    const at = man.clone().add(new Vector3(1.7, player.head().y - man.y, 3.0));
    const target = man.clone().add(new Vector3(0.48, 1.07, -0.25));
    shoot(at, target, 45);
  });
  await page.screenshot({ path: 'tests/out/round4-pointing.png' });
}
await page.evaluate(async () => {
  const { t } = lookoutTest;
  await t.quiet();
  await t.choose(5);
  await t.until('the conversation ends', () => !game.menu);
});
const views = await page.evaluate(async () => {
  const { t, area, player, renderer, Vector3, shoot, FORK_Z } = lookoutTest;
  area.find('lake').clear();
  renderer.setSize(320, 200, false);
  const spots = [[-4.5, -2.8], [-6.6, -4], [-5.8, -7], [-1.6, -7.2], [-2, -11.8], [-4.6, -12]];
  const results = [];
  for (const [x, z] of spots) {
    // Go around the right end of the barrier before crossing to the far side.
    if (x === -2) {
      await t.walkTo(-0.22, FORK_Z - 7);
      await t.walkTo(-0.22, FORK_Z - 11.8);
    }
    await t.walkTo(x, FORK_Z + z);
    const head = player.head();
    let draws = 0, triangles = 0;
    for (let bearing = 0; bearing < 24; bearing++) {
      const yaw = bearing * Math.PI / 12;
      const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const forward = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      for (const side of [-0.032, 0.032]) {
        const eye = head.clone().addScaledVector(right, side);
        shoot(eye, eye.clone().add(forward), 70);
        draws = Math.max(draws, renderer.info.render.calls);
        triangles = Math.max(triangles, renderer.info.render.triangles);
      }
    }
    results.push({ x, z, draws, triangles });
  }
  return results;
});
for (const { x, z, draws, triangles } of views) {
  check(`lookout at ${x}, fork ${z} m stays within budget (${draws} draws, ${triangles} triangles per eye)`, draws <= 150 && triangles <= 350_000);
}
await finish();
