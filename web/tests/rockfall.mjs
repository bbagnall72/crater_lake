// Drive through the rockfall using the pickup's gas lever and the real area update.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5293);
const runs = [
  { name: '25%', power: 0.25 },
  { name: '50%', power: 0.5 },
  { name: '75%', power: 0.75 },
  { name: '100%', power: 1 },
  { name: 'full throttle after the first rock starts', power: 0.25, after: 'accelerate' },
  { name: 'stop during the crossing and resume', power: 0.25, after: 'stop' },
  { name: 'walking pace along the right verge', power: 0.12, steer: true },
];
const starts = [];
for (const run of runs) {
  const page = await open('?area=lake-road', 900, 560);
  await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
  const result = await page.evaluate(async ({ power, after, steer }) => {
    const { Box3 } = await import('/@id/three');
    const { area, renderer } = game;
    renderer.setAnimationLoop(null);
    const truck = area.find('pickup');
    const drive = area.find('drive');
    const rocks = [1, 2, 3].map((i) => area.scene.getObjectByName(`road_rock_${i}`));
    const initial = rocks.map((rock) => rock.position.x);
    const starts = rocks.map(() => null);
    const least = rocks.map(() => Infinity);
    const dt = 1 / 72;
    // World-space boxes enclose the visible meshes, so the measured gaps are conservative.
    const body = new Box3();
    const stone = new Box3();
    const piece = new Box3();
    const parts = [];
    truck.group.traverseVisible((mesh) => {
      if (!mesh.isMesh || !mesh.material?.visible) return;
      mesh.geometry.computeBoundingBox();
      parts.push(mesh);
    });
    const gap = (a, b, axis) => Math.max(0, a.min[axis] - b.max[axis], b.min[axis] - a.max[axis]);
    const throttle = (part) => truck.gas.moveTo(part ? 0.12 + 0.88 * part : 0);
    // Nobody sits in it here, which would keep it standing.
    Object.defineProperty(truck, 'doorInterlock', { value: false });
    truck.group.position.set(steer ? 1.5 : 0, 0, 250);
    truck.sit();
    if (steer) {
      truck.wheel.held = true;
      truck.wheel.moveTo(0);
    }
    drive.stopped = true;
    truck.gas.locked = false;
    throttle(power);
    for (let frame = 0; frame < 72 * 2; frame++) game.update(dt);
    drive.speed = power * 10;
    drive.stopped = false;
    drive.engine = true;
    // While it stands, the lever is held at stop.
    truck.gas.locked = false;
    throttle(power);
    let changed = -1;
    let stopped = false;
    let speedAtFirstRock;
    let previousZ = truck.group.position.z;
    for (let frame = 0; frame < 72 * (steer ? 50 : 35); frame++) {
      game.update(dt);
      const z = truck.group.position.z;
      body.makeEmpty();
      for (const mesh of parts) body.union(piece.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
      rocks.forEach((rock, i) => {
        if (starts[i] === null && rock.position.x > initial[i]) starts[i] = previousZ;
        rock.updateMatrixWorld();
        stone.copy(rock.geometry.boundingBox).applyMatrix4(rock.matrixWorld);
        least[i] = Math.min(least[i], Math.hypot(gap(body, stone, 'x'), gap(body, stone, 'y'), gap(body, stone, 'z')));
      });
      if (starts[0] !== null && speedAtFirstRock === undefined) speedAtFirstRock = drive.speed;
      if (starts[0] !== null && changed < 0 && after) {
        throttle(after === 'stop' ? 0 : 1);
        changed = frame;
      }
      if (after === 'stop' && changed >= 0 && drive.speed === 0) stopped = true;
      if (after === 'stop' && changed >= 0 && frame === changed + 216) throttle(1);
      previousZ = z;
      if (z < 196 && rocks.every((rock) => rock.position.x > 5)) break;
    }
    return { starts, least, stopped, speedAtFirstRock, end: truck.group.position.z, crossed: rocks.every((rock) => rock.position.x > 5) };
  }, run);
  check(`${run.name}: all three rocks crossed and the truck passed`, result.crossed && result.end < 196);
  check(`${run.name}: entered at the requested speed`, Math.abs(result.speedAtFirstRock - run.power * 10) < 0.05,
    `${result.speedAtFirstRock?.toFixed(2)} m/s`);
  check(`${run.name}: each rock clears the truck by 0.4 m`, result.least.every((distance) => distance >= 0.4),
    result.least.map((distance) => `${distance.toFixed(2)} m`).join(', '));
  if (run.after === 'stop') check('the truck stopped and then drove on', result.stopped && result.end < 196);
  if (!run.after && !run.steer) starts.push(result.starts);
  await page.close();
}
check('each rock starts closer at lower speeds', starts.every((row, i) =>
  row.every((z, rock) => Number.isFinite(z) && (!i || z > starts[i - 1][rock]))), JSON.stringify(starts));
check('at full speed every rock starts at least 6.1 m earlier', starts[3].every((z, i) =>
  z >= 206 + 26 + 6.1 - [0, 0.45, 0.8][i] * 10));
await finish();
