import { Mesh } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { PICTURES, THINGS } from './pictures';

/** How far right of the middle of the road the signs stand, and how high they hang. */
const PLACE = [2.95, 1.9] as const;
export const white = (): Builder => { const [x, y, w, h] = THINGS.white; return new Builder(() => [x + w / 2, y + h / 2]); };

/** A post of steel with holes in it, as signs along the road have. It stands on 0 and looks to the south. */
export function steelPost(tall: number): Builder {
  const post = white();
  post.box([0.05, tall + 0.1, 0.012], [0, tall / 2 - 0.05, 0], { color: 0x9aa29c });
  for (const side of [-1, 1]) post.box([0.012, tall + 0.1, 0.028], [side * 0.025, tall / 2 - 0.05, -0.014], { color: 0x848c87 });
  for (let y = 0.15; y < tall; y += 0.09) post.box([0.012, 0.022, 0.002], [0, y, 0.0065], { color: 0x3a3f3c });
  return post;
}

/** The same green sign three times, with the same bullet hole. It says something else whenever nobody looks. */
export function addSign(area: Area, daylight: Daylight, z: number, first: string, after: string): { flip(): void } {
  const [x, y] = PLACE;
  const turn = -14;
  const group = area.group([x, 0, z], turn);
  const board = steelPost(2.2);
  board.box([1.56, 0.68, 0.01], [0, y, 0.012], { color: 0x9aa09b }).box([1.56, 0.68, 0.002], [0, y, 0.0185], { color: 0xe9ece6 }).box([1.5, 0.62, 0.002], [0, y, 0.021], { color: 0x1f5a3c });
  group.add(new Mesh(board.build(), daylight.paint({ map: PICTURES.things })));
  const panel = area.sign({ parent: group, at: [0, y, 0.026], width: 1.46, height: 0.58, paper: '#1f5a3c', ink: '#f1f3ec', line: 0.19, centred: true }, first);
  const hole = white().rod(0.032, 0.004, [0.52, y + 0.17, 0.029], { turn: [90, 0, 0], sides: 9, color: 0xb9bdb8 }).rod(0.017, 0.006, [0.52, y + 0.17, 0.03], { turn: [90, 0, 0], sides: 9, color: 0x0c0e0c });
  group.add(new Mesh(hole.build(), daylight.paint({ map: PICTURES.things })));
  return { flip: () => panel.write(after) };
}
