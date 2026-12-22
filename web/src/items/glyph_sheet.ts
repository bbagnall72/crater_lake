import { glyphKey } from '../engine/glyphs';
import type { Item } from '../engine/items';
import { CLOTH } from '../engine/physics';

/** Shows which glyph stands for which letter. Walls written with `glyphWall` use the same alphabet. */
export default {
  name: 'Glyph sheet',
  make(area) {
    const sheet = area.prop({ tag: 'glyph_sheet', box: [0.24, 0.29, 0.006], at: [0, 0, 0], color: 0xe9dfc2, material: CLOTH });
    const key = glyphKey(0.24, 0.29);
    key.position.z = 0.005;
    sheet.mesh.add(key);
    return sheet;
  },
} satisfies Item;
