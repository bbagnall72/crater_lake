import type { Area, V3 } from '../../engine/area';
import type { Prop } from '../../engine/physics';
import { BED, BENCH, DRESSER, inHouse, STOVE } from './interior';
import { LAYOUT } from './layout';
import { METER, SOUTH, WEST } from './shack';
import { AT as VANE } from './vane';

/** Things that Wally has an opinion on, for whoever points at them. */
export function addExamined(area: Area) {
  const { sign, poles } = LAYOUT;
  const [tx, tz] = LAYOUT.truck;
  const up = ([x, y, z]: V3, by: number): V3 => [x, y + by, z];
  const two = (name: string) => [`look_${name}_1`, `look_${name}_2`];
  area.examine({ name: 'bed', at: up(inHouse(...BED), 0.35), box: [1, 0.8, 2.1], lines: two('bed') });
  area.examine({ name: 'stove', at: up(inHouse(...STOVE), 0.45), box: [0.72, 0.95, 0.5], lines: two('stove') });
  area.examine({ name: 'dresser', at: up(inHouse(...DRESSER), 0.42), box: [0.5, 0.86, 1.1], lines: two('dresser') });
  area.examine({ name: 'vise', at: up(inHouse(1.86, 0, BENCH[2] + 0.12), 0.98), box: [0.3, 0.32, 0.4] });
  area.examine({ name: 'rug', at: inHouse(-1.57, 0.02, -0.03), box: [1.9, 0.04, 1.05] });
  area.examine({ name: 'electric_meter', at: METER, box: [0.3, 0.42, 0.36], lines: two('meter') });
  area.examine({ name: 'painted_sign', at: [WEST - 0.07, 1.98, SOUTH - 0.87], box: [0.12, 1.3, 1.5], range: 9, lines: two('go_away') });
  area.examine({ name: 'weather_vane', at: up(VANE, 0.7), box: [1, 1.5, 1], range: 16, lines: ['look_vane'] });
  area.examine({ name: 'road_sign', at: [sign[0], 1.9, sign[1]], box: [1.9, 1.1, 0.12], range: 12 });
  area.examine({ name: 'wheat', at: [-12.6, 0.45, -2], box: [2.4, 0.9, 42], range: 7, lines: two('wheat') });
  for (const [x, z] of poles.filter(([, z]) => Math.abs(z) < 30)) area.examine({ name: 'telephone_pole', at: [x, 2.5, z], box: [0.36, 5, 0.36], range: 6, lines: ['look_pole'] });
  for (const side of [-1, 1]) area.examine({ name: 'logo', at: [tx + side * 0.97, 0.95, tz - 0.42], box: [0.12, 0.5, 0.75], range: 4, lines: two('logo') });
  for (const prop of area.physics.props) {
    const kind = prop.tag === 'tin' && tinOf(prop);
    if (kind) area.examine({ name: kind, object: prop.mesh, range: 2.5, lines: kind === 'corn' || kind === 'ham' ? two(kind) : [`look_${kind}`], enabled: () => !prop.held });
  }
}

const tinOf = ({ made }: Prop) => made?.look.dress;
