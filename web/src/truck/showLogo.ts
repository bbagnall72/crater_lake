import { Builder } from '../engine/build';
import { HOOD, hoodFront, sideAt } from './shape';
import { hoodPoint } from './hood';
import logo from '../art/show_logo.webp?url';
import { loadPictures } from '../engine/art';

/** "True-ish Tales", Wally's show: drawn by tools/art/show_logo.mjs. */
export const { logo: LOGO } = await loadPictures({ logo });

/** Where the round one and the long one are on it: left, top, width and height of its 1024 dots. */
const PARTS = { emblem: [6, 6, 708, 708], words: [2, 730, 1020, 286] };
/** How high the long one is for its width. */
const WORDS = PARTS.words[3] / PARTS.words[2];
const onLogo = (name: keyof typeof PARTS) => (u: number, v: number): [number, number] => {
  const [x, y, w, h] = PARTS[name];
  return [(x + u * w) / 1024, (y + (1 - v) * h) / 1024];
};

/** The logo of the show on the paint, a hair in front of it: on both front doors, the hood and the tailgate. The hood is measured from its hinge line. */
export function drawLogos(): Record<'front_left' | 'front_right' | 'hood' | 'tailgate', Builder> {
  const [across, FAR] = [0.45, 0.003];
  const onDoor = (side: 1 | -1) => new Builder().surface(8, 10, (u, v) => {
    const [y, z] = [0.845 + (v - 0.5) * across, -0.66 - side * (u - 0.5) * across];
    return [side * (sideAt(y, z) + FAR), y, z];
  }, { uvAt: onLogo('emblem'), gloss: 0.25 });
  // Whoever stands before the truck reads the one on the hood.
  const long = 0.66;
  const deep = HOOD[2] - hoodFront(0);
  const onHood = new Builder().surface(12, 10, (u, v) => { const [x, y, z] = hoodPoint(0.5 - ((u - 0.5) * long) / 1.46, 0.5 + ((v - 0.5) * long) / deep); return [x, y + FAR, z]; }, { uvAt: onLogo('emblem'), gloss: 0.25 });
  const wide = 1.06;
  const high = wide * WORDS;
  const onGate = new Builder().surface(2, 2, (u, v) => [(u - 0.5) * wide, 0.93 + (v - 0.5) * high, 2.595 + FAR], { uvAt: onLogo('words'), gloss: 0.25 });
  return { front_left: onDoor(-1), front_right: onDoor(1), hood: onHood, tailgate: onGate };
}
