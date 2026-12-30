// Frozen office view at the nominal Quest 3 per-eye pixel count. Run with the same browser on each revision.
import fs from 'node:fs';
import { launch } from './lib.mjs';

const tag = process.argv[2] ?? 'current';
const frameOnly = process.argv.includes('--frame-only');
const { open, finish } = await launch(29377);
const page = await open('?area=campground', 2064, 2208);
const data = await page.evaluate(async (frameOnly) => {
  const { renderer, player, area } = game;
  renderer.setAnimationLoop(null);
  const view = new player.camera.constructor(88, 2064 / 2208, 0.05, 260);
  const V = view.position.constructor;
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const [x, y, z, heading] = [25.16, 1.99, -1.84, 62];
  player.placeAt(new V(x, 0.35, z), heading);
  for (let i = 0; i < 220; i++) area.physics.update(1 / 72);
  for (let i = 0; i < 24; i++) area.update(1 / 72);
  view.position.set(x, y, z);
  view.rotation.y = heading * Math.PI / 180;

  function render() {
    renderer.render(area.scene, view);
    gl.readPixels(1032, 1104, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  }
  function measure(draw, count = 5) {
    draw();
    const times = [];
    for (let i = 0; i < count; i++) {
      const start = performance.now();
      draw();
      times.push(performance.now() - start);
    }
    return times.sort((a, b) => a - b)[Math.floor(count / 2)];
  }

  if (frameOnly) return { full: measure(render, 15) };
  const three = await import('/node_modules/.vite/deps/three.js');
  const objects = [], materials = new Set();
  area.scene.traverse((object) => {
    if (!object.visible || !object.material) return;
    const paints = [object.material].flat();
    objects.push({ object, paints });
    for (const paint of paints) if (paint.visible) materials.add(paint);
  });
  const results = {};
  function probe(name, apply, reset) {
    apply();
    try { results[name] = measure(render); } finally { reset(); }
  }
  function hide(name, selected) {
    const hidden = objects.filter(({ object, paints }) => selected(object, paints)).map(({ object }) => object);
    probe(name, () => hidden.forEach((o) => { o.visible = false; }), () => hidden.forEach((o) => { o.visible = true; }));
  }
  function shader(name, rewrite) {
    const originals = [...materials].map((paint) => [paint, paint.onBeforeCompile, paint.customProgramCacheKey]);
    const update = (restore) => {
      for (const [paint, before, key] of originals) {
        paint.onBeforeCompile = restore ? before : function (shader, renderer) {
          before.call(this, shader, renderer);
          shader.fragmentShader = rewrite(shader.fragmentShader);
        };
        paint.customProgramCacheKey = restore ? key : () => key.call(paint) + ' ablation ' + name;
        paint.needsUpdate = true;
      }
    };
    probe(name, () => update(false), () => update(true));
  }
  results.full = measure(render);
  const sort = renderer.sortObjects;
  probe('unsorted', () => { renderer.sortObjects = false; }, () => { renderer.sortObjects = sort; });
  hide('without transparent draws', (_, paints) => paints.every((p) => p.transparent));
  hide('without halos', (o, paints) => o.isPoints && paints.some((p) => p.vertexShader?.includes('wide * high')));
  hide('without glass', (_, paints) => paints.every((p) => p.transparent && p.opacity === 0.5));
  hide('without mirrors', (o) => o.name.startsWith('side_mirror'));
  shader('without fragment lamp textures', (source) => source
    .replace('texture2D(lampLight, spot).rgb', 'vec3(0.0)')
    .replace('texture2D(lampSide, spot).rg', 'vec2(0.5)'));
  shader('without live glow loop', (source) => source.replace('i < glowCount', 'i < 0'));
  shader('without diffuse texture reads', (source) => source.replace('#include <map_fragment>', ''));
  shader('without gloss', (source) => source.replace(/\bvShine\b/g, 'vProbeShine').replace(/\bvGloss\b/g, 'vProbeGloss')
    .replace(/varying float (vProbeShine|vProbeGloss);/g, 'const float $1 = 0.0;'));
  probe('85% linear resolution', () => renderer.setSize(1754, 1877, false), () => renderer.setSize(2064, 2208, false));
  results.repeat = measure(render);

  const props = area.physics.props.filter(({ name }) => name?.startsWith('store_'));
  const awake = props.filter(({ body }) => !body.isSleeping()).length;
  const callbacks = [...area.updaters];
  const physics = area.physics.update;
  function cpu() { for (let i = 0; i < 72; i++) area.update(1 / 72); }
  const fullCpu = measure(cpu) / 72;
  area.physics.update = () => {};
  const withoutPhysics = measure(cpu) / 72;
  area.physics.update = physics;
  area.updaters = [];
  const withoutScripts = measure(cpu) / 72;
  area.updaters = callbacks;
  for (const { body } of props) body.wakeUp();
  const awakeShelfPhysics = measure(() => {
    for (const { body } of props) body.wakeUp();
    for (let i = 0; i < 6; i++) area.physics.update(1 / 72);
  }, 15) / 6;
  for (const { body } of props) body.sleep();
  const sleepingShelfPhysics = measure(() => {
    for (let i = 0; i < 6; i++) area.physics.update(1 / 72);
  }, 15) / 6;

  // Count submitted opaque triangle layers before depth/alpha rejection, at each pixel.
  // MeshBasicMaterial retains Three's instancing, morph and skin transforms.
  const coverage = new three.MeshBasicMaterial({
    color: 0x060606, blending: three.AdditiveBlending, transparent: true,
    depthTest: false, depthWrite: false, toneMapped: false, fog: false,
  });
  coverage.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <dithering_fragment>', 'gl_FragColor = vec4(1.0/255.0); gl_FragColor.a = 1.0;');
  };
  const skipped = objects.filter(({ object, paints }) => !object.isMesh || paints.every((p) => p.transparent));
  skipped.forEach(({ object }) => { object.visible = false; });
  const clear = renderer.getClearColor(new three.Color());
  const background = area.scene.background;
  area.scene.background = null;
  renderer.setClearColor(0);
  area.scene.overrideMaterial = coverage;
  render();
  const [wide, high] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
  const colors = new Uint8Array(wide * high * 4);
  gl.readPixels(0, 0, wide, high, gl.RGBA, gl.UNSIGNED_BYTE, colors);
  const layers = Array(256).fill(0);
  for (let i = 0; i < colors.length; i += 4) layers[colors[i]]++;
  area.scene.overrideMaterial = null;
  area.scene.background = background;
  renderer.setClearColor(clear);
  skipped.forEach(({ object }) => { object.visible = true; });
  return {
    wide, high, timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'), shadowMap: renderer.shadowMap.enabled,
    results, cpu: { fullCpu, withoutPhysics, withoutScripts, awakeShelfPhysics, sleepingShelfPhysics },
    awake, stock: props.length, callbacks: callbacks.length, layers,
  };
}, frameOnly);
fs.writeFileSync(`tests/out/cost-${tag}.json`, JSON.stringify(data, null, 2));
console.log(JSON.stringify({ ...data, layers: data.layers?.slice(0, 16) }, null, 2));
await finish();
