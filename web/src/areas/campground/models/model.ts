import type { Builder } from '../../../engine/build';
import type { V3 } from '../../../engine/shapes';

/** The picture that a drawing is covered with: models/<sheet>.webp. `glass` is see-through and uses the buildings sheet; `store` and `objects` are those of src/objects. */
export type Sheet = 'buildings' | 'gear' | 'fabric' | 'glass' | 'store' | 'objects';
/** A simple shape for the physics and for the shadows. Turned in degrees. */
export interface Block { box: V3; at: V3; turn?: V3; /** Only throws shade: nobody bumps into it. */ shade?: boolean; /** Only for bumping into. */ unseen?: boolean }

/** Something that stands in the campground. Its front looks south (+z), its middle is at 0 and it stands on y = 0. */
export interface Model {
  looks: Partial<Record<Sheet, Builder>>;
  blocks: Block[];
  interior?: Builder;
  outsideRoof?: Builder;
}
export type Models = Record<string, () => Model>;
