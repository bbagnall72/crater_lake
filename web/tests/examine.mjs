// Things to look at in each area: every one has its line, can be pointed at from somewhere, and never gets in the way of taking.
import { launch } from './lib.mjs';

const { open, finish, check } = await launch(+(process.env.PORT ?? 5399));
for (const id of process.argv.length > 2 ? process.argv.slice(2) : ['roadside', 'lake-road', 'campground', 'main-street', 'motel', 'scout-camp', 'fire-tower', 'codger', 'balloon', 'observatory', 'hidden-entrance', 'ring-hub', 'pods', 'core', 'aftermath', 'sanctuary', 'endings', 'endings:fame']) {
  const page = await open(`?area=${id.split(':')[0]}`, 640, 400);
  // Area 17 has two sets: the starship, and the studio after sending the video.
  if (id === 'endings:fame') {
    await page.evaluate(() => { game.area.set('choice.expose', true); game.area.go('endings'); });
    await page.waitForFunction(() => game.area.find('endings').ending === 'fame');
  }
  const result = await page.evaluate(async () => {
    const { Raycaster, Vector3 } = await import('/@id/three');
    game.renderer.setAnimationLoop(null);
    const { area, player } = game;
    for (let i = 0; i < 30; i++) game.update(1 / 72);
    const pickup = game.area.id === 'lake-road' ? area.find('pickup') : null;
    if (pickup) { pickup.riding = false; player.ride(null); }
    area.scene.updateMatrixWorld(true);
    const looks = area.selectables.filter((s) => s.look);
    const hidden = [];
    for (const look of looks) {
      if (look.aimed || !look.enabled()) continue;
      const middle = look.object.getWorldPosition(new Vector3());
      let seen = false;
      // From all round, near and further off, at the height of somebody's eyes.
      for (const far of [0.8, 1.5, 3, 5, 8, 14, 40]) for (let a = 0; a < 16 && !seen; a++) for (const high of [1.6, middle.y + 0.3]) {
        if (far > look.range) continue;
        const from = new Vector3(middle.x + Math.cos(a * Math.PI / 8) * far, (middle.y < -3 ? 1.6 : Math.max(0.6, high)), middle.z + Math.sin(a * Math.PI / 8) * far);
        const hit = player.selectableAt(new Raycaster(from, middle.clone().sub(from).normalize()));
        seen ||= hit?.selectable === look;
      }
      if (!seen) hidden.push(look.name);
    }
    // What a scene opens with is said first, or it would come in between.
    for (let i = 0; i < 300; i++) { game.update(1 / 72); if (i % 10 === 0) await new Promise((done) => setTimeout(done, 5)); }
    game.dialogue.stop();
    looks.find((l) => l.enabled()).action();
    // Its voice may still be on the way.
    for (let i = 0; i < 300 && !game.dialogue.subtitle; i++) { game.update(1 / 72); await new Promise((done) => setTimeout(done, 5)); }
    return { count: looks.length, hidden, spoke: game.dialogue.subtitle.startsWith('Wally') };
  });
  check(`${id}: things to look at`, result.count >= 3 && !result.hidden.length, `${result.count}, not to be pointed at: ${result.hidden.join(', ') || 'none'}`);
  check(`${id}: Wally says something about it`, result.spoke);
}
await finish();
