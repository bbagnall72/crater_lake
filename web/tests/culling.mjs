// Compares frozen stereo render pairs and optionally samples the browser CPU at ten poses per area.
import fs from 'node:fs';
import { launch } from './lib.mjs';

const views = {
  roadside: [[0, 0, 2, -90], [2, 0, -2, -60], [12, 0.3, -3.2, 0], [12.2, 0.3, -7.4, 0], [12.2, 0.3, -7.4, 180], [10, 0.3, -8, 90], [15, 0, -1, 20], [7, 0, -7, -90], [-2, 0, -12, 180], [0.3, 0, -1.5, 0]],
  'lake-road': [[2.2, 0, 1748.5, 0], [2.6, 0, 1767, 0], [1, 0, 1230, 180], [0, 0, 1080, -60], [0, 0, 950, 0], [0, 0, 501, -20], [0, 0, 210, 0], [0, 0, -152, 0], [0, 0, -255, 180], [0, -2, -505, 0]],
  campground: [[29, 0, -3, 90], [22.6, 0, -3.2, 45], [20, 0, -4, -90], [-6.8, 0.12, -14.05, 180], [19.4, 0, 13.8, 0], [24.2, 0, -14.8, 90], [-29.3, 0, -36, 180], [-47, 0, -24, -30], [19.9, 0.5, 32, 180], [1.4, 0, 16, 90]],
};

const { open, check, finish } = await launch(Number(process.env.CULLING_PORT) || 29371);
const profile = process.argv.includes('--profile');
const baseline = process.argv.includes('--baseline');
const doors = {
  roadside: ['house_door', 'truck_door_front_left'],
  'lake-road': ['truck_door_front_left', 'truck_door_front_right'],
  campground: ['office_door', 'office_back_door', 'washroom_men', 'washroom_women', 'cottage_red_door', 'tent_1_door_1', 'tent_1_door_2'],
};
for (const [id, places] of Object.entries(views)) {
  if (process.env.CULLING_AREA && process.env.CULLING_AREA !== id) continue;
  const page = await open(`?emulate&area=${id}${profile ? '' : '&culling-pixels'}`, profile ? 480 : 960, profile ? 300 : 600);
  await page.evaluate(() => { xrDevice.stereoEnabled = true; });
  await page.dispatchEvent('#vr', 'click');
  await page.waitForFunction('game.renderer.xr.isPresenting', null, { timeout: 30000 });
  if (!profile && id === 'roadside') {
    const unit = await page.evaluate(async () => {
      const { Rooms } = await import('/src/engine/rooms.ts');
      const { ArrayCamera, BoxGeometry, Mesh, PerspectiveCamera, Scene } = await import('/node_modules/three/build/three.module.js');
      const eyes = [-0.032, 0.032].map((x) => {
        const eye = new PerspectiveCamera(85, 1, 0.05, 30);
        eye.position.x = x;
        eye.updateMatrixWorld();
        return eye;
      });
      const view = new ArrayCamera(eyes);
      const scene = new Scene();
      const item = (x, z) => {
        const mesh = new Mesh(new BoxGeometry(0.2, 0.2, 0.2));
        mesh.position.set(x, 0, z);
        scene.add(mesh);
        return mesh;
      };
      const occlusion = new Rooms();
      occlusion.occluder([-1, -1, -3], [1, 1, -2]);
      const covered = item(0, -5);
      const edge = item(2.34, -5); // The far corner is visible in only one eye.
      occlusion.occludable(covered);
      occlusion.occludable(edge);
      let shadow = false;
      for (let i = 0; i < 8 && !shadow; i++) {
        occlusion.prepare(view);
        shadow = !covered.visible && edge.visible;
        occlusion.restore();
      }

      const portals = new Rooms();
      const room = portals.add([-2, -2, -8], [2, 2, -4]);
      let open = false;
      portals.portal(portals.outside, room, [-0.5, -1, -4], [0.5, 1, -4], null, () => open);
      portals.trackLoose(covered);
      portals.prepare(view);
      const closed = !covered.visible;
      portals.restore();
      open = true;
      portals.prepare(view);
      const opened = covered.visible;
      portals.restore();
      open = false;
      covered.position.z = -1;
      scene.updateMatrixWorld(true);
      portals.prepare(view);
      const moved = covered.visible;
      portals.restore();
      return { shadow, closed, opened, moved, restored: covered.visible && edge.visible };
    });
    check('Stereo occlusion keeps exposed corners and restores draw state', unit.shadow && unit.restored);
    check('Closed and open portals follow room membership as a prop moves', unit.closed && unit.opened && unit.moved);
  }
  if (profile) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 100 });
    await cdp.send('Profiler.start');
    const data = await page.evaluate(async ({ places, baseline }) => {
      const { renderer, area, player } = game;
      if (area.rooms) area.rooms.enabled = !baseline;
      const result = [];
      const tick = () => new Promise((resolve) => requestAnimationFrame(resolve));
      let sample;
      let active = false;
      function time(object, name, column) {
        const original = object[name];
        object[name] = function (...args) {
          if (!active) return original.apply(this, args);
          const start = performance.now();
          const value = original.apply(this, args);
          sample[column] += performance.now() - start;
          return value;
        };
      }
      time(area, 'update', 'area');
      time(area.physics, 'update', 'physics');
      time(renderer, 'render', 'render');
      if (area.rooms) {
        time(area.rooms, 'prepare', 'culling');
        time(area.rooms, 'occlude', 'occlusion');
      }
      const render = renderer.render;
      renderer.render = function (scene, camera) {
        render.call(this, scene, camera);
        if (active && camera === player.camera) {
          sample.draws += renderer.info.render.calls;
          sample.triangles += renderer.info.render.triangles;
          sample.frames++;
        }
      };
      for (const [x, y, z, turn] of places) {
        const place = () => player.placeAt(new player.camera.position.constructor(x, y, z), turn);
        place();
        await tick();
        await tick();
        sample = { draws: 0, triangles: 0, area: 0, physics: 0, render: 0, culling: 0, occlusion: 0, frames: 0 };
        active = true;
        for (let i = 0; i < 4; i++) { place(); await tick(); }
        active = false;
        if (!sample.frames) throw Error('No XR frames measured');
        const { frames, ...totals } = sample;
        result.push(Object.fromEntries(Object.entries(totals).map(([key, value]) => [key, value / frames])));
      }
      return result;
    }, { places, baseline });
    const { profile } = await cdp.send('Profiler.stop');
    const tag = baseline ? 'before' : 'after';
    fs.writeFileSync(`tests/out/culling-${id}-${tag}.cpuprofile`, JSON.stringify(profile));
    fs.writeFileSync(`tests/out/culling-${id}-${tag}.json`, JSON.stringify(data, null, 2));
    console.log(id, Object.fromEntries(Object.keys(data[0]).map((key) => [key, +(data.reduce((sum, row) => sum + row[key], 0) / data.length).toFixed(3)])));
  } else {
    const result = await page.evaluate(async ({ places, doors, roadside }) => {
      const { renderer, area, player } = game;
      const gl = renderer.getContext();
      const original = renderer.render;
      const projection = renderer.xr.getSession().__proj;
      const width = projection.textureWidth, height = projection.textureHeight;
      const fb = gl.createFramebuffer();
      const before = new Uint8Array(width * height * 4);
      const after = new Uint8Array(before.length);
      const mechanisms = doors.map((name) => area.find(name));
      const V = player.camera.position.constructor;
      const frames = [];
      const sheets = [];
      let capture = null;
      const read = (out) => {
        const bound = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, projection.color, 0);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bound);
      };
      const contact = () => {
        const canvas = document.createElement('canvas');
        canvas.width = width * 2; canvas.height = height;
        const context = canvas.getContext('2d');
        for (const [i, pixels] of [before, after].entries()) {
          const image = context.createImageData(width, height);
          for (let y = 0; y < height; y++) {
            const start = (height - 1 - y) * width * 4;
            image.data.set(pixels.subarray(start, start + width * 4), y * width * 4);
          }
          context.putImageData(image, i * width, 0);
        }
        return canvas.toDataURL('image/png').split(',')[1];
      };
      renderer.render = function (scene, camera) {
        if (!capture || camera !== player.camera) return original.call(this, scene, camera);
        const { resolve, pose, index } = capture;
        capture = null;
        const [x, y, z, turn, value] = pose;
        mechanisms.forEach((door) => {
          door.value = value;
          door.show(value);
        });
        player.placeAt(new V(x, y, z), turn);
        area.update(1 / 720);
        player.placeAt(new V(x, y, z), turn);
        area.rooms.enabled = false;
        original.call(this, scene, camera); // Warm up uploads and camera-dependent render state for this pose.
        original.call(this, scene, camera);
        read(before);
        const drawsBefore = renderer.info.render.calls;
        area.rooms.enabled = true;
        original.call(this, scene, camera);
        read(after);
        let pixels = 0, max = 0;
        for (let p = 0; p < before.length; p += 4) {
          const delta = Math.max(Math.abs(before[p] - after[p]), Math.abs(before[p + 1] - after[p + 1]), Math.abs(before[p + 2] - after[p + 2]));
          if (delta > 1) pixels++;
          max = Math.max(max, delta);
        }
        if ((pixels && sheets.filter((sheet) => sheet.pixels).length < 5) || index === 2 || index === 14 || (roadside && (index === 20 || index === 29))) sheets.push({ index, pixels, png: contact() });
        const drawn = before.some((pixel, i) => i % 4 !== 3 && pixel > 20);
        frames.push({ pose, pixels, max, drawn, drawsBefore, drawsAfter: renderer.info.render.calls });
        resolve();
      };
      try {
        for (const place of places) {
          const [x, y, z, turn] = place;
          for (const [delta, value] of [[0, 0], [55, 0], [-55, 0.12], [0, 0.5], [110, 1], [-110, 1]]) {
            player.placeAt(new V(x, y, z), turn + delta);
            await new Promise((resolve, reject) => {
              const timer = setTimeout(() => reject(Error(`No comparison frame at ${x}, ${z}, ${turn + delta}`)), 10000);
              capture = { resolve: () => { clearTimeout(timer); resolve(); }, pose: [x, y, z, turn + delta, value], index: frames.length };
            });
          }
        }
      } finally {
        renderer.render = original;
        gl.deleteFramebuffer(fb);
      }
      return { frames, sheets };
    }, { places, doors: doors[id], roadside: id === 'roadside' });
    for (const { index, png } of result.sheets) fs.writeFileSync(`tests/out/culling-${id}-${index + 1}.png`, Buffer.from(png, 'base64'));
    fs.writeFileSync(`tests/out/culling-${id}-pixels.json`, JSON.stringify(result.frames, null, 2));
    const differences = result.frames.flatMap(({ pixels, max }, i) => pixels ? [`${i + 1} (${pixels} pixels, Δ${max})`] : []);
    check(`${id} culling pixels`, result.frames.length === 60 && result.frames.every(({ drawn }) => drawn) && differences.length === 0, differences.join(', '));
    check(`${id} culling removes draws`, result.frames.some(({ drawsBefore, drawsAfter }) => drawsAfter < drawsBefore));
  }
  await page.close();
}
await finish();
