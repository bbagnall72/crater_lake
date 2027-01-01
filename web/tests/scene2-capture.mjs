import { launch } from './lib.mjs';
import { writeFileSync } from 'node:fs';

const { open, finish } = await launch(5342);
const phase = process.argv[2] || 'before';
const preview = process.argv.includes('--preview');
const page = await open('?area=lake-road', 640, 400);
await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
await page.evaluate(async () => {
  const { Tester } = await import('/tests/tester.ts');
  const { Vector3, PerspectiveCamera } = await import('/@id/three');
  const { settings } = await import('/src/engine/settings.ts');
  const { FORK_Z, AT_LAKE, roadPoint } = await import('/src/areas/lake-road/shoreRoute.ts');
  const { dropAt, groundAt } = await import('/src/areas/lake-road/layout.ts');
  const { area, player, renderer } = game;
  renderer.setAnimationLoop(null);
  settings.set({ captions: false });
  const t = new Tester(game);
  await t.quiet();
  const truck = area.find('pickup'), drive = area.find('drive');
  const camera = new PerspectiveCamera(66, 1.6, 0.05, 260);
  truck.place({ x: 1.5, z: FORK_Z + 1, heading: 0 }, 1, 0);
  truck.riding = false; player.ride(null);
  drive.evening = 1;
  area.find('lake').clear();
  const render = (eye, turn, pitch) => {
    camera.position.copy(eye);
    camera.rotation.set(pitch, turn, 0, 'YXZ');
    renderer.render(area.scene, camera);
    const { calls, triangles } = renderer.info.render;
    return [calls, triangles];
  };
  const foot = (x, offset) => {
    const z = FORK_Z + offset;
    const eye = new Vector3(x, groundAt(x, z) + 1.65, z);
    player.placeHead(eye, 0);
    return eye;
  };
  const sit = (at) => {
    truck.place(roadPoint(at), 1, 0);
    truck.sit();
    truck.riding = true;
    drive.night = 0.7 * Math.min(at / 270, 1) + 0.3 * Math.max(0, (at - 270) / 900);
    game.update(1 / 72);
  };
  const side = (at, which) => {
    const yaw = roadPoint(at).heading + Math.PI / 2;
    const eye = player.head().addScaledVector(new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), which * 0.032);
    return render(eye, yaw, -0.12);
  };
  const direction = (at, bearing) => render(player.head(), roadPoint(at).heading + bearing, -0.10);
  const reference = () => {
    truck.riding = false;
    player.ride(null);
    truck.place({ x: 1.5, z: FORK_Z + 1, heading: 0 }, 1, 0);
    drive.night = 0;
    foot(-0.47, AT_LAKE - FORK_Z - 0.3);
    for (let i = 0; i < 300; i++) game.update(1 / 72);
    renderer.setSize(640, 360);
    camera.aspect = 1344 / 756;
    camera.fov = 34.2;
    camera.updateProjectionMatrix();
    render(new Vector3(-0.47, dropAt(AT_LAKE) + 1.6, AT_LAKE - 0.3), 0, -Math.atan(238 / 1230));
  };
  const audit = () => {
    const uploads = {};
    const gl = renderer.getContext();
    for (const method of ['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'compressedTexImage2D']) {
      uploads[method] = 0;
      const original = gl[method].bind(gl);
      gl[method] = (...args) => {
        uploads[method]++;
        return original(...args);
      };
    }
    const draw = renderer.renderBufferDirect.bind(renderer);
    const groups = {};
    renderer.renderBufferDirect = (view, scene, geo, material, object, group) => {
      let parent = object;
      while (parent && parent !== truck.group) parent = parent.parent;
      const key = parent ? 'truck' : material.transparent ? 'blended' : material.alphaTest ? 'cutout' : 'opaque';
      const calls = renderer.info.render.calls, triangles = renderer.info.render.triangles;
      draw(view, scene, geo, material, object, group);
      const total = groups[key] ??= [0, 0];
      total[0] += renderer.info.render.calls - calls;
      total[1] += renderer.info.render.triangles - triangles;
    };
    const eye = foot(-5.8, -7);
    const sweep = () => Array.from({ length: 24 }, (_, i) => {
      for (const key of Object.keys(groups)) delete groups[key];
      render(eye, i * Math.PI / 12, -0.1);
      return { ...groups };
    });
    const views = sweep();
    const first = { ...uploads };
    sweep();
    const repeat = Object.fromEntries(Object.keys(uploads).map(key => [key, uploads[key] - first[key]]));
    return { views: [views[0], views[6], views[12], views[18]], first, repeat };
  };
  window.capture = { foot, render, sit, side, direction, reference, audit };
  foot(-5.8, -7);
  for (let i = 0; i < 1100; i++) game.update(1 / 72);
});
if (process.argv.includes('--audit')) console.log('audit', JSON.stringify(await page.evaluate(() => capture.audit())));
for (let i = 0; i < 4; i++) {
  const counts = await page.evaluate((i) => capture.render(capture.foot(-5.8, -7), i * Math.PI / 2, -0.10), i);
  console.log('barrier', i, counts);
  await page.screenshot({ path: `tests/out/scene2-${phase}-barrier-${i}.png` });
}
if (!preview) console.log('sweep', await page.evaluate(() => {
  const spots = [[-5.8,-7], [-4.5,-2.8], [-7,-1.5], [-1.6,-7.8], [-2,-11.8], [-4.6,-12]];
  return spots.map(([x,z]) => {
    const eye = capture.foot(x,z);
    let calls = 0, tris = 0;
    for (let i = 0; i < 24; i++) {
      const [c,t] = capture.render(eye, i * Math.PI / 12, 0);
      calls = Math.max(calls,c);
      tris = Math.max(tris,t);
    }
    return [calls,tris];
  });
}));
if (process.argv.includes('--road-sweep')) {
  const { sheet, ...stats } = await page.evaluate(() => {
    const { renderer } = game;
    const sheet = document.createElement('canvas');
    sheet.width = 8 * 160;
    sheet.height = 6 * 100;
    const ctx = sheet.getContext('2d');
    renderer.setSize(160, 100, false);
    let draws = 0, triangles = 0, samples = 0;
    for (let at = 0; at <= 1010; at += 4) {
      capture.sit(at);
      for (let i = 0; i < 27; i++) game.update(1 / 72);
      for (const eye of [-1, 1]) {
        const [d, t] = capture.side(at, eye);
        draws = Math.max(draws, d);
        triangles = Math.max(triangles, t);
        samples++;
        if (at % 24 === 0 && eye === -1) {
          const slot = at / 24, x = slot % 8 * 160, y = Math.floor(slot / 8) * 100;
          ctx.drawImage(renderer.domElement, x, y, 160, 100);
          ctx.fillStyle = 'white';
          ctx.fillText(`${at} m`, x + 5, y + 14);
        }
      }
    }
    renderer.setSize(640, 400, false);
    return { samples, draws, triangles, sheet: sheet.toDataURL('image/jpeg', 0.89) };
  });
  console.log('road sweep', stats);
  writeFileSync(`tests/out/scene2-${phase}-road-sweep.jpg`, Buffer.from(sheet.split(',')[1], 'base64'));
}
if (process.argv.includes('--road-sweep') || process.argv.includes('--route-directions')) {
  const sheet = await page.evaluate(() => {
    const { renderer } = game;
    const sheet = document.createElement('canvas');
    sheet.width = 4 * 320;
    sheet.height = 5 * 200;
    const ctx = sheet.getContext('2d');
    renderer.setSize(320, 200, false);
    [65, 270, 590, 915, 1190].forEach((at, row) => {
      capture.sit(at);
      for (let i = 0; i < 300; i++) game.update(1 / 72);
      ['Ahead', 'Left', 'Behind', 'Right'].forEach((label, col) => {
        capture.direction(at, col * Math.PI / 2);
        ctx.drawImage(renderer.domElement, col * 320, row * 200, 320, 200);
        ctx.fillStyle = 'white';
        ctx.fillText(`${at} m   ${label}`, col * 320 + 8, row * 200 + 16);
      });
    });
    renderer.setSize(640, 400, false);
    return sheet.toDataURL('image/jpeg', 0.89);
  });
  writeFileSync(`tests/out/scene2-${phase}-route-directions.jpg`, Buffer.from(sheet.split(',')[1], 'base64'));
}
for (const at of (preview ? [65, 110, 180, 915] : [24, 65, 110, 180, 270, 350, 430, 505, 590, 650, 690, 720, 820, 915, 1010, 1090, 1190, 1270])) {
  await page.evaluate((at) => {
    capture.sit(at);
    for (let i = 0; i < 230; i++) game.update(1 / 72);
    capture.side(at, -1);
  }, at);
  await page.screenshot({ path: `tests/out/scene2-${phase}-shore-${at}.png` });
  if ([65, 110, 180].includes(at)) {
    await page.evaluate(at => capture.side(at, 1), at);
    await page.screenshot({ path: `tests/out/scene2-${phase}-shore-${at}-right-eye.png` });
  }
}
await page.setViewportSize({ width: 640, height: 360 });
await page.evaluate(() => capture.reference());
await page.screenshot({ path: `tests/out/scene2-${phase}-reference.png` });
await finish();
