import type { Drawing } from '../../../engine/build';
import { MUSIC, NEIGHBOR } from '../layout';
import { MODELS as BAGS } from './bags';
import { MODELS as BUILDINGS } from './buildings';
import { MODELS as CAMPER } from './camper';
import { MODELS as CAMPING, sitePost } from './camping';
import { MODELS as LAKESIDE } from './lakeside';
import { lightModelSteps } from './light';
import type { Model, Models, Sheet } from './model';
import { MODELS as OFFICE } from './office';
import { entrance, MODELS as WASHROOM } from './washroom';

const ALL: Models = { ...BAGS, ...BUILDINGS, ...CAMPER, ...CAMPING, ...LAKESIDE, ...OFFICE, ...WASHROOM,
  washroom_door_women: () => entrance(true), washroom_door_men: () => entrance(false),
};
const lit = new Map<string, Model>();

export type PreparedModel = {
  looks: Partial<Record<Sheet, Drawing>>;
  blocks: Model['blocks'];
  interior?: Drawing;
  outsideRoof?: Drawing;
};
export type PreparedModels = Map<string, PreparedModel>;

export const modelKey = (name: string, turn: number) => `${name} ${turn}`;
export const placedModel = (name: string, number: number, dark: boolean) =>
  dark && name === MUSIC.name && number === MUSIC.number ? 'trailer_widow' :
  dark && name === NEIGHBOR.name && number === NEIGHBOR.number ? 'trailer_neighbor' : name;

export function* modelSteps(name: string, turn: number) {
  const key = modelKey(name, turn);
  let model = lit.get(key);
  if (!model) {
    const post = name.match(/^post_(\d+)$/);
    const draw = post ? () => sitePost(Number(post[1])) : ALL[name];
    if (!draw) throw new Error(`There is no model called ${name}`);
    model = draw();
    yield;
    yield* lightModelSteps(model, turn);
    lit.set(key, model);
  }
  return model;
}
