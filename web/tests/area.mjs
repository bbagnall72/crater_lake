// Checks one area, or all of them: node tests/area.mjs roadside
// Every area gets the same checks, and its playthrough.ts has to finish the story of the area.
import fs from 'fs';
import { launch } from './lib.mjs';

const MOST_DRAWS = 350; // more than this and the Quest 3 cannot keep up
const all = fs.readdirSync('src/areas').filter((id) => id !== 'test-room' && fs.existsSync(`src/areas/${id}/index.ts`));
const ids = process.argv[2] ? process.argv.slice(2) : all;
const { open, check, finish } = await launch(Number(process.env.PORT) || 5263);

async function checkArea(id) {
  const page = await open(`?area=${id}`, 960, 600);
  const r = await page.evaluate(async (id) => {
    const { game } = window;
    const { renderer, player } = game;
    renderer.setAnimationLoop(null);
    const out = { moved: [], silent: [], draws: 0 };
    const { Tester } = await import('/tests/tester.ts');
    const { storyArea } = await import('/src/story.ts');
    const { Dialogue, clipName } = await import('/src/engine/dialogue.ts');
    const t = new Tester(game);
    const story = storyArea(id);
    if (!story) return { ...out, failed: `${id} is not in src/story.ts` };
    out.area = game.area.id;

    for (const [node, lines] of Object.entries(game.area.script)) {
      lines.forEach(({ who }, i) => { if (!Dialogue.hasClip(id, clipName(node, i, who))) out.silent.push(clipName(node, i, who)); });
    }
    const feet = player.feet();
    const before = new Map(game.area.physics.props.map((p) => [p, p.mesh.position.clone()]));
    await t.run(3);
    out.sank = feet.distanceTo(player.feet());
    for (const [prop, at] of before) {
      if (game.area.physics.props.includes(prop) && prop.mesh.position.distanceTo(at) > 0.12) out.moved.push(prop.name || prop.tag || 'a prop without a name');
    }
    for (let i = 0; i < 4; i++) {
      player.camera.rotation.set(0, (i * Math.PI) / 2, 0);
      player.camera.updateMatrixWorld(true);
      renderer.render(game.area.scene, player.camera);
      out.draws = Math.max(out.draws, renderer.info.render.calls);
    }

    try {
      let restarted = false;
      const restarting = game.restart().finally(() => { restarted = true; });
      await t.until('the area restarting', () => restarted, 30);
      await restarting;
      const play = (await import(`/src/areas/${id}/playthrough.ts`)).default;
      await play(t);
      await t.run(1);
    } catch (e) {
      out.failed = `${e.message} (at ${game.area.time.toFixed(0)} s, ${player.feet().toArray().map((n) => n.toFixed(1))})`;
    }
    out.leftFor = t.leftFor;
    out.wrongExit = !!t.leftFor && !story.exits.includes(t.leftFor);
    out.missingFlags = story.sets.filter((f) => !game.progress.has(f));
    const taken = game.area.physics.props.filter((p) => p.item && p.taken).map((p) => p.item);
    out.missingItems = story.gives.filter((i) => !game.progress.sack.includes(i) && !taken.includes(i));
    out.seconds = game.area.time;
    return out;
  }, id);
  check(`${id}: the player stands on the floor at the start`, r.area === id && r.sank < 0.1, `moved ${r.sank?.toFixed(2)} m`);
  check(`${id}: loose objects stay put until touched`, !r.moved.length, r.moved.join(', '));
  check(`${id}: every spoken line has a voice clip`, !r.silent.length, r.silent.length ? `run "npm run voices": ${r.silent.join(', ')}` : '');
  check(`${id}: at most ${MOST_DRAWS} draws a frame`, r.draws <= MOST_DRAWS, `${r.draws}`);
  check(`${id}: can be played to the end`, !r.failed, r.failed ?? `${r.seconds.toFixed(0)} s of game time`);
  check(`${id}: sets its story flags and gives its items`, !r.missingFlags?.length && !r.missingItems?.length, [...(r.missingFlags ?? []), ...(r.missingItems ?? [])].join(', '));
  check(`${id}: leads to an area listed in story.ts`, !r.wrongExit && (!!r.leftFor || id === 'endings'), `${r.leftFor}`);
  await page.close();
}

// A few at a time: the areas do not depend on each other, but the machine has only a few cores.
const queue = [...ids];
const jobs = Math.min(queue.length, Math.max(1, Number(process.env.TEST_JOBS) || 3));
await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) await checkArea(queue.shift()); }));
await finish();
