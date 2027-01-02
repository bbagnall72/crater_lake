// Drive and use the front doors with real emulated Quest controller input.
import { writeFileSync } from 'node:fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5307);
const pictures = process.argv.includes('--pictures');
const cases = [
  { name: 'during the tree talk', z: -13, side: -1, gear: 1, auto: true, engine: true, during: true },
  { name: 'after the tree talk', z: -13, side: -1, gear: 1, auto: true, engine: false, point: true },
  { name: '15 m early', z: 2, side: 1, gear: 0, auto: true, engine: true, open: true, point: true },
  { name: 'at an angle', z: -10, x: -0.25, turn: 0.52, side: -1, gear: -0.42, auto: false, engine: false },
  { name: 'jammed in the dirt', z: 8, x: -2.8, turn: 0.27, side: 1, gear: 0.6, auto: false, engine: true, jam: true, point: true },
  { name: 'on the curved descent', station: 233, side: -1, gear: 0, auto: true, engine: true, point: true },
  { name: 'along the shore', station: 947, side: 1, gear: 0, auto: false, engine: true },
  { name: 'on the open road', z: 64, side: 1, gear: -0.42, auto: false, engine: false },
];

for (const [index, scenario] of cases.entries()) {
  const page = await open('?emulate&area=lake-road', 800, 500);
  try {
    await page.locator('#vr').click({ force: true, timeout: 90000 });
    await page.waitForFunction('game.renderer.xr.isPresenting', null, { timeout: 30000 });
    const result = await page.evaluate(async ({ scenario, last, picture }) => {
      const { Quaternion, Vector3 } = await import('/@id/three');
      const { Tester } = await import('/tests/tester.ts');
      const { VrStart } = await import('/src/engine/vrStart.ts');
      const { AT_TREE, AT_LAKE, groundAt } = await import('/src/areas/lake-road/layout.ts');
      const { inCampLot, roadPoint } = await import('/src/areas/lake-road/shoreRoute.ts');
      const { groundBeside } = await import('/src/truck/doorWalk.ts');
      const { renderer, player, area } = game;
      const { left, right } = xrDevice.controllers;
      const up = new Vector3(0, 1, 0);
      const truck = area.find('pickup');
      const drive = area.find('drive');
      const name = scenario.side < 0 ? 'front_left' : 'front_right';
      const seat = scenario.side < 0 ? 'driver' : 'passenger';
      const door = area.find(`truck_door_${name}`);
      const hand = () => player.hands.find((h) => h.source?.handedness === 'right');
      const fail = (message) => {
        throw new Error(`${message} (road z ${truck.group.position.z.toFixed(2)}, door ${door.value.toFixed(2)}, locked ${door.locked}, gear ${truck.gas.value.toFixed(2)}, speed ${drive.speed.toFixed(2)}, target ${hand()?.target?.name ?? '-'})`);
      };
      let talking = false;
      let heardTree = false;
      const say = area.say.bind(area);
      area.say = async (line, ...args) => {
        if (line !== 'tree') return say(line, ...args);
        heardTree = talking = true;
        await say(line, ...args);
        talking = false;
      };

      // Keep the XR frame and real input sources, but skip drawing between input samples.
      const frame = VrStart.prototype.frame;
      const runFrame = await new Promise((resolve) => {
        VrStart.prototype.frame = function (work, seconds) {
          VrStart.prototype.frame = frame;
          resolve(frame.bind(this));
          frame.call(this, work, seconds);
        };
      });
      let ticks = 0;
      let skip = true;
      let takePicture;
      renderer.setAnimationLoop(() => runFrame(() => {
        renderer.xr.updateCamera(player.camera);
        for (let i = 0; i < 4; i++) {
          if (skip && ticks % 20 === 19) game.dialogue.skip();
          game.update(1 / 72);
          ticks++;
        }
        if (takePicture) {
          renderer.render(area.scene, player.camera);
          const projection = renderer.xr.getSession().__proj;
          takePicture(projection?.picture());
          takePicture = undefined;
          area.rooms.restore();
        }
      }, 4 / 72));
      const wait = async (condition, seconds = 4, message = 'Timed out') => {
        const end = ticks + seconds * 72;
        const deadline = performance.now() + 30000;
        while (!condition() && ticks < end && performance.now() < deadline) await new Promise((resolve) => requestAnimationFrame(resolve));
        if (!condition()) fail(message);
      };
      const run = (seconds) => {
        const end = ticks + seconds * 72;
        return wait(() => ticks >= end, seconds + 1);
      };
      const tap = async () => {
        right.updateButtonValue('trigger', 1);
        await run(0.09);
        right.updateButtonValue('trigger', 0);
        await run(0.12);
      };
      const world = (x, y, z) => truck.group.localToWorld(new Vector3(x, y, z));
      const aim = async (from, at, label) => {
        const local = player.rig.worldToLocal(from.clone());
        const direction = player.rig.worldToLocal(at.clone()).sub(local).normalize();
        const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), direction);
        right.position.set(...local.toArray());
        right.quaternion.set(...q.toArray());
        await wait(() => hand()?.target?.label === label && hand().label.visible, 3, `Missing ${label}`);
      };
      const turnTo = (angle) => {
        const q = new Quaternion().setFromAxisAngle(up, angle - player.rig.rotation.y);
        xrDevice.quaternion.set(...q.toArray());
      };
      const walk = async (entering) => {
        const toward = truck.heading + scenario.side * (entering ? 1 : -1) * Math.PI / 2;
        turnTo(toward);
        await run(0.12);
        // Brian's recording of 2027-01-01: getting out is a flick of about a tenth of a second, with either stick.
        const stick = !entering && scenario.side > 0 ? right : left;
        stick.updateAxes('thumbstick', 0, -1);
        if (!entering) {
          await run(0.1);
          stick.updateAxes('thumbstick', 0, 0);
        }
        await wait(() => truck.riding === entering, 3, 'Walking through the door did not change seats');
        left.updateAxes('thumbstick', 0, 0);
        await run(0.7);
      };
      const pointOut = async () => {
        turnTo(truck.heading - scenario.side * Math.PI / 2);
        const across = picture === 'prompt' ? 0.76 : 0.48;
        await aim(world(scenario.side * across, 1.46, -0.55), world(scenario.side * 1.35, 1.46, -0.55), 'Get out');
        const image = picture === 'prompt' ? await new Promise((resolve) => { takePicture = resolve; }) : null;
        await tap();
        await wait(() => !truck.riding, 3, 'Get out trigger did not unseat the player');
        await run(0.7);
        return image;
      };
      const openInside = async () => {
        const target = area.find(`open_inner_${name}`).object.getWorldPosition(new Vector3());
        const from = world(scenario.side * 0.41, 1.36, -0.56);
        await aim(from, target, 'Open door');
        await tap();
        await wait(() => door.value > 0.65, 3, 'Trigger did not swing the door open');
      };

      await wait(() => !!hand()?.source, 4, 'No emulated controller');
      await run(0.2);
      const pose = scenario.station === undefined ? { x: scenario.x ?? 0, z: scenario.z, heading: scenario.turn ?? 0 } : roadPoint(scenario.station);
      truck.group.position.set(pose.x, groundAt(pose.x, pose.z), pose.z);
      truck.group.rotation.y = truck.heading = pose.heading;
      truck.setAuto(scenario.auto);
      truck.sit();
      drive.stopped = false;
      drive.engine = scenario.engine;
      if (scenario.open) door.moveTo(1);
      truck.gas.moveTo(scenario.gear);
      skip = !scenario.during;
      if (scenario.station !== undefined) await wait(() => groundBeside(area, truck.group, scenario.side, 1.95, -0.35), 4, 'Road floor did not stream in');
      if (scenario.jam) await wait(() => !!truck.motion.jammed && drive.speed === 0, 8, 'Truck did not jam against the shoulder');
      else if (scenario.during) await wait(() => talking && game.dialogue.busy, 3, 'Tree talk did not start');
      else if (scenario.z === AT_TREE) await wait(() => heardTree && !talking, 10, 'Tree talk did not finish');
      else await run(0.3);
      const stopped = truck.group.position.clone().setY(0);
      if (!scenario.open) await openInside();
      else await wait(() => door.value > 0.65, 2, 'Staged door did not open');
      await wait(() => truck.parked && truck.gas.value === 0, 1, 'The open door did not put the lever in Stop');
      if (truck.group.position.clone().setY(0).distanceTo(stopped) > 0.03) fail('Truck moved with a door open');

      let image;
      if (scenario.point) image = await pointOut();
      else await walk(false);
      const feet = player.feet();
      const local = truck.group.worldToLocal(feet.clone());
      if (local.x * scenario.side < 1.25 || Math.abs(feet.y - groundAt(feet.x, feet.z)) > 0.17) fail(`Feet missed free ground: ${feet.toArray()}`);
      if (scenario.during && !(talking && game.dialogue.busy)) fail('Tree talk did not continue during exit');
      if (picture === 'ground') image = await new Promise((resolve) => { takePicture = resolve; });
      skip = true;

      if (scenario.point) {
        const from = feet.clone().add(new Vector3(0, 1.33, 0));
        await aim(from, world(scenario.side * 0.44, 1.08, -0.39), 'Get in');
        await tap();
        await wait(() => truck.riding, 3, 'Get in trigger did not seat the player');
        await run(0.7);
      } else await walk(true);
      await wait(() => !truck.gas.locked && door.value === 0, 4, 'Driving did not become available on return');

      if (last) {
        // Drive from the open-road stop to the blockage, solve the physical puzzle, then drive on to the campground.
        truck.setAuto(true);
        drive.engine = true;
        truck.key.setPosition(0.5);
        truck.gas.moveTo(1);
        await wait(() => truck.group.position.z < AT_TREE + 0.05 && drive.speed === 0, 18, 'Did not reach the fallen tree');
        await openInside();
        await walk(false);
        renderer.setAnimationLoop(null);
        await renderer.xr.getSession().end();
        const t = new Tester(game);
        t.through.add('campground');
        await t.walkTo(1.7, -16.3);
        await t.hold('rock');
        await t.walkTo(-2.6, -17.6);
        await t.fill('rock', 'pivot');
        await t.walkTo(-5, -18);
        await t.hold('branch_3');
        await t.walkTo(-6.2, -18.4);
        await t.backEnd('branch_3', 'stump_lever');
        await t.walkTo(-3, -18.1);
        await t.pry('branch', 'lever_spot');
        await t.until('tree clear', () => drive.stopAt === AT_LAKE, 45);
        await t.walkTo(1.5, -16);
        await t.walkTo(1.95, AT_TREE - 0.35);
        await t.select(`sit_${seat}`);
        await t.until('lever available', () => truck.riding && !truck.gas.locked, 4);
        await t.move('gas', 1);
        // The longer route and the campground speed limit put the drive over 210 simulated seconds.
        await t.until('parked in the campground lot', () => inCampLot(truck.group.position.x, truck.group.position.z) && drive.speed === 0, 230);
        await t.crank('ignition_key', 0);
        await t.flag('town.reached', 3);
        player.camera.rotation.y = truck.heading - scenario.side * Math.PI / 2;
        await t.select(`open_inner_${name}`);
        const parkedDoor = game.area.find(`truck_door_${name}`);
        await t.until('door opens in the lot', () => parkedDoor.value > 0.65, 3);
        await t.stick(0, -1, 0.65);
        await t.until('arrival at the campground', () => game.area.id === 'campground' && game.darkness === 0, 4);
      }
      return { image, finished: last };
    }, { scenario, last: index === cases.length - 1, picture: pictures && ['ground', 'prompt'][index] });
    check(`Quest exit and re-entry ${scenario.name}`, true);
    if (result.finished) check('Finish the tree puzzle and drive to the campground', true);
    if (result.image) writeFileSync(`tests/out/exit-${index === 0 ? 'ground' : 'prompt'}.png`, Buffer.from(result.image.split(',')[1], 'base64'));
  } catch (error) {
    check(`Quest exit and re-entry ${scenario.name}`, false, error.message);
  } finally {
    await page.close();
  }
}

await finish();
