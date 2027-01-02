// The real area update with a scripted driver and the normal story playthrough.
import { writeFileSync } from 'node:fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5297);
const pictures = process.argv.includes('--pictures');
const inventory = process.argv.includes('--inventory');
const round4 = process.argv.includes('--round4-pictures');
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
if (pictures) await page.screenshot({ path: 'tests/out/driving-stuck.png' });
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
if (pictures) await page.screenshot({ path: 'tests/out/driving-backed-out.png' });

const route = await page.evaluate(async () => {
  const { area } = drivingCheck;
  const { CAMPGROUND_END, CAMPGROUND_ENTRANCE, CAMPGROUND_TURN, DESCENT, FORK_Z, GATE_AT, roadPoint } = await import('/src/areas/lake-road/shoreRoute.ts');
  const { groundAt } = await import('/src/areas/lake-road/layout.ts');
  const { vehicleRoad } = await import('/src/areas/lake-road/vehicleRoad.ts');
  const fits = vehicleRoad(area, [], () => true, () => []);
  const dh = (at) => roadPoint(at).y - roadPoint(at + 1).y;
  const slopes = Array.from({ length: DESCENT - 15 }, (_, at) => dh(at));
  const heights = Array.from({ length: CAMPGROUND_TURN - DESCENT + 1 }, (_, i) => roadPoint(i + DESCENT).y);
  const gap = Math.max(...Array.from({ length: CAMPGROUND_END }, (_, at) => {
    const { x, y, z } = roadPoint(at);
    return Math.abs(groundAt(x, z) + 0.012 - y);
  }));
  return {
    low: Math.min(...slopes), high: Math.max(...slopes), shore: Math.max(...heights) - Math.min(...heights), gap,
    fork: !fits({ x: -1.5, z: FORK_Z - 7, heading: 0 }) && fits(roadPoint(16)),
    gate: fits(roadPoint(GATE_AT - 6, 0, true)) && !fits(roadPoint(GATE_AT - 1, 0, true)),
    turn: fits(roadPoint(CAMPGROUND_END)) && roadPoint(CAMPGROUND_ENTRANCE).heading > roadPoint(CAMPGROUND_TURN).heading + 1,
  };
});
check('forest grades stay at 4–7% until the level shoreline', route.low >= 0.04 && route.high <= 0.07 && route.shore < 0.001 && route.gap < 0.04, JSON.stringify(route));
check('vehicle can take the right fork and campground turn; both closures block the truck', route.fork && route.gate && route.turn, JSON.stringify(route));
await page.close();

const modes = process.argv.includes('--manual-only') ? [true] : [false, true];
for (const manual of modes) {
  const page = await open(manual ? '?area=lake-road' : '?area=roadside', 960, 600);
  const profileName = process.env.DRIVE_PROFILE;
  const cdp = profileName && await page.context().newCDPSession(page);
  if (cdp) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
    await cdp.send('Performance.enable');
    await cdp.send('Profiler.start');
  }
  const result = await page.evaluate(async ({ manual, pictures, round4, inventory, profiling }) => {
    const { ArrayCamera, PerspectiveCamera, Texture, Vector2, Vector3, Vector4 } = await import('/@id/three');
    const { Tester } = await import('/tests/tester.ts');
    const { default: play } = await import('/src/areas/lake-road/playthrough.ts');
    const { renderer, player } = game;
    const spans = [], slowFrames = [], stationOverBudget = [];
    const record = (label, start) => {
      const end = performance.now();
      if (end - start >= 1) spans.push({ label, start, end });
    };
    function time(object, name, label = name) {
      const original = object[name];
      object[name] = function (...args) {
        const start = performance.now();
        try { return original.apply(this, args); }
        finally { record(label, start); }
      };
    }
    const { driveGl } = await import('/tests/driveGl.mjs');
    const gl = driveGl(renderer.getContext(), profiling ? record : undefined);
    const { CampArrival } = await import('/src/areas/lake-road/campArrival.ts');
    const prepare = CampArrival.prototype.update;
    let worstPreparation = 0;
    let preparation;
    CampArrival.prototype.update = function (at, ...rest) {
      const start = performance.now(), beforeGl = gl.time(), steps = this.timing.steps;
      prepare.call(this, at, ...rest);
      if (steps !== this.timing.steps) {
        const ms = performance.now() - start - (gl.time() - beforeGl);
        worstPreparation = Math.max(worstPreparation, ms);
        if (profiling) preparation = { at, ms, from: steps, to: this.timing.steps, phase: this.phase };
      }
    };
    if (profiling) {
      for (const name of ['render', 'initTexture', 'compile']) time(renderer, name);
      for (const name of ['load', 'handoff']) time(game, name);
      const { Area } = await import('/src/engine/area.ts');
      time(Area.prototype, 'update', 'area update');
      const prototype = Object.getPrototypeOf(game.area.physics);
      time(prototype, 'update', 'physics update');
    }
    renderer.setAnimationLoop(null);
    const tester = new Tester(game);
    tester.through.add('lake-road');
    tester.through.add('campground');
    const fade = game.fade.bind(game);
    let fades = 0;
    game.fade = (...args) => {
      if (game.area.id !== 'roadside' || game.progress.has('truck.fixed')) fades++;
      return fade(...args);
    };
    const update = game.update.bind(game);
    let worstUpdate = 0;
    let updateOver8 = 0;
    let darkFrames = 0;
    let inspect = () => {};
    let sampleUpdate = 0;
    let frame = 0;
    let locate = () => ({});
    const renderWork = {
      updates: { glMs: 0, uploadedBytes: 0, textureBytes: 0, bufferBytes: 0, links: 0 },
      stationViews: { glMs: 0, uploadedBytes: 0, textureBytes: 0, bufferBytes: 0, links: 0 },
      finishGlMs: 0,
    };
    function gpuFrame(peaks, sample) {
      peaks.glMs = Math.max(peaks.glMs, sample.time);
      peaks.textureBytes = Math.max(peaks.textureBytes, sample.textures);
      peaks.bufferBytes = Math.max(peaks.bufferBytes, sample.buffers);
      peaks.uploadedBytes = Math.max(peaks.uploadedBytes, sample.textures + sample.buffers);
      peaks.links = Math.max(peaks.links, sample.links);
    }
    game.update = (dt) => {
      const driving = game.area.id === 'lake-road' || game.area.id === 'campground' || (game.area.id === 'roadside' && game.progress.has('truck.fixed'));
      const start = performance.now();
      const areaId = game.area.id;
      preparation = undefined;
      if (driving) gl.begin();
      update(dt);
      if (!driving) return;
      const sample = gl.end();
      gpuFrame(renderWork.updates, sample);
      if (game.darkness > 0) darkFrames++;
      const ms = performance.now() - start - sample.time;
      if (profiling) record(`${game.area.id} game update`, start);
      worstUpdate = Math.max(worstUpdate, ms);
      frame++;
      if (ms > 8) updateOver8++;
      if (profiling && (ms > 8 || preparation?.ms >= 4)) {
        slowFrames.push({ frame, areaId, start, end: performance.now(), ms, gl: sample, preparation, ...locate() });
      }
      sampleUpdate = Math.max(sampleUpdate, ms);
      inspect();
    };
    if (!manual) {
      const { default: repair } = await import('/src/areas/roadside/playthrough.ts');
      try { await repair(tester); }
      catch (e) { return { error: `Roadside: ${e.message}` }; }
    }
    const { area } = game;
    const truck = area.find('pickup');
    const { AT_TREE, START, TREE } = await import('/src/areas/lake-road/layout.ts');
    const { BEND_ONE_END, CAMP_GATE, campPoint, CAMPGROUND_END, CAMPGROUND_ENTRANCE, CAMPGROUND_TURN, FORK_Z, GATE_AT, inCampLot, roadPoint, shorePosition, STRAIGHT_END } = await import('/src/areas/lake-road/shoreRoute.ts');
    const { LOT_EXIT } = await import('/src/areas/campground/parking.ts');
    locate = () => {
      const { x, z } = truck.group.position;
      return { x, z, at: shorePosition(x, z, false)?.at ?? FORK_Z - z };
    };
    const stream = area.find('shore_stream');
    const { angle } = await import('/src/truck/driving.ts');
    const drive = area.find('drive');
    const radio = area.find('truck_radio');
    renderer.setAnimationLoop(null);
    const size = renderer.getSize(new Vector2());
    renderer.setSize(32, 20, false);
    let jammed = false;
    let peak = 0;
    if (manual) {
      area.find('truck_auto').click();
      area.onUpdate(() => {
        const { x, z } = truck.group.position;
        const centre = -0.53 * Math.max(0, Math.min(1, (17 - Math.abs(z - TREE)) / 9));
        const lane = shorePosition(x, z, false);
        if (lane && lane.at > -10) {
          const ahead = roadPoint(lane.at + Math.max(5, drive.speed * 0.85));
          const target = Math.atan2(x - ahead.x, z - ahead.z);
          truck.wheel.moveTo(0.5 + Math.max(-0.48, Math.min(0.48, 1.15 * angle(target - truck.heading))));
        } else {
          truck.wheel.moveTo(0.5 + Math.max(-0.35, Math.min(0.35, 0.055 * (x - centre) + 0.65 * angle(-truck.heading))));
        }
        if (!drive.stopped && drive.stopAt !== AT_TREE && truck.power > 0) {
          const at = lane?.at ?? FORK_Z - z;
          truck.gas.moveTo(inCampLot(x, z) ? 0 : (at > -18 && at < 31) || (at > CAMPGROUND_TURN - 19 && at < BEND_ONE_END + 6 || at > STRAIGHT_END - 7) ? 0.52 : 1);
        }
        if (!drive.stopped && drive.stopAt === AT_TREE && z < AT_TREE + 1 + drive.speed ** 2 / 6 && truck.power > 0) truck.gas.moveTo(0);
      });
    }
    const camera = new PerspectiveCamera(70, player.camera.aspect, 0.04, 260);
    const eyes = [new PerspectiveCamera(89, 1.15, 0.04, 260), new PerspectiveCamera(89, 1.15, 0.04, 260)];
    const stereo = new ArrayCamera(eyes);
    for (const [i, eye] of eyes.entries()) eye.viewport = new Vector4(16 * i, 0, 16, 20);
    const across = new Vector3();
    const views = [];
    const round4Views = [
      [238, 'round4-forest', 0.035, 0.060, 57],
      [800, 'round4-lake', 0.32, 0.015, 60],
      [STRAIGHT_END - 24, 'round4-campground', -0.04, 0.045, 61],
    ];
    const samples = [
      [-5, 'lookout', 0, 0.14, 45], [236, 'descent', 0, 0.04, 65], [706, 'shore', 1.42, 0.06, 60],
      [800, 'lakeside', 0.2, 0.08, 62], [STRAIGHT_END - 24, 'campground', -0.24, 0.05, 61], [CAMPGROUND_TURN, 'gate', 0, 0, 57], [CAMPGROUND_ENTRANCE - 22, 'round5-straight', 0, 0.045, 63], [CAMP_GATE - 10, 'round5-gate', 0, 0.025, 63], [CAMPGROUND_END - 0.16, 'round5-parked', 0, 0, 72],
    ];
    let next = Math.ceil((FORK_Z - START) / 10) * 10;
    const rows = [];
    const stereoRow = (at, label, scene, heading) => {
      const row = { at, label, update: sampleUpdate, draws: 0, triangles: 0 };
      for (let direction = 0; direction < 4; direction++) measure(direction * Math.PI / 2, row, scene, heading);
      gl.begin();
      renderer.getContext().finish();
      renderWork.finishGlMs = Math.max(renderWork.finishGlMs, gl.end().time);
      sampleUpdate = 0;
      rows.push(row);
    };
    const cost = { draws: 0, drawsAt: 0, triangles: 0, trianglesAt: 0, geometries: 0, textures: 0 };
    let radioKeptPlaying = true;
    let noEarlyArrival = true;
    let backpack;
    let cabStock;
    let bedCargo;
    const lines = [];
    let passedLookout = 0;
    const say = area.say.bind(area);
    area.say = (line, ...args) => {
      if (['downhill', 'shore', 'camp_turn'].includes(line)) lines.push(line);
      if (line === 'lookout_pass') passedLookout++;
      return say(line, ...args);
    };
    const measure = (turn, row, scene, heading) => {
      stereo.rotation.y = heading + turn;
      stereo.updateMatrixWorld();
      across.setFromMatrixColumn(stereo.matrixWorld, 0);
      for (const [i, eye] of eyes.entries()) {
        eye.position.copy(stereo.position).addScaledVector(across, (i - 0.5) * 0.064);
        eye.quaternion.copy(stereo.quaternion);
        eye.updateMatrixWorld();
      }
      gl.begin();
      renderer.render(scene, stereo);
      const sample = gl.end();
      gpuFrame(renderWork.stationViews, sample);
      if (profiling && (sample.textures + sample.buffers > 512 * 1024 || sample.links > 1)) {
        stationOverBudget.push({ at: row.at, label: row.label, turn, ...sample });
      }
      const { render: { calls, triangles }, memory } = renderer.info;
      row.draws = Math.max(row.draws, calls);
      row.triangles = Math.max(row.triangles, triangles);
      if (calls > cost.draws) {
        cost.draws = calls;
        cost.drawsAt = row.at;
      }
      if (triangles > cost.triangles) {
        cost.triangles = triangles;
        cost.trianglesAt = row.at;
      }
      cost.geometries = Math.max(cost.geometries, memory.geometries);
      cost.textures = Math.max(cost.textures, memory.textures);
    };
    inspect = () => {
      if (game.area !== area) return;
      const { x, z } = truck.group.position;
      const lane = shorePosition(x, z, false);
      const at = lane?.at ?? FORK_Z - z;
      if (at >= next && next <= CAMPGROUND_END) {
        stereo.position.copy(player.head());
        stereoRow(next, '', area.scene, truck.heading);
        next += 10;
      }
      if (manual || !lane) return;
      if (round4 && round4Views.length && lane.at >= round4Views[0][0]) {
        const [, name, turn, tilt, fov] = round4Views.shift();
        renderer.setSize(size.x, size.y, false);
        camera.position.copy(player.head());
        camera.rotation.set(-tilt, truck.heading + turn, 0, 'YXZ');
        camera.fov = fov;
        camera.updateProjectionMatrix();
        renderer.render(area.scene, camera);
        views.push([name, renderer.domElement.toDataURL('image/png')]);
        renderer.setSize(32, 20, false);
        camera.fov = 70;
        camera.updateProjectionMatrix();
        gl.begin();
        renderer.getContext().finish();
        renderWork.finishGlMs = Math.max(renderWork.finishGlMs, gl.end().time);
      }
      if (pictures && samples.length && lane.at >= samples[0][0]) {
        const [, name, turn, tilt, wide] = samples.shift();
        renderer.setSize(size.x, size.y, false);
        camera.position.copy(player.head());
        if (name === 'shore') camera.position.set(roadPoint(lane.at, -5.3).x, truck.group.position.y + 1.45, roadPoint(lane.at, -5.3).z);
        if (name === 'gate') {
          const p = roadPoint(GATE_AT - 11, 0, true), target = roadPoint(GATE_AT, 0, true);
          camera.position.set(p.x, p.y + 1.6, p.z);
          camera.lookAt(target.x, target.y + 1.1, target.z);
        }
        camera.fov = wide;
        camera.updateProjectionMatrix();
        if (name !== 'gate') camera.rotation.set(-tilt, truck.heading + turn, 0, 'YXZ');
        renderer.render(area.scene, camera);
        views.push([name, renderer.domElement.toDataURL('image/png')]);
        renderer.setSize(32, 20, false);
        camera.fov = 70;
        camera.updateProjectionMatrix();
        gl.begin();
        renderer.getContext().finish();
        renderWork.finishGlMs = Math.max(renderWork.finishGlMs, gl.end().time);
      }
    };
    area.onUpdate(() => {
      peak = Math.max(peak, drive.speed);
      jammed ||= !!truck.motion.jammed;
      if (manual) return;
      const lane = shorePosition(truck.group.position.x, truck.group.position.z, false);
      if (!lane) return;
      if (!backpack && lane.at >= CAMPGROUND_ENTRANCE - 40 && drive.engine && !drive.stopped) {
        const packed = area.prop({ name: 'arrival_pack_test', at: player.head().toArray(), box: [0.05, 0.07, 0.05], color: 0x85764d });
        game.sack.stow(packed, true);
        backpack = [...game.progress.sack];
        cabStock = area.physics.props.filter((prop) => ['camcorder', 'gum'].includes(prop.tag) && game.things.onTruck(prop));
        bedCargo = area.prop({ name: 'arrival_bed_test', tag: 'arrival_bed_test', at: area.truck.localToWorld(new Vector3(0, 0.06, -0.3)).toArray(), box: [0.15, 0.1, 0.14], color: 0x547980 });
        bedCargo.taken = true;
        const held = area.prop({ name: 'arrival_test', at: player.head().toArray(), box: [0.07, 0.04, 0.05], color: 0x807362 });
        player.give(held);
      }
      if (lane.at >= 0 && lane.at < CAMPGROUND_END - 0.1) {
        radioKeptPlaying &&= radio.powered && drive.engine;
        noEarlyArrival &&= area === game.area && !game.progress.has('town.reached') && game.darkness === 0;
      }

    });
    try {
      await play(tester, manual);
      const lightAfterExit = game.area.truck.parent.children.some((o) => o.isPointLight && o.intensity > 0);
      stereo.position.copy(player.head());
      stereoRow(Math.round(CAMPGROUND_END), 'Parking bay, on foot', game.area.scene, truck.heading);
      for (const point of LOT_EXIT) await tester.walkTo(...point);
      stereo.position.copy(player.head());
      stereoRow(Math.round(CAMPGROUND_END) + 12, 'Camp reveal, on foot', game.area.scene, Math.PI / 2);
      const profile = profiling ? { spans, slowFrames, stationOverBudget } : undefined;
      if (pictures && !manual) {
        renderer.setSize(size.x, size.y, false);
        camera.position.copy(player.head());
        camera.lookAt(12, 1.35, 10);
        camera.fov = 72;
        camera.updateProjectionMatrix();
        const caption = game.subtitles.visible;
        game.subtitles.visible = false;
        renderer.render(game.area.scene, camera);
        game.subtitles.visible = caption;
        views.push(['round5-reveal', renderer.domElement.toDataURL('image/png')]);
        renderer.setSize(32, 20, false);
      }
      const park = truck.group.position.clone();
      const poseKept = game.area.truck.parent.position.distanceTo(campPoint(park)) < 0.01;
      const parkedInLot = inCampLot(truck.group.position.x, truck.group.position.z);
      const doorOpen = game.area.find('truck_door_front_left').value > 0.5;
      const standard = roadPoint(CAMPGROUND_END);
      const parkDistance = Math.hypot(truck.group.position.x - standard.x, truck.group.position.z - standard.z);
      const contents = manual || {
        backpack: backpack.every((item) => game.progress.sack.includes(item)) &&
          game.progress.sack.some((item) => game.progress.looseIn(item)?.label === 'Arrival pack test'),
        held: player.held.some((prop) => prop.made?.label === 'Arrival test'),
        bed: game.area.physics.props.filter((prop) => prop.tag === bedCargo.tag && game.things.onTruck(prop)).length === 1,
        cab: cabStock.length === 2 && cabStock.every(({ tag }) => game.area.physics.props.filter((prop) => prop.tag === tag && game.things.onTruck(prop)).length === 1),
      };
      if (pictures && !manual) {
        renderer.setSize(size.x, size.y, false);
        renderer.render(game.area.scene, player.camera);
        views.push(['parked', renderer.domElement.toDataURL('image/png')]);
      }
      let assets;
      if (inventory && !manual) {
        const { shaderTextures } = await import('/src/engine/shaders.ts');
        const { PICTURES } = await import('/src/nature/pictures.ts');
        const shared = new Set(Object.values(PICTURES));
        const geometries = new Set(), buffers = new Set(), materials = new Set(), textures = new Set();
        let triangles = 0, meshes = 0;
        const count = (attribute) => { if (attribute) buffers.add((attribute.data ?? attribute).array.buffer); };
        game.area.scene.traverse((object) => {
          if (!object.isMesh) return;
          const { geometry, material } = object;
          meshes++;
          triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3 * (object.isInstancedMesh ? object.count : 1);
          if (!geometries.has(geometry)) {
            geometries.add(geometry);
            count(geometry.index);
            for (const attribute of Object.values(geometry.attributes)) count(attribute);
          }
          count(object.instanceMatrix);
          count(object.instanceColor);
          for (const paint of Array.isArray(material) ? material : [material]) materials.add(paint);
        });
        for (const material of materials) {
          for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
          for (const texture of shaderTextures(material)) textures.add(texture);
        }
        const images = Array.from(textures, (texture) => {
          const { image } = texture;
          return { name: image?.currentSrc?.split('/').at(-1) ?? image?.constructor.name, w: image?.width, h: image?.height, shared: shared.has(texture) };
        });
        const { world } = game.area.physics;
        assets = { meshes, triangles, geometryBytes: Array.from(buffers).reduce((sum, buffer) => sum + buffer.byteLength, 0),
          geometries: geometries.size, materials: materials.size, textures: images.length,
          rgbaBytes: images.reduce((sum, { w, h }) => sum + (w && h ? w * h * 4 : 0), 0),
          bodies: world.bodies.len(), colliders: world.colliders.len(), images };
      }
      const driveTiming = { worstPreparation, worstUpdate, updateOver8, ...renderWork };
      await tester.run(9);
      const lightExpired = game.area.truck.parent.children.every((o) => !o.isPointLight || o.intensity === 0);
      return { exit: game.area.id, fades, darkFrames, poseKept, parkedInLot, doorOpen, parkDistance, lightAfterExit, lightExpired, driveTiming,
        campTiming: area.find('camp_stream'), arrived: game.progress.has('town.reached'), jammed, peak, mode: truck.auto,
        cost, radioKeptPlaying, noEarlyArrival, lines, passedLookout, night: drive.night, stream, contents, views, rows, profile, assets,
        straightBudget: rows.filter(({ at }) => at >= BEND_ONE_END && at <= STRAIGHT_END).reduce(
          (max, row) => ({ draws: Math.max(max.draws, row.draws), triangles: Math.max(max.triangles, row.triangles) }), { draws: 0, triangles: 0 }),
        route: !manual && Array.from({ length: 81 }, (_, i) => {
          const at = CAMPGROUND_TURN + (CAMPGROUND_END - CAMPGROUND_TURN) * i / 80;
          const { x, z } = roadPoint(at);
          const local = campPoint(new Vector3(x, 0, z));
          return [at, local.x, local.z];
        }) };
    } catch (e) {
      return { error: e.message, pose: truck.motion.pose, jammed, peak, stopAt: drive.stopAt };
    }
  }, { manual, pictures, round4, inventory, profiling: !!cdp });
  const { views, rows, route, profile: timing, ...summary } = result;
  if (cdp) {
    const metrics = (await cdp.send('Performance.getMetrics')).metrics;
    const { profile } = await cdp.send('Profiler.stop');
    const { renderer } = (await cdp.send('Runtime.evaluate', {
      expression: '({ renderer: game.renderer.getContext().getParameter(game.renderer.getContext().getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL) })',
      returnByValue: true,
    })).result.value;
    const stem = `tests/out/drive-${profileName}-${manual ? 'manual' : 'auto'}`;
    writeFileSync(`${stem}.cpuprofile`, JSON.stringify(profile));
    writeFileSync(`${stem}.json`, JSON.stringify({ timing, metrics, renderer, summary }, null, 2));
  }
  if (rows) writeFileSync(`tests/out/round5-${manual ? 'manual' : 'auto'}.json`, JSON.stringify({ rows, route, ...summary }, null, 2));
  for (const [name, image] of views ?? []) writeFileSync(`tests/out/${name.startsWith('round4-') || name.startsWith('round5-') ? name : `shore-${name}`}.png`, Buffer.from(image.split(',')[1], 'base64'));
  check(`complete trip in ${manual ? 'manual' : 'AUTO'}`, result.exit === 'campground' && result.arrived && !result.jammed && result.peak > 6 && result.mode !== manual, JSON.stringify(summary));
  check('park, switch off, and step directly into the same lot', result.parkedInLot && result.poseKept && result.doorOpen && result.fades === 0 && result.darkFrames === 0 && (manual ? result.parkDistance > 1 : result.parkDistance < 0.15), JSON.stringify(summary));
  check('cab light stays on after stepping out and goes out on its own', result.lightAfterExit && result.lightExpired);
  if (result.assets) writeFileSync('tests/out/camp-arrival-inventory.json', JSON.stringify(result.assets, null, 2));
  if (result.campTiming) console.log(`campground build and drive update timing (${manual ? 'manual' : 'AUTO'}, desktop browser) ${JSON.stringify({ ...result.campTiming, ...result.driveTiming })}`);
  const { draws, drawsAt, triangles, trianglesAt, geometries, textures } = result.cost ?? {};
  check('two-eye road and scenery rendering budgets', draws <= 250 && triangles <= 220_000,
    `${draws} draws at ${drawsAt} m, ${triangles} triangles at ${trianglesAt} m, ${geometries} geometries and ${textures} textures peak`);
  if (!manual) {
    check('backpack, hand, glove box, console and bed cargo transfer without duplicates', Object.values(result.contents ?? {}).length === 4 && Object.values(result.contents).every(Boolean), JSON.stringify(result.contents));
    check('radio stays on through a continuous sunset drive to the campground', result.radioKeptPlaying && result.noEarlyArrival && result.night === 1);
    check('Wally speaks at the descent, shore and campground once each', result.lines?.join(',') === 'downhill,shore,camp_turn');
    check('the fisherman calls out once when driving past the lookout', result.passedLookout === 1);
    check('all 45 shore pieces built in slices', result.stream?.built === 45, JSON.stringify(result.stream));
  }
  check('S straight stereo budgets', result.straightBudget?.draws < 90 && result.straightBudget?.triangles < 60_000, JSON.stringify(result.straightBudget));
  // JS limits exclude time inside GL. GL timings are reported, with separate budgets
  // for bytes submitted and programs linked in a measured update or station render.
  check('campground preparation CPU slices under 4 ms', result.driveTiming?.worstPreparation < 4, JSON.stringify({ ...result.campTiming, worstPreparation: result.driveTiming?.worstPreparation }));
  check('whole drive update CPU at most 8 ms', result.driveTiming?.worstUpdate <= 8, JSON.stringify(result.driveTiming));
  check('at most 512 KiB uploaded per measured frame', result.driveTiming && Math.max(result.driveTiming.updates.uploadedBytes, result.driveTiming.stationViews.uploadedBytes) <= 512 * 1024, JSON.stringify(result.driveTiming));
  check('at most one program linked per measured frame', result.driveTiming && Math.max(result.driveTiming.updates.links, result.driveTiming.stationViews.links) <= 1, JSON.stringify(result.driveTiming));
  await page.close();
}
await finish();
