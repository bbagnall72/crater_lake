import { BufferAttribute, BufferGeometry } from 'three';
import type { Outdoors } from './index';
import type { TruckParts } from './geometry';
import type { BakeRequest, GeometryData } from './geometry.worker';
import type { DoorName } from './doors';
import type { SwitchLook } from './doorControls';

export function prepareTruckGeometry({ sun, weather, detailsWithin = 0 }: Omit<Outdoors, 'daylight'>) {
  return new Promise<TruckParts | undefined>((resolve) => {
    const worker = new Worker(new URL('./geometry.worker.ts', import.meta.url), { type: 'module' });
    type Result = { geometries: Record<string, GeometryData>; switches: [DoorName, SwitchLook['spans']][]; nubs: TruckParts['nubs'] };
    worker.onmessage = ({ data }: MessageEvent<Result>) => {
      worker.terminate();
      const geometries = Object.fromEntries(Object.entries(data.geometries).map(([name, { attributes, index }]) => {
        const geometry = new BufferGeometry();
        for (const [key, { array, itemSize, normalized }] of Object.entries(attributes)) {
          geometry.setAttribute(key, new BufferAttribute(array, itemSize, normalized));
        }
        geometry.setIndex(new BufferAttribute(index, 1));
        return [name, geometry];
      }));
      const switches = Object.fromEntries(data.switches.map(([name, spans]) => {
        const key = `switch:${name}`;
        const geometry = geometries[key];
        delete geometries[key];
        return [name, { geometry, spans }];
      }));
      resolve({ ...geometries, nubs: data.nubs, bodySections: [], switches } as unknown as TruckParts);
    };
    worker.onerror = () => { worker.terminate(); resolve(undefined); };
    const data: BakeRequest = {
      sun, detailsWithin, weather: { sun: weather.sun.toArray(), sky: weather.sky.toArray(), ground: weather.ground.toArray() },
    };
    worker.postMessage(data);
  });
}
