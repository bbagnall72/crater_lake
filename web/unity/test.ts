import { Tester } from '../tests/tester';
import play from '../src/areas/roadside/playthrough';
import { STORY, type AreaId } from '../src/story';
import { create as start } from './main';
import { initialViews, observe, viewOf, type View } from './views';

export async function create(area: AreaId) {
  const session = await start(area);
  return {
    ...session,
    async test(picture?: (view: View) => Promise<void>) {
      const t = new Tester(session.game, session.frame);
      const take = picture && ((name: Parameters<typeof observe>[1]) => observe(t, name, async (view) => {
        session.frame(0, undefined, undefined, view);
        await picture(view);
        // The app draws with the switches of its menu, which the other pictures leave alone.
        if (name === 'flashlight') for (const setting of ['quest3', 'quest2', 'browser']) {
          await picture({ ...view, setting });
          const yard = viewOf('yard');
          session.frame(0, undefined, undefined, yard);
          await picture({ ...yard, setting });
          session.frame(0, undefined, undefined, view);
        }
      }));
      if (take) for (const view of initialViews) await take(view);
      await play(t, take);
      await t.run(1);
      const flags = [...new Set(STORY.flatMap((step) => [...step.sets]))].filter((flag) => session.game.progress.has(flag));
      return { leftFor: t.leftFor, time: t.area.time, flags };
    },
  };
}
