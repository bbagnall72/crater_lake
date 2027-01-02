// Follow the actual drive in both modes and check sightlines from the cab.
import { writeFileSync } from 'node:fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5348);
for (const manual of process.argv.includes('--auto-only') ? [false] : [false, true]) {
  const page = await open('?area=lake-road', 640, 400);
  const result = await page.evaluate(async (manual) => {
    const { PerspectiveCamera, MeshBasicMaterial, BackSide, Raycaster, Vector3 } = await import('/@id/three');
    const { Tester } = await import('/tests/tester.ts');
    const { default: play } = await import('/src/areas/lake-road/playthrough.ts');
    const { angle } = await import('/src/truck/driving.ts');
    const { AT_TREE, TREE } = await import('/src/areas/lake-road/layout.ts');
    const { BEND_ONE_END, CAMP_REVEAL, CANYON_START, SHORE_END, SHORE_HIDDEN, TURN_END, CAMPGROUND_END, CAMPGROUND_ENTRANCE, CAMPGROUND_TURN,
      DESCENT, FORK_Z, GATE_AT, GATE_END, inCampLot, roadPoint, shorePosition } = await import('/src/areas/lake-road/shoreRoute.ts');
    const { canyonWalls } = await import('/src/areas/lake-road/canyon.ts');
    const { area, player, renderer } = game;
    const sky = area.scene.children.find((object) => object.userData.roadSky);
    const skyPaint = sky.material;
    const skyMarker = new MeshBasicMaterial({ color: 0xff00ff, side: BackSide, depthWrite: false, fog: false });
    const directions = [0, 1, 2, 3, 4, 5, 6, 7];
    const truck = area.find('pickup'), drive = area.find('drive');
    renderer.setAnimationLoop(null);
    renderer.setSize(128, 80, false);
    const t = new Tester(game);
    t.through.add('campground');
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
          const slow = at > -18 && at < 31 || Math.abs(at - CAMPGROUND_TURN) < 28 || at > CAMPGROUND_ENTRANCE - 70;
          truck.gas.moveTo(inCampLot(x, z) ? 0 : slow ? 0.52 : 1);
        }
        if (!drive.stopped && drive.stopAt === AT_TREE && z < AT_TREE + 1 + drive.speed ** 2 / 6 && truck.power > 0) truck.gas.moveTo(0);
      });
    }
    const camera = new PerspectiveCamera(67, 1.6, 0.04, 255);
    const sheet = document.createElement('canvas');
    sheet.width = 1440;
    sheet.height = 1700;
    const ctx = sheet.getContext('2d');
    const views = [
      [754, -0.5, 'Cabins'], [814, 0, 'Right bend'], [BEND_ONE_END - 1.8, Math.PI, 'Back at the end of the bend'],
      [861, 0, 'First straight'], [872, Math.PI, 'Back along the straight'], [902, Math.PI / 2, 'On foot, left', -3.5],
      [903, -Math.PI / 2, 'On foot, right', 3.5], [914, 0, 'Second straight'], [941, 0, 'Barricade'],
      [966, 0, 'Left turn'], [994, 0, 'Last straight'], [998, Math.PI, 'Back after the left turn'],
      [1037, 0, 'Campground entrance'], [CAMPGROUND_END - 0.2, 0, 'Parked in the lot'],
    ];
    const junctionViews = [
      [CAMPGROUND_TURN + 5, 0, 'Entering the turn'],
      [CAMPGROUND_TURN + 12, 0, 'Junction from 12 m above', true],
      [CAMPGROUND_TURN + 23, 0, 'Mid-turn'],
      [TURN_END - 5, 0, 'Leaving the turn'],
      [TURN_END + 7, Math.PI, 'Looking back +7 m'],
      [TURN_END + 20, Math.PI, 'Looking back +20 m'],
    ];
    let junctionPicture = 0;
    let right = 0, left = 0, straight = 0, afterGate = 0;
    for (let at = SHORE_END; at < CAMPGROUND_ENTRANCE; at++) {
      const change = (roadPoint(at + 1).heading - roadPoint(at).heading) * 180 / Math.PI;
      right += Math.max(0, -change);
      left += Math.max(0, change);
      if (at >= BEND_ONE_END && at < CAMPGROUND_TURN || at >= TURN_END) straight += Math.abs(change);
      if (at >= CAMPGROUND_TURN) afterGate += Math.max(0, -change);
    }
    const results = { right, left, straight, afterGate, sky: [], samples: 0, onFoot: 0, draws: 0, triangles: 0, leaks: [], readyAt: null, peak: 0, reveal: CAMP_REVEAL };
    let comparison;
    const checkGround = () => {
      area.scene.updateMatrixWorld(true);
      const surfaces = [];
      area.scene.traverseVisible((object) => {
        if (object.name === 'Shore road surface') surfaces.push(object);
      });
      const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0), 0, 20);
      let max = -Infinity, missing = 0, highest;
      for (const gate of [false, true]) {
        for (let at = CAMPGROUND_TURN - (gate ? 0 : 8); at <= (gate ? GATE_END - 0.25 : TURN_END + 8); at += 0.5) {
          for (let side = -2.5; side <= 2.5; side += 0.5) {
            const p = roadPoint(at, side, gate);
            down.ray.origin.set(p.x, p.y + 10, p.z);
            const hit = down.intersectObjects(surfaces, false)[0];
            if (!hit) missing++;
            else if (hit.point.y - p.y > max) {
              max = hit.point.y - p.y;
              highest = { gate, at, side };
            }
          }
        }
      }
      return { max, missing, highest };
    };
    let firstCamp;
    const pixels = new Uint8Array(128 * 56 * 4);
    const ray = new Vector3();
    const slope = Math.tan(camera.fov * Math.PI / 360);
    const horizon = Math.sin(8 * Math.PI / 180);
    const checkSky = () => {
      const gl = renderer.getContext();
      gl.readPixels(0, 0, 128, 56, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let open = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] < 235 || pixels[i + 1] > 16 || pixels[i + 2] < 235) continue;
        const px = i / 4 % 128, py = Math.floor(i / 512);
        ray.set((px + 0.5 - 64) / 40 * slope, (py + 0.5 - 40) / 40 * slope, -1).applyQuaternion(camera.quaternion).normalize();
        if (ray.y > horizon) continue;
        const distance = 17 / Math.hypot(ray.x, ray.z);
        const lane = shorePosition(camera.position.x + ray.x * distance, camera.position.z + ray.z * distance);
        if (!lane || Math.abs(lane.side) > 8) open++;
      }
      return open;
    };
    let station = null, next = DESCENT, pictures = 0;
    let lake = false, camp = false;
    let campDraws = 0;
    const draw = renderer.renderBufferDirect.bind(renderer);
    renderer.renderBufferDirect = (camera, scene, geo, material, object, group) => {
      for (let parent = object; parent; parent = parent.parent) {
        lake ||= parent.userData.lakeScenery === true;
        if (parent.name === 'Campground on approach') {
          camp = true;
          campDraws++;
          break;
        }
      }
      return draw(camera, scene, geo, material, object, group);
    };
    const render = (turn) => {
      lake = camp = false;
      campDraws = 0;
      camera.position.copy(player.head());
      camera.rotation.set(-0.06, truck.heading + turn, 0, 'YXZ');
      renderer.render(area.scene, camera);
    };
    const checkLake = () => {
      const water = area.scene.getObjectByName('Lake water');
      const visible = water.visible;
      const gl = renderer.getContext();
      const withLake = new Uint8Array(128 * 80 * 4), withoutLake = withLake.slice();
      return directions.map(direction => {
        water.visible = true;
        render(direction * Math.PI / 4);
        gl.readPixels(0, 0, 128, 80, gl.RGBA, gl.UNSIGNED_BYTE, withLake);
        water.visible = false;
        render(direction * Math.PI / 4);
        gl.readPixels(0, 0, 128, 80, gl.RGBA, gl.UNSIGNED_BYTE, withoutLake);
        water.visible = visible;
        let changed = 0;
        for (let i = 0; i < withLake.length; i += 4) {
          if (withLake[i] !== withoutLake[i] || withLake[i + 1] !== withoutLake[i + 1] || withLake[i + 2] !== withoutLake[i + 2]) changed++;
        }
        return changed;
      });
    };
    const update = game.update.bind(game);
    game.update = (dt) => {
      update(dt);
      if (game.area !== area || !truck.riding || drive.stopAt === AT_TREE) return;
      const { x, z } = truck.group.position;
      station = shorePosition(x, z, false)?.at;
      if (station === undefined || station < DESCENT) return;
      if (results.readyAt === null && area.scene.getObjectByName('Campground on approach')) results.readyAt = station;
      if (station >= CANYON_START && station < CAMPGROUND_TURN - 30) results.peak = Math.max(results.peak, drive.speed);
      if (station >= next) {
        for (const direction of directions) {
          const canyon = station >= SHORE_HIDDEN && station < TURN_END;
          if (canyon) sky.material = skyMarker;
          render(direction * Math.PI / 4);
          sky.material = skyPaint;
          if (canyon) {
            const open = checkSky();
            if (open) results.sky.push([next, direction, open]);
          }
          if (camp && firstCamp === undefined) firstCamp = station;
          const { calls, triangles } = renderer.info.render;
          if (calls > results.draws) Object.assign(results, { draws: calls, drawsAt: next, drawsFromCamp: campDraws });
          if (triangles > results.triangles) Object.assign(results, { triangles, trianglesAt: next });
          if (station >= SHORE_HIDDEN && lake || station < CAMP_REVEAL && camp || lake && camp) results.leaks.push([next, direction, lake, camp]);
          results.samples++;
        }
        if (next === 895 || next === 955) {
          const eye = roadPoint(next, 3.5);
          camera.position.set(eye.x, eye.y + 1.65, eye.z);
          for (let direction = 0; direction < 8; direction++) {
            lake = camp = false;
            camera.rotation.set(-0.06, eye.heading + direction * Math.PI / 4, 0, 'YXZ');
            renderer.render(area.scene, camera);
            if (lake || camp) results.leaks.push([next, direction, lake, camp, 'on foot']);
            results.onFoot++;
          }
        }
        next += 15;
      }
      if (!results.beforeStraight && station >= BEND_ONE_END - 1.8) results.beforeStraight = checkLake();
      if (!results.ground && station >= CAMPGROUND_TURN + 23) results.ground = checkGround();
      if (!manual && junctionViews[junctionPicture] && station >= junctionViews[junctionPicture][0]) {
        const [, turn, title, overhead] = junctionViews[junctionPicture];
        const panel = junctionPicture < 2 ? 1 - junctionPicture : junctionPicture;
        renderer.setSize(240, 200, false);
        const aspect = camera.aspect;
        camera.aspect = 1.2;
        camera.updateProjectionMatrix();
        if (overhead) {
          const point = roadPoint(CAMPGROUND_TURN + 18, 0, true);
          const branch = roadPoint(CAMPGROUND_TURN + 23);
          camera.fov = 93;
          camera.updateProjectionMatrix();
          camera.position.set((point.x + branch.x) / 2, branch.y + 12, (point.z + branch.z) / 2);
          camera.rotation.set(-Math.PI / 2, point.heading - Math.PI / 2, 0, 'YXZ');
          truck.group.visible = false;
          renderer.render(area.scene, camera);
          truck.group.visible = true;
        } else {
          if (turn) truck.group.visible = false;
          render(turn);
          truck.group.visible = true;
        }
        ctx.drawImage(renderer.domElement, panel * 240, 1500, 240, 200);
        ctx.fillStyle = 'white';
        ctx.font = '15px sans-serif';
        ctx.fillText(title, panel * 240 + 8, 1521);
        camera.aspect = aspect;
        camera.fov = 67;
        camera.updateProjectionMatrix();
        renderer.setSize(128, 80, false);
        junctionPicture++;
      }
      if (!manual && views[pictures] && station >= views[pictures][0]) {
        const [, turn, title, side] = views[pictures];
        renderer.setSize(480, 300, false);
        if (turn === Math.PI) truck.group.visible = false;
        render(turn);
        truck.group.visible = true;
        if (side) {
          const point = roadPoint(station, side);
          camera.position.set(point.x, point.y + 1.65, point.z);
          renderer.render(area.scene, camera);
          if (side < 0) comparison = renderer.domElement.toDataURL('image/png');
        }
        const col = pictures % 3 * 480, row = Math.floor(pictures / 3) * 300;
        ctx.drawImage(renderer.domElement, col, row, 480, 300);
        ctx.fillStyle = 'white';
        ctx.font = '16px sans-serif';
        ctx.fillText(title, col + 12, row + 25);
        pictures++;
        renderer.setSize(128, 80, false);
      }
    };
    try { await play(t, manual); }
    catch (error) { results.error = error.message; }
    results.station = station;
    results.firstCamp = firstCamp;
    results.arrived = game.area.id === 'campground';
    if (!manual) {
      const main = Array.from({ length: Math.ceil(CAMPGROUND_END - SHORE_END) + 1 }, (_, i) => roadPoint(SHORE_END + i));
      const spur = Array.from({ length: GATE_END - CAMPGROUND_TURN + 1 }, (_, i) => roadPoint(CAMPGROUND_TURN + i, 0, true));
      const minX = Math.min(...main.map(p => p.x), ...spur.map(p => p.x));
      const minZ = Math.min(...main.map(p => p.z), ...spur.map(p => p.z));
      const spanX = Math.max(...main.map(p => p.x), ...spur.map(p => p.x)) - minX;
      const spanZ = Math.max(...main.map(p => p.z), ...spur.map(p => p.z)) - minZ;
      const scale = Math.min(360 / spanX, 231 / spanZ);
      const plot = (p) => [1010 + (p.x - minX) * scale, 1250 + (p.z - minZ) * scale];
      ctx.fillStyle = '#253c34';
      ctx.fillRect(960, 1200, 480, 300);
      ctx.fillStyle = 'white';
      ctx.fillText('Route from above · north up', 973, 1225);
      for (const [points, color] of [...canyonWalls.map(({ points }) => [points.map(([x, z]) => ({ x, z })), '#799460']), [main, '#ead7aa'], [spur, '#de7856']]) {
        ctx.beginPath();
        for (const [i, p] of points.entries()) ctx[i ? 'lineTo' : 'moveTo'](...plot(p));
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      for (const [p, title] of [[main[0], 'Cabins'], [roadPoint(GATE_AT, 0, true), 'Barricade'],
        [main.at(-1), 'Lot']]) {
        const [x, y] = plot(p);
        ctx.fillRect(x - 2, y - 2, 4, 4);
        ctx.fillText(title, x + 6, y - 6);
      }
    }
    if (!manual) {
      const image = ctx.getImageData(0, 0, sheet.width, sheet.height);
      const gamma = Uint8Array.from({ length: 256 }, (_, value) => Math.round(255 * (value / 255) ** 0.45));
      for (let i = 0; i < image.data.length; i += 4) {
        for (let channel = 0; channel < 3; channel++) image.data[i + channel] = gamma[image.data[i + channel]];
      }
      ctx.putImageData(image, 0, 0);
    }
    return { ...results, comparison, sheet: manual ? undefined : sheet.toDataURL('image/jpeg', 0.92) };
  }, manual);
  const { sheet, comparison, ...stats } = result;
  if (sheet) writeFileSync('tests/out/route.jpg', Buffer.from(sheet.split(',')[1], 'base64'));
  if (comparison) writeFileSync('tests/out/canyon-approach.png', Buffer.from(comparison.split(',')[1], 'base64'));
  check(`Scene 2 ${manual ? 'manual' : 'automatic'} drive`, result.arrived && !result.error && result.samples >= 8 * Math.floor((result.station - 700) / 15) && result.onFoot === 16 && result.peak >= 8 &&
    result.beforeStraight?.every(pixels => pixels === 0) && result.ground?.max <= 0.05 && result.ground?.missing === 0 && result.readyAt !== null && result.readyAt <= result.reveal - 70 && result.right >= 30 && result.right <= 45 && result.left >= 70 && result.left <= 90 && result.straight <= 0.5 && result.afterGate < 0.01 && result.leaks.length === 0 && result.sky.length === 0 && result.draws <= 150 && result.triangles <= 350_000, JSON.stringify(stats));
  await page.close();
}
await finish();
