import { terrainLand, terrainStones, terrainWater } from './terrainGeometry';
import type { BufferAttribute, BufferGeometry } from 'three';

function finish(steps: Generator<void, BufferGeometry>) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  const geometry = step.value;
  const attributes = Object.fromEntries(Object.entries(geometry.attributes).map(([name, attribute]) => {
    const { array, itemSize } = attribute as BufferAttribute;
    return [name, { array, itemSize }];
  }));
  return { attributes, index: geometry.index!.array };
}

const surfaces = { land: finish(terrainLand()), stones: finish(terrainStones()), water: finish(terrainWater()) };
export type TerrainData = typeof surfaces;
const arrays = Object.values(surfaces).flatMap(({ attributes, index }) => [index, ...Object.values(attributes).map(({ array }) => array)]);
self.postMessage(surfaces, { transfer: arrays.map(({ buffer }) => buffer as ArrayBuffer) });
