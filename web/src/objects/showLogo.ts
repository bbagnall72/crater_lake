import logo from '../art/show_logo.webp?url';
import { loadPictures } from '../engine/art';

/** "True-ish Tales", Wally's show: drawn by tools/art/show_logo.mjs. */
export const { logo: LOGO } = await loadPictures({ logo });

/** Where the round one and the long one are on it: left, top, width and height of its 1024 dots. */
const PARTS = { emblem: [6, 6, 708, 708], words: [2, 730, 1020, 286] };
/** How high the long one is for its width. */
export const WORDS = PARTS.words[3] / PARTS.words[2];
export const onLogo = (name: keyof typeof PARTS) => (u: number, v: number): [number, number] => {
  const [x, y, w, h] = PARTS[name];
  return [(x + u * w) / 1024, (y + (1 - v) * h) / 1024];
};
