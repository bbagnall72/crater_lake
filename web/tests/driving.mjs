// The real area update with a scripted driver and the normal story playthrough.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5297);
const page = await open('?area=lake-road', 1100, 700);
await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
await page.evaluate(async () => {
  const { Object3D, Raycaster, Vector3 } = await import('/@id/three');
  const { area, player, renderer } = game;
  const { START } = await import('/src/areas/lake-road/layout.ts');
  const truck = area.find('pickup');
  const drive = area.find('drive');
  const button = area.find('truck_auto');
  renderer.setAnimationLoop(null);
  const run = (seconds, finished = () => false) => {
    for (let frame = 0; frame < seconds * 72 && !finished(); frame++) area.update(1 / 72);
  };
  const place = (x, z, heading = 0) => {
    const wasStopped = drive.stopped;
    drive.stopped = true;
    truck.gas.moveTo(0);
    truck.haltDrive();
    truck.group.position.set(x, 0, z);
    truck.heading = heading;
    run(0.5);
    drive.stopped = wasStopped;
  };
  const touch = () => {
    const hand = player.hands[0];
    const fingertip = hand.fingertip;
    hand.fingertip = () => button.position();
    run(0.1);
    hand.fingertip = fingertip;
    run(0.1);
  };
  const steer = (value) => truck.wheel.moveTo(value);
  const setGear = (value) => truck.gas.moveTo(value);
  const camera = new player.camera.constructor(66, player.camera.aspect, 0.03, 260);
  const shoot = (offset, target, heading = truck.heading) => {
    camera.position.copy(new Vector3(...offset).applyAxisAngle(new Vector3(0, 1, 0), heading).add(truck.group.position));
    camera.lookAt(new Vector3(...target).applyAxisAngle(new Vector3(0, 1, 0), heading).add(truck.group.position));
    renderer.render(area.scene, camera);
  };
  window.drivingCheck = { area, truck, drive, run, place, touch, steer, setGear, shoot, START, button, Object3D, Raycaster, Vector3 };
});
const controls = await page.evaluate(() => {
  const { area, truck, drive, run, touch, steer, setGear, button, Object3D, Vector3 } = drivingCheck;
  const initial = truck.auto && button.on;
  drive.stopped = false;
  drive.engine = true;
  truck.gas.locked = false;
  const hand = new Object3D();
  const centre = truck.wheel.part.getWorldPosition(new Vector3());
  const axis = truck.wheel.line();
  const arm = new Vector3(1, 0, 0).projectOnPlane(axis).setLength(0.17);
  hand.position.copy(centre).add(arm);
  area.scene.add(hand);
  const grip = truck.wheel.grab(hand);
  const turn = () => {
    hand.position.copy(centre).add(arm.applyAxisAngle(axis, 0.05));
    grip.update(1 / 72);
    run(1 / 72);
  };
  for (let i = 0; i < 12; i++) turn();
  const nudge = truck.auto;
  for (let i = 0; i < 6; i++) turn();
  grip.release();
  const manual = !truck.auto && !button.on;
  touch();
  const auto = truck.auto && button.on;
  truck.gas.reverse();
  run(0.4);
  const reverse = !truck.auto && truck.motion.speed < 0;
  touch();
  run(0.3);
  const backToAuto = truck.auto && button.on && !truck.reversing;
  steer(0.5);
  setGear(0);
  return { initial, nudge, manual, auto, reverse, backToAuto };
});
for (const [name, passed] of Object.entries(controls)) check(name, passed);

const turn = await page.evaluate(() => {
  const { truck, run, place, steer, setGear, touch, START } = drivingCheck;
  if (truck.auto) touch();
  place(-7.05, 1505);
  steer(0);
  run(0.6);
  setGear(0.28);
  run(14, () => truck.heading < -2.97 || truck.motion.jammed);
  setGear(0);
  run(1.4);
  const turned = Math.cos(truck.heading) < -0.98 && !truck.motion.jammed;
  const span = truck.group.position.x + 7.05;
  const turnedAt = { ...truck.motion.pose };
  setGear(1);
  run(34, () => {
    const error = Math.atan2(Math.sin(Math.PI - truck.heading), Math.cos(Math.PI - truck.heading));
    steer(0.5 + 0.6 * error - 0.025 * truck.group.position.x);
    return truck.group.position.z > START - 3 || truck.motion.jammed;
  });
  const shack = truck.group.position.z > START - 3 && !truck.motion.jammed;
  const returnedAt = { ...truck.motion.pose };
  setGear(0);
  run(1.4);
  touch();
  setGear(0.55);
  run(50, () => truck.laneFollowing || !truck.auto);
  const rejoined = truck.laneFollowing && Math.abs(truck.heading) < 0.17 && Math.abs(truck.group.position.x) < 0.56;
  return { turned, span, shack, rejoined, turnedAt, returnedAt, pose: truck.motion.pose };
});
check('manual U-turn across about 12 m', turn.turned && turn.span > 11 && turn.span < 13, JSON.stringify(turn));
check('drive back to the shack', turn.shack, JSON.stringify(turn.returnedAt));
check('AUTO turns a southbound truck and finds the ruts', turn.rejoined, JSON.stringify(turn.pose));

const road = await page.evaluate(() => {
  const { area, truck, run, place, steer, setGear, touch, Raycaster, Vector3 } = drivingCheck;
  const say = area.say;
  let bearWarnings = 0;
  area.say = function (line, ...args) {
    if (line === 'bears') bearWarnings++;
    return say.apply(this, [line, ...args]);
  };
  if (truck.auto) touch();
  place(0, 850, Math.PI);
  steer(0.5);
  run(0.6);
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 3);
  const hasRoad = (z) => {
    area.scene.updateMatrixWorld(true);
    ray.ray.origin.set(0.17, 1.5, z);
    return ray.intersectObjects(area.scene.children.filter((mesh) => mesh.visible && mesh.isMesh && mesh.renderOrder === 3)).length > 0;
  };
  const rear = Array.from({ length: 151 }, (_, d) => hasRoad(850 + d)).every(Boolean);
  setGear(1);
  let continuous = true;
  let nextProbe = 850;
  run(36, () => {
    if (truck.group.position.z > nextProbe) {
      continuous &&= hasRoad(truck.group.position.z);
      nextProbe += 4;
    }
    return truck.group.position.z > 1180 || truck.motion.jammed;
  });
  const distance = truck.group.position.z - 850;
  const goingBack = bearWarnings;
  for (let pass = 0; pass < 2; pass++) {
    place(0, 1008);
    setGear(0.5);
    run(7, () => truck.group.position.z < 998);
  }
  area.say = say;
  place(0, 930, Math.PI);
  touch();
  setGear(0.55);
  run(50, () => truck.laneFollowing || !truck.auto);
  const rejoinedForest = truck.laneFollowing && Math.abs(truck.heading) < 0.17 && Math.abs(truck.group.position.x) < 0.56;
  return { rear, continuous, distance, goingBack, bearWarnings, rejoinedForest };
});
check('150 m of road stays behind the truck and streams on the return', road.rear && road.continuous && road.distance > 330, JSON.stringify(road));
check('road commentary plays once on the way out and stays quiet on the return', road.goingBack === 0 && road.bearWarnings === 1, JSON.stringify(road));
check('AUTO can turn around within the forest shoulders', road.rejoinedForest, JSON.stringify(road));

const stuck = await page.evaluate(() => {
  const { truck, run, place, steer, setGear, touch, area, shoot } = drivingCheck;
  if (truck.auto) touch();
  place(0, 1011);
  steer(0);
  run(0.6);
  setGear(0.43);
  run(8, () => truck.motion.jammed);
  const jam = { ...truck.motion.pose };
  const immediate = truck.motion.jammed === 1 && truck.motion.speed === 0;
  run(0.8);
  const skid = truck.motion.slip && truck.motion.pose.x === jam.x && truck.motion.pose.z === jam.z;
  const dust = area.scene.getObjectByName('tyre_dust').visible;
  const dip = truck.group.rotation.x < -0.024;
  shoot([2.8, 1.95, -6.1], [0, 0.78, 0]);
  return { immediate, skid, dust, dip };
});
check('vehicle stops at the shoulder in the collision frame', stuck.immediate);
check('forward holds the pose and shows tyre slip, dust and nose dip', stuck.skid && stuck.dust && stuck.dip, JSON.stringify(stuck));
if (process.argv.includes('--pictures')) await page.screenshot({ path: 'tests/out/driving-stuck.png' });
const escape = await page.evaluate(() => {
  const { truck, run, setGear, steer, shoot } = drivingCheck;
  const jam = { ...truck.motion.pose };
  truck.gas.reverse();
  run(2.2);
  const out = !truck.motion.jammed && truck.motion.speed < 0 && truck.motion.pose.x < jam.x - 0.2;
  setGear(0);
  steer(0.5);
  run(1);
  shoot([2.8, 1.95, -6.1], [0, 0.78, 0]);
  return out;
});
check('reverse backs out along the entry arc', escape);
if (process.argv.includes('--pictures')) await page.screenshot({ path: 'tests/out/driving-backed-out.png' });
await page.close();

for (const manual of [false, true]) {
  const page = await open('?area=lake-road', 960, 600);
  const result = await page.evaluate(async (manual) => {
    const { Tester } = await import('/tests/tester.ts');
    const { default: play } = await import('/src/areas/lake-road/playthrough.ts');
    const { renderer, area } = game;
    const truck = area.find('pickup');
    const { AT_TREE, TREE } = await import('/src/areas/lake-road/layout.ts');
    const drive = area.find('drive');
    renderer.setAnimationLoop(null);
    let jammed = false;
    let peak = 0;
    if (manual) {
      area.find('truck_auto').click();
      area.onUpdate(() => {
        const { x, z } = truck.group.position;
        const centre = -0.53 * Math.max(0, Math.min(1, (17 - Math.abs(z - TREE)) / 9));
        truck.wheel.moveTo(0.5 + Math.max(-0.35, Math.min(0.35, 0.055 * (x - centre) - 0.65 * truck.heading)));
        if (!drive.stopped && drive.stopAt === AT_TREE && z < AT_TREE + 1 + drive.speed ** 2 / 6 && truck.power > 0) truck.gas.moveTo(0);
      });
    }
    area.onUpdate(() => {
      peak = Math.max(peak, drive.speed);
      jammed ||= !!truck.motion.jammed;
    });
    const tester = new Tester(game);
    try {
      await play(tester, manual);
      return { exit: tester.leftFor, arrived: game.progress.has('town.reached'), jammed, peak, mode: truck.auto };
    } catch (e) {
      return { error: e.message, pose: truck.motion.pose, jammed, peak, stopAt: drive.stopAt };
    }
  }, manual);
  check(`complete trip in ${manual ? 'manual' : 'AUTO'}`, result.exit === 'campground' && result.arrived && !result.jammed && result.peak > 6 && result.mode !== manual, JSON.stringify(result));
  await page.close();
}
await finish();
