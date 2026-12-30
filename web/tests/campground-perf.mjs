// Frozen player poses used in CULLING.md. Counts include both eyes and are divided by two.
import fs from 'node:fs';
import { launch } from './lib.mjs';

const poses = [
  [22.6, .35, -3.2, 107], [23.43, .35, -.5, 62], [25.3, .35, -4.03, 242],
  [19.9, .35, -2.37, 62], [21.77, .35, -5.9, 242], [25.16, .35, -1.84, 62],
  [21.19, .35, -.55, 152], [24.01, .35, -5.85, -28], [19.95, .35, -4.61, -118],
  [18.54, .35, -1.96, 210], ...[180, 0, 25, -25].map((turn) => [19.9, .5, 32, turn]),
];
const tag = process.argv[2] ?? 'current';
const { open, finish } = await launch(29376);
const page = await open('?emulate&area=campground&culling-pixels', 480, 300);
await page.evaluate(() => { xrDevice.stereoEnabled = true; });
await page.dispatchEvent('#vr', 'click');
await page.waitForFunction('game.renderer.xr.isPresenting');
const result = await page.evaluate(async ({ poses }) => {
  const { area, renderer, player } = game;
  const gl = renderer.getContext();
  const size = renderer.xr.getSession().__proj;
  const render = renderer.render;
  const groups = new Map();
  let pending;
  area.scene.traverse((obj) => {
    if (!obj.geometry) return;
    const original = obj.onBeforeRender;
    obj.onBeforeRender = function (...args) {
      original.apply(this, args);
      if (!pending) return;
      const geo = args[3], mat = args[4];
      const key = obj.name || mat.map?.image?.src?.split('/').at(-1) || mat.customProgramCacheKey().slice(0, 60);
      const entry = groups.get(key) ?? [0, 0];
      entry[0]++;
      entry[1] += Math.min(geo.drawRange.count, geo.index?.count ?? geo.attributes.position.count) * (obj.count ?? 1) / 3;
      groups.set(key, entry);
    };
  });
  renderer.render = function (scene, camera) {
    if (!pending || camera !== player.camera) return render.call(this, scene, camera);
    groups.clear();
    render.call(this, scene, camera);
    const { calls, triangles } = renderer.info.render;
    const resolve = pending;
    pending = null;
    resolve({ draws: calls / 2, triangles: triangles / 2, groups: [...groups].sort((a, b) => b[1][0] - a[1][0]) });
  };
  const rows = [];
  for (const [x, y, z, turn] of poses) {
    player.placeAt(new player.camera.position.constructor(x, y, z), turn);
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    rows.push(await new Promise((resolve) => { pending = resolve; }));
  }
  renderer.render = render;
  return { width: size.textureWidth, height: size.textureHeight, timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'), rows };
}, { poses });
fs.writeFileSync(`tests/out/perf-${tag}.json`, JSON.stringify(result, null, 2));
console.table(result.rows.map(({ draws, triangles }) => ({ draws, triangles })));
await finish();
