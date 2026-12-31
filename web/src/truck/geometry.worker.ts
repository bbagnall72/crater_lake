import { BufferGeometry, Color, type BufferAttribute } from 'three';
import type { V3 } from '../engine/area';
import { prepareParts } from './geometry';

export type BakeRequest = { sun: V3; weather: { sun: number[]; sky: number[]; ground: number[] }; detailsWithin: number };

function bufferData(geometry: BufferGeometry) {
  const attributes = Object.fromEntries(Object.entries(geometry.attributes).map(([name, value]) => {
    const { array, itemSize, normalized } = value as BufferAttribute;
    return [name, { array, itemSize, normalized }];
  }));
  return { attributes, index: geometry.index!.array };
}

export type GeometryData = ReturnType<typeof bufferData>;

self.onmessage = ({ data }: MessageEvent<BakeRequest>) => {
  const weather = {
    sun: new Color().fromArray(data.weather.sun),
    sky: new Color().fromArray(data.weather.sky),
    ground: new Color().fromArray(data.weather.ground),
  };
  const steps = prepareParts({ ...data, weather }, false, false);
  let step = steps.next();
  while (!step.done) step = steps.next();
  const geometries: Record<string, GeometryData> = {};
  for (const [name, value] of Object.entries(step.value)) {
    if (value instanceof BufferGeometry) geometries[name] = bufferData(value);
  }
  const switches = Object.entries(step.value.switches).map(([name, { geometry, spans }]) => {
    geometries[`switch:${name}`] = bufferData(geometry);
    return [name, spans] as const;
  });
  const arrays = Object.values(geometries).flatMap(({ attributes, index }) => [index, ...Object.values(attributes).map(({ array }) => array)]);
  self.postMessage({ geometries, switches, nubs: step.value.nubs }, { transfer: arrays.map(({ buffer }) => buffer as ArrayBuffer) });
};
