// Shows models of the campground from all sides, in the light of the place:
// node tests/model.mjs office office "8,5,10" "0,1.6,6"   (file in models/, name in its MODELS, then places to look from)
// Without places it shows five. A place can have a point to look at too: "x,y,z,to x,to y,to z". Set PORT when several run at once.
import { launch } from './lib.mjs';

const [file, name, ...from] = process.argv.slice(2);
const { open, finish } = await launch(Number(process.env.PORT) || 5270);
const page = await open('?area=test-room', 1000, 700);
await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
const info = await page.evaluate(async ({ file, name }) => {
  const three = await import('/@id/three');
  const { MODELS } = await import(`/src/areas/campground/models/${file}.ts`);
  const { SHEETS } = await import('/src/areas/campground/models/sheets.ts');
  const { lightModel, SUN } = await import('/src/areas/campground/models/light.ts');
  const { Daylight } = await import('/src/engine/paint.ts');
  const { renderer } = window.game;
  renderer.setAnimationLoop(null);
  const scene = new three.Scene();
  scene.background = new three.Color(0xa9c4dd);
  const daylight = new Daylight(1, new three.Vector3(...SUN));
  const floor = new three.Mesh(new three.CircleGeometry(40, 32).rotateX(-Math.PI / 2), new three.MeshBasicMaterial({ color: 0x7c8752 }));
  floor.position.y = -0.005;
  scene.add(floor);
  const model = lightModel(MODELS[name](), 0);
  const box = new three.Box3();
  let corners = 0, triangles = 0;
  for (const [sheet, look] of Object.entries(model.looks)) {
    const glass = sheet === 'glass';
    const mesh = new three.Mesh(look.build(), daylight.paint({ map: SHEETS[glass ? 'buildings' : sheet] ?? null, gloss: true, ...(glass ? { transparent: true, opacity: 0.55 } : { alphaTest: 0.4 }) }));
    box.expandByObject(mesh);
    corners += look.corners; triangles += look.indices.length / 3;
    scene.add(mesh);
  }
  const wires = new three.Group();
  for (const { box: size, at, turn = [0, 0, 0] } of model.blocks) {
    const wire = new three.LineSegments(new three.EdgesGeometry(new three.BoxGeometry(...size)), new three.LineBasicMaterial({ color: 0xff00ff }));
    wire.position.set(...at);
    wire.rotation.set(...turn.map((d) => (d * Math.PI) / 180));
    wires.add(wire);
  }
  scene.add(wires);
  window.show = { three, scene, wires, box };
  return { corners, triangles, blocks: model.blocks.length, low: box.min.toArray(), high: box.max.toArray() };
}, { file, name });
console.log(JSON.stringify(info));
const far = Math.hypot(info.high[0] - info.low[0], info.high[1], info.high[2] - info.low[2]) * 0.95 + 0.25;
const views = from.length ? from : [[0.7, 0.45, 1], [0, 0.35, 1.15], [1.2, 0.35, 0.1], [-0.7, 0.45, -1], [0.05, 1.3, 0.3], 'blocks'].map((v) => (v === 'blocks' ? v : v.map((n) => n * far).join()));
for (const [i, view] of views.entries()) {
  await page.evaluate(({ view, far }) => {
    const { three, scene, wires, box } = window.show;
    const { renderer } = window.game;
    wires.visible = view === 'blocks';
    const [x, y, z, ...to] = view === 'blocks' ? [0.7 * far, 0.45 * far, far] : view.split(',').map(Number);
    const camera = new three.PerspectiveCamera(50, 1000 / 700, 0.02, 200);
    camera.position.set(x, y, z);
    camera.lookAt(...(to.length ? to : box.getCenter(new three.Vector3()).toArray()));
    renderer.render(scene, camera);
  }, { view, far });
  const path = `tests/out/model-${name}-${i + 1}.png`;
  await page.screenshot({ path });
  console.log(path);
}
await finish();
