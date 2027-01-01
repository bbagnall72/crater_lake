import { Tester } from '../tests/tester';
import play from '../src/areas/roadside/playthrough';
import { STORY, type AreaId } from '../src/story';
import { create as start } from './main';

export async function create(area: AreaId) {
  const session = await start(area);
  return {
    ...session,
    async test() {
      const t = new Tester(session.game, session.frame);
      await play(t);
      await t.run(1);
      const flags = [...new Set(STORY.flatMap((step) => [...step.sets]))].filter((flag) => session.game.progress.has(flag));
      return { leftFor: t.leftFor, time: t.area.time, flags };
    },
  };
}
