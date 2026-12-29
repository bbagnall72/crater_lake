import { Color, Vector3 } from 'three';
import { Baker, type Weather } from '../../../engine/bake';
import type { V3 } from '../../../engine/shapes';
import layout from '../layout.json';
import type { Model } from './model';

export const SUN = layout.sun as V3;
/** A clear summer afternoon among trees. */
export const WEATHER: Weather = { sun: new Color(0.94, 0.86, 0.68), sky: new Color(0.42, 0.48, 0.56), ground: new Color(0.24, 0.25, 0.15) };

/** The sun as something sees it that was turned by so many degrees. */
export const sunFor = (turn: number): V3 => new Vector3(...SUN).applyAxisAngle(new Vector3(0, 1, 0), (-turn * Math.PI) / 180).toArray();

/** Works out light and shade for a model that will be turned by so many degrees. It only knows its own shadow and the ground. */
export function lightModel(model: Model, turn: number): Model {
  const baker = new Baker(sunFor(turn), WEATHER);
  for (const { box, at, turn: way, unseen } of model.blocks) if (!unseen) baker.block(box, at, way);
  baker.block([60, 1, 60], [0, -0.5, 0]);
  const { glass, ...solid } = model.looks;
  for (const look of Object.values(solid)) look.shade(baker.light);
  model.interior?.shade(baker.light);
  model.outsideRoof?.shade(baker.light);
  glass?.shade((_, n) => 0.7 + 0.3 * Math.max(0, n.y));
  return model;
}
