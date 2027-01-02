import { Euler, Vector3 } from 'three';
import { Tester } from '../tests/tester';
import { assumeScene, type Game } from '../src/engine/game';

const views = {
  'shack-reference': [-5, 1.82, 9.2, -27, -5],
  ditch: [3, 1.7, 3, 30, -6],
  yard: [8, 1.7, 1.8, -15, -3],
  truck: [2.6, 1.7, -2.7, 83, -9],
  'shack-front': [12.3, 1.65, -2.2, 0, 0],
  road: [-2.4, 1.7, -12, -14, -2],
  hood: [1.4, 1.7, -5.1, 155, -20],
  'door-open': [12.3, 1.65, -3.4, 0, -3],
  'inside-day': [11.9, 1.65, -5.9, 5, -9],
  workbench: [14.4, 1.65, -8.25, -9, -20],
  flashlight: [14.6, 1.65, -6.9, -155, -14],
} as const;

export type ViewName = keyof typeof views;
export const initialViews: ViewName[] = ['shack-reference', 'ditch', 'yard', 'truck', 'shack-front', 'road'];
export type View = { name: string; x: number; y: number; z: number; yaw: number; pitch: number; fov: number; height: number; setting?: string; optional?: boolean };

export async function visitSceneViews(game: Game, advance: (dt: number) => void, take: (view: View) => void | Promise<void>,
  failed: (scene: string, error: unknown) => void) {
  const views = {
    'lake-road': [['windshield', 0, -5], ['side-window', 72, -4]],
    campground: [['arrival', 0, -4], ['campsite', -82, -5]],
    dream: [['flap', 0, -5], ['tent', 135, -7]],
    morning: [['cot', 0, -4], ['tent', -82, -5]],
  } as const;
  for (const scene of ['lake-road', 'campground', 'dream', 'morning'] as const) {
    try {
      assumeScene(game.progress, scene);
      await game.load(scene === 'morning' ? 'campground' : scene, false, false, scene === 'morning' ? 'dream' : undefined);
      advance(1 / 72);
      const feet = game.player.feet();
      for (const [name, turn, pitch] of views[scene]) {
        await take({ name: `${scene}-${name}`, x: feet.x, y: feet.y + 1.65, z: feet.z,
          yaw: game.area.start.turn + turn, pitch, fov: 70, height: 600, optional: true });
      }
      if (scene === 'campground' || scene === 'morning') {
        const night = scene === 'campground';
        await take({ name: night ? 'campground-beach-moon' : 'morning-lake', x: 26, y: 1.65, z: 31,
          yaw: night ? -143 : -153, pitch: night ? 22 : -4, fov: night ? 84 : 70, height: 600, optional: true });
      }
      if (scene === 'morning') {
        await take({ name: 'morning-campsite', x: feet.x + 3, y: feet.y + 1.4, z: feet.z + 6,
          yaw: 28, pitch: -4, fov: 70, height: 600, optional: true });
      }
      if (scene === 'dream') {
        const t = new Tester(game, advance);
        const state = game.area.find<{ phase: string }>('dream_state');
        await t.select('open_dream_flap');
        await t.until('the meadow opens', () => state.phase === 'reveal', 30);
        await t.run(8.5);
        const head = game.player.feet();
        await take({ name: 'dream-meadow', x: head.x, y: head.y + 1.65, z: head.z,
          yaw: game.area.start.turn, pitch: 2, fov: 70, height: 600, optional: true });
      }
    } catch (error) {
      failed(scene, error);
    }
  }
}

export function viewOf(name: ViewName): View {
  const [x, y, z, yaw, pitch] = views[name];
  const photo = name === 'shack-reference';
  return { name, x, y, z, yaw, pitch, fov: photo ? 41 : 70, height: photo ? 540 : 600 };
}

// The picture harness aims the game's own beam so both hosts show the same light.
export async function observe(t: Tester, name: ViewName, take: (view: View) => void | Promise<void>) {
  const view = viewOf(name);
  const beam = t.area.beam;
  const position = beam.position.clone(), target = beam.target.position.clone(), intensity = beam.intensity;
  if (name === 'flashlight') {
    beam.position.set(view.x + 0.2, view.y - 0.26, view.z);
    beam.target.position.copy(beam.position).add(new Vector3(0, 0, -1).applyEuler(
      new Euler(view.pitch * Math.PI / 180, view.yaw * Math.PI / 180, 0, 'YXZ')));
    // A frame is drawn for the picture, and the item in the backpack switches its beam off in it.
    Object.defineProperty(beam, 'intensity', { configurable: true, enumerable: true, get: () => 24, set: () => {} });
  }
  await take(view);
  if (name === 'flashlight') {
    beam.position.copy(position);
    beam.target.position.copy(target);
    Object.defineProperty(beam, 'intensity', { configurable: true, enumerable: true, writable: true, value: intensity });
  }
}
