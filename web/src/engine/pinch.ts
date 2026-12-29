import { Quaternion, Vector3 } from 'three';
import { turnOf, type Shape } from './shapes';

/**
 * How small or flat things are held between the tips of thumb and finger. `page`: by a lower corner, turned to the eyes like
 * something that is read; its thin side is y and its foot is +z. `bottom` uses the middle of that edge. `top`: by its upper end, with the rest pointing away.
 */
export type Pinch = 'page' | 'top' | 'bottom';
/** Metres from the edge that the fingers cover, and degrees that a page leans back. */
const [EDGE, LEAN] = [0.013, 58];

/** The place on it that is between the fingers, and how it is turned in the hand. */
export function pinchOf(kind: Pinch, { box = [0, 0, 0], cylinder }: Shape, side: 'left' | 'right'): { at: Vector3; turn: Quaternion } {
  const way = side === 'left' ? -1 : 1;
  if (kind === 'page') return { at: new Vector3(way * (box[0] / 2 - EDGE), 0, box[2] / 2 - EDGE), turn: turnOf([LEAN, way * 8, 0]) };
  if (kind === 'bottom') return { at: new Vector3(0, box[1] / 2, box[2] / 2 - EDGE), turn: turnOf([LEAN, 0, 0]) };
  const high = cylinder?.[1] ?? box[1];
  return { at: new Vector3(0, high / 2 - EDGE, 0), turn: new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), new Vector3(-way * 0.35, -0.35, -0.87).normalize()) };
}
