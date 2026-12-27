import type { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { curve, on, plain, steps } from '../objects/truckInside';

const TONE = 1.2;
/** Points of the picture where the panel changes, from the front of the door to its back, and from the bottom up. */
const COLUMNS = [857, 846, 828, 816, 750, 662, 652, 640, 598, 586, 560, 530, 500, 480, 460, 420, 300, 176, 156, 136, 112, 96];
const ROWS = [667, 655, 630, 580, 566, 556, 520, 504, 490, 470, 432, 420, 380, 336, 322, 314, 262, 252, 244, 200, 150, 118];
/** The upper edge of the panel on the picture. In the truck it is level, so the part over 250 is stretched up to 118. */
const EDGE = curve([[96, 122], [300, 126], [410, 140], [440, 154], [480, 172], [520, 182], [776, 186], [857, 188]]);
const onPicture = (x: number, level: number) => (level < 250 ? EDGE(x) + ((level - 118) / 132) * (250 - EDGE(x)) : level);
const inside = (n: number, low: number, high: number) => n >= low && n <= high;

/** How far the panel stands out from the door there, in metres. */
function deep(x: number, y: number) {
  if (x > 855 || x < 97 || y > 665) return 0.002;
  if (y >= 566) return y > 640 ? 0.03 : 0.05;               // the lower edge, which bulges
  if (y >= 504) return inside(x, 170, 820) ? 0.014 : 0.05;  // the pocket
  if (inside(x, 656, 820) && y > 320) return 0.027;         // the speaker
  if (x > 650) return 0.022;
  if (inside(y, 252, 316) && x < 482 && x > 134) return 0.078; // the armrest
  if (y > 320) {
    const slant = 480 + (y - 336) * 0.5;
    if (inside(x, slant, 588) && y < 430) return 0.012;     // where the hand goes in
    return y > 488 ? 0.03 : x < 140 ? 0.03 : 0.056;         // the leather under it
  }
  return inside(x, 480, 582) ? 0.026 : 0.018;               // the wood, and the black part under the window
}

/** Metres along the door for a column. Its first part is hidden behind the end of the dashboard. */
export interface DoorSize { front: number; rear: number; inner: number; bottom: number; top: number }

const place = ({ front, rear, inner, bottom, top }: DoorSize) => (x: number, y: number, out: number): V3 => {
  return [inner - out, bottom + ((667 - y) / 549) * (top - bottom), front + ((857 - x) / 761) * (rear - front)];
};

/** The inside of a right-hand door, after docs/art_reference/00.truck door panel front driver.jpeg, without its silver handle. */
export function doorPanel(b: Builder, size: DoorSize) {
  const picture = on('door');
  const at = place(size);
  const [column, row] = [steps(COLUMNS), steps(ROWS)];
  b.surface(COLUMNS.length - 1, ROWS.length - 1, (u, t) => {
    const x = column(u);
    // The depth is that of the corners, and even between them.
    const [i, j] = [u * (COLUMNS.length - 1), t * (ROWS.length - 1)];
    const [a, c] = [Math.min(COLUMNS.length - 2, Math.floor(i + 1e-6)), Math.min(ROWS.length - 2, Math.floor(j + 1e-6))];
    const corner = (p: number, q: number) => deep(COLUMNS[p], ROWS[q]);
    const [low, high] = [0, 1].map((k) => corner(a, c + k) + (corner(a + 1, c + k) - corner(a, c + k)) * (i - a));
    return at(x, row(t), low + (high - low) * (j - c));
  }, { uvAt: (u, t) => { const x = column(u); return picture(x, onPicture(x, row(t))); }, tintAt: () => TONE });
  // The rail under the window closes it at the top.
  b.surface(4, 1, (u, t) => at(857 - 761 * u, 118, 0.002 + 0.016 * (1 - t)), { uv: plain, color: 0x2c2d30 });
}

/** The handle on the picture: where its middle is on the panel, and its size. */
const [LEFT, RIGHT, TOP, LOW] = [444, 653, 269, 319];
export function handlePlace(size: DoorSize): { pivot: V3; middle: V3; long: number } {
  const at = place(size);
  const pivot = at(RIGHT - 12, (TOP + LOW) / 2, 0.055);
  const middle = at((LEFT + RIGHT) / 2, (TOP + LOW) / 2, 0.075);
  return { pivot, middle, long: at(LEFT, 294, 0)[2] - at(RIGHT, 294, 0)[2] };
}

/** The silver handle of a right-hand door, measured from its pivot at the front end: it lies along +z, and -x is into the cab. */
export function doorHandle(b: Builder, long: number) {
  const picture = on('handle');
  const [half, back, thick] = [0.03, 0.008, 0.03];
  const soft = (n: number) => Math.sign(n) * Math.abs(n) ** 0.5;
  const along = steps([0, 0.03, 0.1, 0.5, 0.88, 0.97, 1]);
  const end = (z: number) => curve([[0, 0.45], [0.03, 0.8], [0.1, 1], [0.88, 1], [0.97, 0.88], [1, 0.6]])(z);
  // Once round it: the side toward the cab carries the picture.
  b.surface(6, 12, (u, v) => {
    const z = along(u);
    const a = -v * Math.PI * 2; // seen from outside, or it looks hollow
    return [-(thick / 2 - back) - soft(Math.cos(a)) * (thick / 2) * end(z), -soft(Math.sin(a)) * half * end(z), z * long - 0.014];
  }, {
    uvAt: (u, v) => { const y = soft(Math.sin(v * Math.PI * 2)); return picture(RIGHT - 3 - (RIGHT - LEFT - 6) * along(u), (TOP + LOW) / 2 - y * 23); },
    tintAt: (u, v) => TONE * 1.7 * (0.8 + 0.3 * Math.cos(v * Math.PI * 2)) * (u > 0.99 || u < 0.01 ? 0.8 : 1), gloss: 0.3,
  });
  for (const z of [0, 1]) b.surface(12, 1, (u, v) => {
    const a = (z ? 1 : -1) * u * Math.PI * 2;
    const r = end(z) * (1 - v * 0.999);
    return [-(thick / 2 - back) - soft(Math.cos(a)) * (thick / 2) * r, -soft(Math.sin(a)) * half * r, z * long - 0.014];
  }, { uv: plain, color: 0xb4b8ba, tintAt: () => TONE * 1.4 });
  // Its foot, which goes into the panel.
  b.box([0.04, 0.02, 0.024], [0.03, 0, 0.03], { uv: plain, color: 0x1a1b1d });
}
