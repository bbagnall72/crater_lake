import type { V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { dressFlight } from './crowFlight';

export const CROW_UV: [number,number,number,number] = [0,0,.5,1];

/** Outlines of the crow, traced from its two pictures. For each place from the beak to the tail: top, bottom, and how wide. */
const OUTLINE: [x: number, top: number, bottom: number, wide: number][] = [
  [312, 370, 388, 13], [332, 363, 390, 22], [352, 354, 409, 44], [372, 346, 440, 64], [392, 346, 478, 93], [412, 356, 520, 131], [432, 377, 552, 145], [452, 405, 574, 154],
  [472, 418, 583, 144], [492, 432, 586, 142], [512, 448, 585, 134], [532, 466, 577, 124], [552, 480, 579, 113], [572, 495, 583, 97], [592, 511, 588, 82], [612, 540, 595, 77], [632, 555, 608, 83], [652, 567, 621, 89], [672, 610, 625, 78],
];
/** From the pixels of the picture to metres: a crow is about 45 cm long. */
const PIXEL = 0.45 / 360;
/** The head and the rest of it, up to here. */
const NECK = 392;
/** Where the feet are on the picture. */
const [FEET, STAND] = [500, 640];

/** One crow. It looks along +x and stands on 0. The head is a part of its own, so that it can turn. */
export function drawCrow() {
  const at = (x: number) => (FEET - x) * PIXEL;
  const up = (y: number) => (STAND - y) * PIXEL;
  const [left, top, wide, high] = CROW_UV;
  // The picture is a cut of 400 by 332 points from 292, 340 on, on a square of 512.
  const look = (x: number, y: number): [number, number] => [left + ((x - 292) / 400) * wide, top + ((y - 340) / 332) * 0.83 * high];
  const loft = (rings: typeof OUTLINE, builder: Builder) => {
    const pick = (u: number) => {
      const t = Math.min(u * (rings.length - 1), rings.length - 1 - 1e-6);
      const i = Math.floor(t);
      return rings[i].map((n, k) => n + (rings[i + 1][k] - n) * (t - i));
    };
    builder.surface(rings.length - 1, 8, (u, v) => {
      const [x, t, b, w] = pick(u);
      const a = v * Math.PI * 2;
      const s = Math.sin(a);
      return [at(x), up((t + b) / 2) - Math.cos(a) * ((b - t) / 2) * PIXEL, -s * Math.abs(s) ** -0.15 * (w / 2) * PIXEL || 0];
    }, { uvAt: (u, v) => { const [x, t, b] = pick(u); return look(x, (t + b) / 2 + Math.cos(v * Math.PI * 2) * ((b - t) / 2) * 0.9); }, tintAt: (_, v) => 1.15 - 0.45 * Math.cos(v * Math.PI * 2) });
    return builder;
  };
  const head = loft([[300, 379, 383, 3], ...OUTLINE.filter(([x]) => x <= NECK), [404, 366, 470, 60]], new Builder());
  // The neck runs on under the head, so that nothing opens when it turns.
  const torso: typeof OUTLINE = [[366, 396, 430, 26], [380, 372, 462, 72], ...OUTLINE.filter(([x]) => x >= NECK), [684, 622, 628, 60]];
  const body = loft(torso, new Builder());
  const flying = dressFlight(loft(torso, new Builder()), look);
  const dark = () => look(470, 500);
  for (const side of [-1, 1]) {
    body.pipe([[-0.005, 0.085, side * 0.028], [0.005, 0.04, side * 0.03], [0, 0.004, side * 0.03]], 0.006, { sides: 4, uv: dark, color: 0x7d7d80 });
    for (const [toe, long] of [[-0.5, 0.045], [0, 0.05], [0.5, 0.045], [Math.PI, 0.035]]) {
      body.pipe([[0, 0.006, side * 0.03], [Math.cos(toe) * long * 0.6, 0.009, side * 0.03 + Math.sin(toe) * long * 0.6], [Math.cos(toe) * long, -0.002, side * 0.03 + Math.sin(toe) * long]], 0.0045, { sides: 3, uv: dark, color: 0x7d7d80 });
    }
  }
  return { body, head, flying, look };
}
/** The head turns about this point. */
export const TURNS: V3 = [(FEET - 398) * PIXEL, 0, 0];

