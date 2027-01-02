import { Tester } from '../tests/tester';
import play from '../src/areas/roadside/playthrough';
import drive from '../src/areas/lake-road/playthrough';
import camp from '../src/areas/campground/playthrough';
import { sceneChoices } from '../src/engine/game';
import type { UnityHost } from '../src/host/unity';
declare const unityHost: UnityHost;
import { STORY, type AreaId } from '../src/story';
import { create as start } from './main';
import { initialViews, observe, viewOf, visitSceneViews, type View } from './views';

export async function create(area: AreaId) {
  const session = await start(area);
  return {
    ...session,
    scenePictures(picture: (view: View) => Promise<void>, failed: (scene: string, error: unknown) => void) {
      return visitSceneViews(session.game, (dt) => session.frame(dt, undefined, undefined, undefined, 1, false), (view) => {
        session.frame(0, undefined, undefined, view);
        return picture(view);
      }, failed);
    },
    async testAreas(onSample: (area: string) => void) {
      const steps: { area: string; step: string; ms: number }[] = [];
      const elapsed = unityHost.now.bind(unityHost);
      const started = elapsed();
      let frame = 0;
      let areaId = '';
      const t = new Tester(session.game, (dt) => {
        const area = session.game.area;
        const id = area.id === 'campground' && area.marked('slept') ? 'morning' : area.id;
        const shown = id !== areaId || ++frame % 24 === 0;
        if (shown) onSample(id);
        session.frame(dt, undefined, undefined, undefined, 1, shown);
        if (id !== areaId) {
          areaId = id;
          steps.push({ area: id, step: 'elapsed at entry', ms: elapsed() - started });
        }
      });
      const until = t.until.bind(t);
      t.until = async (what, ready, seconds) => {
        const started = elapsed();
        const area = t.area.id === 'campground' && t.area.marked('slept') ? 'morning' : t.area.id;
        try { await until(what, ready, seconds); }
        finally { steps.push({ area, step: what, ms: elapsed() - started }); }
      };
      t.through.add('lake-road');
      t.through.add('campground');
      t.through.add('dream');
      try {
        await play(t);
        await t.until('entering the drive', () => t.area.id === 'lake-road', 30);
        await drive(t);
        await t.until('entering the campground', () => t.area.id === 'campground', 30);
        await camp(t, true);
        const leftFor = t.leftFor;
        for (const id of ['roadside', 'lake-road', 'campground', 'dream'] as const) t.through.add(id); // a playthrough may have closed its own way
        const menu: { area: string; ms: number }[] = [];
        for (const [scene] of sceneChoices) {
          const prior = t.area;
          const expected = scene === 'morning' ? 'campground' : scene;
          const opened = elapsed();
          t.game.toggleMenu();
          const scenes = t.game.menu?.selectables.find(({ name }) => name === 'scenes');
          if (!scenes) throw new Error('Missing Scenes menu');
          scenes.action();
          const jump = t.game.menu?.selectables.find(({ name }) => name === `jump.${scene}`);
          if (!jump) throw new Error(`Missing scene choice ${scene}`);
          jump.action();
          // Loading takes real time, in which many of the test's frames go by.
          await until(`menu jump to ${scene}`, () => t.area !== prior && t.area.id === expected && t.game.fadeOpacity === 0, 300);
          if (t.game.menu || t.game.progress.marked('campground.slept') !== (scene === 'morning'))
            throw new Error(`Wrong checkpoint after selecting ${scene}`);
          menu.push({ area: scene, ms: elapsed() - opened });
        }
        return { leftFor, steps, menu };
      } catch (error) {
        const area = t.area;
        const road = area.id === 'lake-road' ? {
          stream: area.find('camp_stream'), drive: area.find('drive'), truck: area.truck?.position.toArray(),
        } : undefined;
        throw new Error(JSON.stringify({ steps, error: String(error), road,
          feet: t.game.player.feet().toArray(), yaw: t.game.player.camera.rotation.y, crouched: t.game.player.crouched }));
      }
    },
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
