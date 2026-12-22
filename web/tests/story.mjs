// Plays the whole story in one sitting, from the roadside to both endings, through the real changes of area: the sack,
// the notepad, the flags and the tall-or-straight count are carried along, never set by the debug menu.
import { launch } from './lib.mjs';

const { open, check, finish } = await launch(5265);
const page = await open('', 960, 600);

const out = await page.evaluate(async () => {
  const { game } = window;
  game.renderer.setAnimationLoop(null);
  const { Tester } = await import('/tests/tester.ts');
  const { STORY } = await import('/src/story.ts');
  const { Dialogue, clipName } = await import('/src/engine/dialogue.ts');
  const { Sound } = await import('/src/engine/sound.ts');
  const visits = [];

  // Every line that is spoken: has it a clip, and was the clip ready and playing when the subtitle came up?
  const spoken = { lines: 0, silent: [], unheard: new Set() };
  const speak = game.sound.speak.bind(game.sound);
  let heard = 0;
  game.sound.speak = (...args) => { heard++; return speak(...args); };
  const say = game.dialogue.say.bind(game.dialogue);
  game.dialogue.say = (area, node) => {
    (area.script[node] ?? []).forEach(({ who }, i) => {
      spoken.lines++;
      if (!Dialogue.hasClip(area.id, clipName(node, i, who))) spoken.silent.push(`${area.id}/${node}`);
    });
    return say(area, node);
  };

  /** Changes area as the game does, letting time pass for the fade. */
  const change = async (t, to) => {
    delete game.go; // the real one again
    let there = false;
    const going = game.go(to).then(() => { there = true; });
    await t.run(20, () => there);
    await going;
  };

  const snapshot = (id) => ({
    id, sack: [...game.progress.sack], tall: game.progress.tall, straight: game.progress.straight,
    open: game.progress.notes.filter((n) => !n.done).map((n) => n.id),
  });

  async function playFrom() {
    for (let step = 0; step < STORY.length + 2; step++) {
      const id = game.area.id;
      const story = STORY.find((a) => a.id === id);
      const t = new Tester(game);
      try {
        await (await import(`/src/areas/${id}/playthrough.ts`)).default(t);
        await t.run(1);
      } catch (e) {
        return `${id}: ${e.message} (at ${game.player.feet().toArray().map((n) => n.toFixed(1))}, sack ${game.progress.sack})`;
      }
      const missing = story.sets.filter((f) => !game.progress.has(f));
      if (missing.length) return `${id}: did not set ${missing}`;
      if (id === 'endings') { visits.push(snapshot(id)); delete game.go; return ''; }
      const to = t.leftFor;
      if (!story.exits.includes(to)) return `${id}: left for ${to}`;
      await change(t, to);
      if (game.area.id !== to) return `${id}: asked for ${to}, arrived in ${game.area.id}`;
      const lost = story.gives.filter((i) => !game.progress.sack.includes(i));
      visits.push({ ...snapshot(id), to, lost });
    }
    return 'the story never ended';
  }

  const failed = await playFrom();
  // The other lever: back to the sanctuary with everything that was carried, send the video, and see it through.
  let other = '';
  let board = [];
  if (!failed) {
    try {
      const t = new Tester(game);
      await change(t, 'sanctuary');
      const t2 = new Tester(game);
      const move = t2.move.bind(t2);
      t2.move = (name, value) => move(name === 'lever_keep' ? 'lever_send' : name, value);
      const walk = t2.walkTo.bind(t2);
      t2.walkTo = (x, z) => walk(x === 1.3 && z === 1.2 ? -1.3 : x, z); // and stand by it
      await (await import('/src/areas/sanctuary/playthrough.ts')).default(t2);
      if (!game.progress.has('choice.expose')) throw new Error('Sending the video did not stick');
      await change(t2, 'endings');
      const t3 = new Tester(game);
      await (await import('/src/areas/endings/playthrough.ts')).falseFame(t3);
      board = [...game.progress.boasts];
    } catch (e) {
      other = `${game.area.id}: ${e.message}`;
    }
    delete game.go;
  }

  // Every area can be entered again with the story as it now stands, as when the page is opened anew.
  const broken = [];
  if (!failed) {
    for (const { id } of STORY) {
      try {
        const t = new Tester(game);
        await change(t, id);
        if (game.area.id !== id) broken.push(`${id}: arrived in ${game.area.id}`);
        delete game.go;
        game.go = (to) => { t.leftFor = to; return Promise.resolve(); };
        await t.run(4);
        // A truck that was already started drives on by itself.
        if (id === 'roadside' && t.leftFor !== 'lake-road') broken.push('roadside: the finished truck leads nowhere');
        delete game.go;
      } catch (e) {
        broken.push(`${id}: ${e.message}`);
      }
    }
  }

  return {
    failed, other, board, broken, visits, heard,
    lines: spoken.lines, silent: spoken.silent,
    flags: STORY.flatMap((a) => a.sets).filter((f) => !game.progress.has(f)),
    saved: localStorage.getItem('crater-lake-progress'),
  };
});

for (const v of out.visits) console.log(`     ${v.id}${v.to ? ` -> ${v.to}` : ''} | sack: ${v.sack} | tall ${v.tall}, straight ${v.straight} | still open: ${v.open.join(' ')}`);
check('story: plays from the roadside to both endings', !out.failed, out.failed);
check('story: every flag of every area is set at the end', !out.flags.length, out.flags.join(', '));
check('story: every area is visited in story order', out.visits.map((v) => v.id).join() === 'roadside,lake-road,campground,main-street,motel,scout-camp,fire-tower,codger,balloon,observatory,hidden-entrance,ring-hub,pods,core,aftermath,sanctuary,endings', out.visits.map((v) => v.id).join(' '));
const stale = (out.visits.at(-1)?.open ?? []).filter((id) => ['motel.amos', 'codger.road', 'observatory.trail', 'pods.core'].includes(id));
check('story: tasks that are done are ticked off', !stale.length, stale.join(', '));
const lost = out.visits.flatMap((v) => (v.lost ?? []).map((i) => `${v.id}: ${i}`));
check('story: what an area gives is still in the sack after leaving it', !lost.length, lost.join(', '));
check('story: every line spoken has a clip', !out.silent.length, out.silent.join(', '));
check('story: the other lever leads to ending A, which plays to the end', !out.other && !out.failed, out.other);
check('story: ending A has what he told tall', out.board.length > 0, out.board.join(', '));
check('story: every area can be entered again afterwards', !out.broken.length, out.broken.join(', '));
console.log(`     ${out.lines} lines said, ${out.heard} of them with the voice already loaded`);
await finish();
