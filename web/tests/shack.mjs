// Probe the actual drawing. Short rays keep the porch and opposite room from hiding leaks.
import { statSync } from 'node:fs';
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5401);
const page = await open('?area=roadside', 480, 300);
const result = await page.evaluate(async () => {
  const { Raycaster, Vector3 } = await import('/@id/three');
  const { scene } = game.area;
  game.renderer.setAnimationLoop(null);
  scene.updateMatrixWorld(true);
  const shell = ['shack_inside', 'shack_wood', 'shack_tin', 'shack_sheet'].map((name) => scene.getObjectByName(name));
  let triangles = 0, bytes = 0;
  for (const { geometry } of shell) {
    if (!geometry.attributes.uv) throw new Error('Missing shack texture coordinates');
    triangles += geometry.index.count / 3;
    bytes += geometry.index.array.byteLength;
    for (const attribute of Object.values(geometry.attributes)) bytes += attribute.array.byteLength;
  }
  const leaks = [];
  let seed = 1982;
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ray = new Raycaster();
  const point = (x, y, z) => new Vector3(8.6 + x, y, -10.2 + z);
  for (let i = 0; i < 4000; i++) {
    const x = 0.13 + roll() * 6.94,
      z = 0.13 + roll() * 5.34,
      y = 0.31 + roll() * 2.43;
    const east = roll() > 0.5,
      south = roll() > 0.5;
    const X = east ? 7.2 : 0,
      Z = south ? 5.6 : 0;
    let start, end;
    switch (i % 8) {
      case 0:
        if (!east && z >= 2.15 && z <= 3.75 && y >= 1.1 && y <= 2.3) {
          i--;
          continue;
        }
        start = point(east ? 6.6 : 0.6, y, z);
        end = point(X, y, z);
        break;
      case 1:
        if (south && x >= 3.12 && x <= 4.02 && y <= 2.36) {
          i--;
          continue;
        }
        start = point(x, y, south ? 5 : 0.6);
        end = point(x, y, Z);
        break;
      case 2:
        start = point(x, 1, z);
        end = point(x, 0.3, z);
        break;
      case 3:
        start = point(x, 2, z);
        end = point(x, 2.75, z);
        break;
      case 4:
        start = point(east ? 6.6 : 0.6, y, south ? 5 : 0.6);
        end = point(X, y, Z);
        break;
      case 5:
        start = point(east ? 6.6 : 0.6, 1.5, south ? 5 : 0.6);
        end = point(X, roll() > 0.5 ? 2.75 : 0.3, Z);
        break;
      case 6:
        start = point(x, 3, 2.8);
        end = point(x, 4.55 - (Math.abs(z - 2.8) * 1.8) / 2.8, z);
        break;
      case 7:
        if (z >= 3.6 && z <= 4.6 && y <= 2.35) {
          i--;
          continue;
        }
        start = point(east ? 5 : 4, y, z);
        end = point(4.5, y, z);
        break;
    }
    ray.set(start, end.clone().sub(start).normalize());
    ray.far = start.distanceTo(end) + 0.12;
    if (!ray.intersectObjects(shell).length) leaks.push(`Leak from ${start.toArray()} to ${end.toArray()}`);
  }
  return { triangles, bytes, leaks };
});
const textures = ['src/areas/roadside/art/boards.webp', 'src/areas/roadside/art/tin.webp', 'src/art/sheet.webp'];
const bytes = textures.reduce((total, path) => total + statSync(path).size, result.bytes);
check('shack geometry and texture budget', result.triangles <= 40000 && bytes <= 2500000, `${result.triangles} triangles, ${bytes} bytes`);
check('4000 shell rays', !result.leaks.length, result.leaks.length ? `${result.leaks.length} leaks. ${result.leaks.slice(0, 4).join('\n')}` : '');
await finish();
