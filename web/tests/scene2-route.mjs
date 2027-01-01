// Follow the actual drive in both modes and check sightlines from the cab.
import { writeFileSync } from 'node:fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5348);
for (const manual of process.argv.includes('--auto-only') ? [false] : [false, true]) {
  const page = await open('?area=lake-road', 640, 400);
  const result = await page.evaluate(async (manual) => {
    const { PerspectiveCamera } = await import('/@id/three');
    const { Tester } = await import('/tests/tester.ts');
    const { default: play } = await import('/src/areas/lake-road/playthrough.ts');
    const { angle } = await import('/src/truck/driving.ts');
    const { AT_TREE, TREE } = await import('/src/areas/lake-road/layout.ts');
    const { CAMP_REVEAL, CANYON_START, CAMPGROUND_END, CAMPGROUND_ENTRANCE, CAMPGROUND_TURN,
      DESCENT, FORK_Z, GATE_AT, GATE_END, inCampLot, roadPoint, shorePosition } = await import('/src/areas/lake-road/shoreRoute.ts');
    const { area, player, renderer } = game;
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
    sheet.height = 900;
    const ctx = sheet.getContext('2d');
    const views = [
      [718, -0.56, 'Shore cottages'], [781, 0, 'Right veer'], [925, 0, 'Canyon ahead'],
      [955, Math.PI, 'Canyon behind'], [1200, 0, 'Barricade'], [1235, 0, 'After the left turn'],
      [1327, 0, 'First campground view'], [CAMPGROUND_END - 5, 0.18, 'Campground lot'],
    ];
    const results = { samples: 0, onFoot: 0, draws: 0, triangles: 0, leaks: [], readyAt: null, peak: 0, reveal: CAMP_REVEAL };
    let comparison;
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
        for (let direction = 0; direction < 8; direction++) {
          render(direction * Math.PI / 4);
          const { calls, triangles } = renderer.info.render;
          if (calls > results.draws) Object.assign(results, { draws: calls, drawsAt: next, drawsFromCamp: campDraws });
          if (triangles > results.triangles) Object.assign(results, { triangles, trianglesAt: next });
          if (station >= CANYON_START && station < CAMP_REVEAL && (lake || camp)) results.leaks.push([next, direction, lake, camp]);
          results.samples++;
        }
        if (next === 925 || next === 1240) {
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
      if (!manual && views[pictures] && station >= views[pictures][0]) {
        const [, turn, title] = views[pictures];
        renderer.setSize(480, 300, false);
        render(turn);
        const col = pictures % 3 * 480, row = Math.floor(pictures / 3) * 300;
        ctx.drawImage(renderer.domElement, col, row, 480, 300);
        ctx.fillStyle = 'white';
        ctx.font = '16px sans-serif';
        ctx.fillText(title, col + 12, row + 25);
        if (title === 'Barricade') {
          const gate = roadPoint(GATE_AT - 12, 0, true);
          camera.position.set(gate.x, gate.y + 1.65, gate.z);
          camera.rotation.set(-0.04, gate.heading, 0, 'YXZ');
          renderer.render(area.scene, camera);
          comparison = renderer.domElement.toDataURL('image/jpeg', 0.95);
        }
        pictures++;
        renderer.setSize(128, 80, false);
      }
    };
    try { await play(t, manual); }
    catch (error) { results.error = error.message; }
    results.station = station;
    results.arrived = game.area.id === 'campground';
    if (!manual) {
      const main = Array.from({ length: Math.ceil(CAMPGROUND_END - DESCENT) + 1 }, (_, i) => roadPoint(DESCENT + i));
      const spur = Array.from({ length: GATE_END - CAMPGROUND_TURN + 1 }, (_, i) => roadPoint(CAMPGROUND_TURN + i, 0, true));
      const minX = Math.min(...main.map(p => p.x), ...spur.map(p => p.x));
      const minZ = Math.min(...main.map(p => p.z), ...spur.map(p => p.z));
      const spanX = Math.max(...main.map(p => p.x), ...spur.map(p => p.x)) - minX;
      const spanZ = Math.max(...main.map(p => p.z), ...spur.map(p => p.z)) - minZ;
      const scale = Math.min(412 / spanX, 237 / spanZ);
      const plot = (p) => [990 + (p.x - minX) * scale, 650 + (p.z - minZ) * scale];
      ctx.fillStyle = '#253c34';
      ctx.fillRect(960, 600, 480, 300);
      ctx.fillStyle = 'white';
      ctx.fillText('Route from above · north up', 973, 625);
      for (const [points, color] of [[main, '#ead7aa'], [spur, '#de7856']]) {
        ctx.beginPath();
        for (const [i, p] of points.entries()) ctx[i ? 'lineTo' : 'moveTo'](...plot(p));
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      for (const [p, title] of [[main[0], 'Lake'], [roadPoint(GATE_AT, 0, true), 'Barricade'],
        [main.at(-1), 'Lot']]) {
        const [x, y] = plot(p);
        ctx.fillRect(x - 2, y - 2, 4, 4);
        ctx.fillText(title, x + 6, y - 6);
      }
    }
    return { ...results, comparison, sheet: manual ? undefined : sheet.toDataURL('image/jpeg', 0.92) };
  }, manual);
  const { sheet, comparison, ...stats } = result;
  if (sheet) writeFileSync('tests/out/scene2-drive.jpg', Buffer.from(sheet.split(',')[1], 'base64'));
  if (comparison) writeFileSync('tests/out/scene2-barricade.jpg', Buffer.from(comparison.split(',')[1], 'base64'));
  check(`Scene 2 ${manual ? 'manual' : 'automatic'} drive`, result.arrived && !result.error && result.samples >= 360 && result.onFoot === 16 && result.peak >= 8 &&
    result.readyAt !== null && result.readyAt < result.reveal && result.leaks.length === 0 && result.draws <= 150 && result.triangles <= 350_000, JSON.stringify(stats));
  await page.close();
}
await finish();
