import { Euler, Vector3 } from 'three';
import type { Tester } from '../tests/tester';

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
export type View = { name: ViewName; x: number; y: number; z: number; yaw: number; pitch: number; fov: number; height: number; setting?: string };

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
