// Takes pictures of an area: node tests/look.mjs roadside "2,1.6,5,90" "0,8,12,0,-30"
// Each view is x, y, z, then degrees to turn (0 is north, 90 is west) and to look up, and how wide to look (70). Without
// views it shows the start.
import { launch } from './lib.mjs';

const [id, ...views] = process.argv.slice(2);
const { open, finish } = await launch(Number(process.env.PORT) || 5264);
const page = await open(`?area=${id}`, 1100, 700);
await page.addStyleTag({ content: '#start, #hint { display: none !important }' });
for (const [i, view] of (views.length ? views : ['']).entries()) {
  await page.evaluate((view) => {
    const { renderer, player, area } = game;
    renderer.setAnimationLoop(null);
    if (!view) for (let i = 0; i < 100; i++) game.update(1 / 72);
    const camera = new player.camera.constructor(70, player.camera.aspect, 0.05, 260);
    player.camera.getWorldPosition(camera.position);
    player.camera.getWorldQuaternion(camera.quaternion);
    if (view) {
      const [x, y, z, turn = 0, up = 0, wide = 70] = view.split(',').map(Number);
      camera.fov = wide;
      camera.updateProjectionMatrix();
      camera.position.set(x, y, z);
      // Whatever depends on where the player is comes along.
      player.placeAt(new camera.position.constructor(x, 0, z), turn);
      for (let i = 0; i < 20; i++) game.update(1 / 72);
      camera.rotation.set((up * Math.PI) / 180, (turn * Math.PI) / 180, 0, 'YXZ');
    }
    renderer.render(area.scene, camera);
  }, view);
  const path = `tests/out/${id}-${i + 1}.png`;
  await page.screenshot({ path });
  console.log(path);
}
await finish();
