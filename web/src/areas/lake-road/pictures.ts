import grit from './art/grit.webp?url';
import lake from './art/lake.webp?url';
import moon from '../../nature/art/moon.webp?url';
import road from './art/road.webp?url';
import rock from './art/rock.webp?url';
import signs from './art/signs.webp?url';
import things from './art/things.webp?url';
import { loadPictures } from '../../engine/art';

/** Everything that is drawn on the surfaces of this area, besides the trees in src/nature. tools/art/lake_road.py makes them, and says how big each one is. */
const shorePictures = { lake, rock, signs, things };

export const PICTURES = await loadPictures({ grit, lake, moon, road, rock, signs, things }, ['grit']);

/** Parts of `things`: left, top, width and height, from 0 to 1. */
export const THINGS = {
  crow: [0, 0, 0.5, 1],
  detour: [0.5, 0, 0.25 * 2, 0.5],
  sawn: [0.5, 0.5, 0.25, 0.5],
  white: [0.8, 0.6, 0.1, 0.2],
} as const;

/** Parts of `signs`, as in tools/art/lake_signs.py: left, top, width and height in pixels. */
export const SIGNS = {
  size: [2048, 1024],
  miles: [0, 0, 768, 320], back: [768, 0, 768, 320], welcome: [0, 320, 768, 320], speed: [1536, 0, 256, 320], zero: [1792, 0, 256, 320],
  rocks: [768, 320, 384, 384], flood: [1152, 320, 384, 384], bear: [1536, 320, 512, 704], fire: [0, 640, 768, 384], gauge: [768, 704, 96, 320], white: [896, 736, 256, 256],
} as const;
export type SignName = Exclude<keyof typeof SIGNS, 'size'>;

export function forgetShorePictures() {
  for (const name of Object.keys(shorePictures) as (keyof typeof shorePictures)[]) {
    PICTURES[name].dispose();
    PICTURES[name].image = null;
  }
}

export function restoreShorePictures() {
  if (!PICTURES.lake.image) return loadPictures(shorePictures).then((textures) => { Object.assign(PICTURES, textures); });
}
