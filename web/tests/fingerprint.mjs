// For tidying up code without changing the game: writes down every shape in an area, and later says which ones changed.
//   node tests/fingerprint.mjs save roadside lake-road     before the change
//   node tests/fingerprint.mjs compare roadside lake-road  after it
import { mkdirSync, readFileSync, writeFileSync } from 'fs';
import { launch } from './lib.mjs';

const [, , what, ...areas] = process.argv;
if (!['save', 'compare'].includes(what) || !areas.length) { console.log('node tests/fingerprint.mjs save|compare <area> ...'); process.exit(1); }
const { open, check, finish } = await launch(5279);
mkdirSync('tests/out', { recursive: true });
for (const area of areas) {
  const page = await open(`?area=${area}`, 320, 200);
  const shapes = await page.evaluate(() => {
    game.renderer.setAnimationLoop(null);
    const done = new Set();
    const list = [];
    game.area.scene.traverse((o) => {
      if (!o.geometry || done.has(o.geometry)) return;
      done.add(o.geometry);
      let hash = 7;
      for (const name of Object.keys(o.geometry.attributes).sort()) for (const v of o.geometry.attributes[name].array) hash = (Math.imul(hash, 31) + Math.round(v * 2e4)) | 0;
      for (const v of o.geometry.index?.array ?? []) hash = (Math.imul(hash, 31) + v) | 0;
      list.push(`${o.geometry.attributes.position?.count} ${hash}`);
    });
    return list.sort();
  });
  const file = `tests/out/fingerprint-${area}.json`;
  if (what === 'save') { writeFileSync(file, JSON.stringify(shapes)); console.log(`${area}: ${shapes.length} shapes written down`); } else {
    const before = JSON.parse(readFileSync(file, 'utf8'));
    const [gone, fresh] = [before.filter((s) => !shapes.includes(s)), shapes.filter((s) => !before.includes(s))];
    check(`${area}: every shape is as it was`, !gone.length && !fresh.length && before.length === shapes.length, `${shapes.length} shapes, gone: ${gone.slice(0, 5)}, new: ${fresh.slice(0, 5)}`);
  }
  await page.close();
}
await finish();
