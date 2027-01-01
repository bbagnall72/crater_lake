import { writeFileSync } from 'node:fs';
import { launch } from './lib.mjs';

const { open, finish } = await launch(5349);
const page = await open('?area=lake-road', 400, 260);
const { sheet, worst } = await page.evaluate(async () => {
  const { Tester } = await import('/tests/tester.ts');
  const { Vector3, PerspectiveCamera } = await import('/@id/three');
  const { default: play } = await import('/src/areas/lake-road/playthrough.ts');
  const { roadPoint, shorePosition, CANYON_START } = await import('/src/areas/lake-road/shoreRoute.ts');
  const { area, player, renderer } = game;
  renderer.setAnimationLoop(null);
  renderer.setPixelRatio(1);
  renderer.setSize(400, 260, false);
  const truck = area.find('pickup'), drive = area.find('drive');
  const t = new Tester(game);
  const update = game.update.bind(game);
  const atFork = {};
  game.update = (dt) => {
    update(dt);
    const { x, z } = truck.group.position;
    if (truck.riding && (shorePosition(x, z, false)?.at ?? -1) >= 2) throw atFork;
  };
  try {
    await play(t);
  } catch (error) {
    if (error !== atFork) throw error;
  } finally {
    game.update = update;
  }
  drive.stopped = true;
  area.find('lake').clear();
  truck.riding = false;
  player.ride(null);
  drive.evening = 1;
  const camera = new PerspectiveCamera(66, 400 / 260, 0.04, 255);
  const stops = [20, 120, 330, 560, 712, 745, 800, 850, 1050, 1190, 1222, 1270, 1290, 1330];
  const sheet = document.createElement('canvas');
  sheet.width = 2400;
  sheet.height = 260 * stops.length;
  const paper = sheet.getContext('2d');
  const worst = { draws: 0, triangles: 0 };
  for (const [row, at] of stops.entries()) {
    const track = roadPoint(at);
    const foot = roadPoint(at + 0.7, 3.3);
    const eye = new Vector3(foot.x, foot.y + 1.64, foot.z);
    truck.place(track, 1, 0);
    player.placeHead(eye, foot.heading);
    drive.night = 0.7 * Math.min(at / 270, 1) + 0.3 * Math.min(1, Math.max(0, (at - 270) / 900));
    const waitForCamp = at >= CANYON_START && !area.scene.getObjectByName('Campground on approach');
    const start = performance.now();
    for (let frame = 0; frame < 900 || waitForCamp && !area.scene.getObjectByName('Campground on approach'); frame++) {
      game.update(1 / 72);
      if (frame % 12 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
      if (performance.now() - start > 45000) throw new Error('Campground did not finish preparing');
    }
    for (let col = 0; col < 6; col++) {
      const yaw = track.heading + col * Math.PI / 3;
      player.placeHead(eye, yaw);
      game.update(1 / 72);
      camera.position.copy(eye);
      camera.rotation.set(-0.10, yaw, 0, 'YXZ');
      renderer.render(area.scene, camera);
      const { calls, triangles } = renderer.info.render;
      if (calls > worst.draws) Object.assign(worst, { draws: calls, drawsAt: [at, col * 60] });
      if (triangles > worst.triangles) Object.assign(worst, { triangles, trianglesAt: [at, col * 60] });
      paper.filter = 'brightness(1.42)';
      paper.drawImage(renderer.domElement, col * 400, row * 260);
      paper.filter = 'none';
      paper.fillStyle = 'white';
      paper.font = '14px sans-serif';
      paper.fillText(`${at} m, ${col * 60} deg left`, col * 400 + 6, row * 260 + 16);
    }
  }
  return { sheet: sheet.toDataURL('image/jpeg', 0.92), worst };
});
writeFileSync(process.argv[2] ?? 'tests/out/critic-after.jpg', Buffer.from(sheet.split(',')[1], 'base64'));
console.log(worst);
await finish();
