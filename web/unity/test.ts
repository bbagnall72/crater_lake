import { Tester } from '../tests/tester';
import play from '../src/areas/roadside/playthrough';
import { STORY, type AreaId } from '../src/story';
import { create as start } from './main';
import { initialViews, observe, type View } from './views';

export async function create(area: AreaId) {
  const session = await start(area);
  return {
    ...session,
    async test(picture?: (view: View) => Promise<void>) {
      const t = new Tester(session.game, session.frame);
      const take = picture && ((name: Parameters<typeof observe>[1]) => observe(t, name, async (view) => {
        session.frame(0, undefined, undefined, view);
        await picture(view);
      }));
      if (take) for (const view of initialViews) await take(view);
      await play(t, take);
      await t.run(1);
      const flags = [...new Set(STORY.flatMap((step) => [...step.sets]))].filter((flag) => session.game.progress.has(flag));
      return { leftFor: t.leftFor, time: t.area.time, flags };
    },
  };
}
