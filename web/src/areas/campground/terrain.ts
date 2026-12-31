import { BufferAttribute, BufferGeometry } from 'three';
import type { TerrainData } from './terrain.worker';

export type Terrain = Record<keyof TerrainData, BufferGeometry>;

/** Transfer the large terrain buffers directly from the worker to the renderer's thread. */
export function prepareTerrain() {
  return new Promise<Terrain | undefined>((resolve) => {
    const worker = new Worker(new URL('./terrain.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<TerrainData>) => {
      worker.terminate();
      const terrain = {} as Terrain;
      for (const key of ['land', 'stones', 'water'] as const) {
        const surface = data[key];
        const geometry = new BufferGeometry();
        for (const [name, { array, itemSize }] of Object.entries(surface.attributes)) {
          geometry.setAttribute(name, new BufferAttribute(array, itemSize));
        }
        geometry.setIndex(new BufferAttribute(surface.index, 1));
        terrain[key] = geometry;
      }
      resolve(terrain);
    };
    worker.onerror = () => { worker.terminate(); resolve(undefined); };
  });
}
