import type { Drawing } from '../../../engine/build';
import { THINGS } from '../layout';
import type { Sheet } from './model';
import { modelKey, modelSteps, placedModel, type PreparedModels } from './prepare';

self.onmessage = ({ data: dark }: MessageEvent<boolean>) => {
  const models: PreparedModels = new Map();
  const buffers: ArrayBuffer[] = [];
  // Keep double precision for the placement and tree shade that still run before the final geometry conversion.
  const pack = (drawing: Drawing) => {
    const packed = {
      positions: new Float64Array(drawing.positions), normals: new Float64Array(drawing.normals),
      uvs: new Float64Array(drawing.uvs), colors: new Float64Array(drawing.colors),
      gloss: new Float64Array(drawing.gloss), indices: new Uint32Array(drawing.indices),
    };
    for (const array of Object.values(packed)) buffers.push(array.buffer);
    return packed;
  };
  for (const [name, spots] of Object.entries(THINGS)) for (const [i, [, , turn]] of spots.entries()) {
    const variant = placedModel(name, i, dark);
    const key = modelKey(variant, turn);
    store(variant, turn, key);
  }
  for (const name of ['washroom_door_women', 'washroom_door_men', 'bed_cover']) store(name, 0, modelKey(name, 0));
  self.postMessage(models, { transfer: buffers });

  function store(name: string, turn: number, key: string) {
    if (models.has(key)) return;
    const steps = modelSteps(name, turn);
    let step = steps.next();
    while (!step.done) step = steps.next();
    const { looks, blocks, interior, outsideRoof } = step.value;
    const packed: Partial<Record<Sheet, Drawing>> = {};
    for (const [sheet, drawing] of Object.entries(looks) as [Sheet, Drawing][]) packed[sheet] = pack(drawing);
    models.set(key, { looks: packed, blocks, interior: interior && pack(interior), outsideRoof: outsideRoof && pack(outsideRoof) });
  }
};
