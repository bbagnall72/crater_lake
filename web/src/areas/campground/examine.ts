import { Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { THINGS, WATER } from './layout';
import { SUN } from './models/light';
import { FLOOR, HANGS, OFFICE_BINS } from './models/office';
import { MUSIC } from './widowRoom';

/** Things that Wally has an opinion on, for whoever points at them. */
export function addExamined(area: Area, office: Object3D, dark: boolean) {
  const two = (name: string) => [`look_${name}_1`, `look_${name}_2`];
  const [, , turn] = THINGS.office[0];
  office.updateWorldMatrix(true, false);
  const inside = (at: V3): V3 => office.localToWorld(new Vector3(...at)).toArray();
  area.examine({ name: 'wall_map', at: inside(HANGS.map()), box: [0.1, 1, 1.2], turn: [0, turn, 0], range: 4 });
  area.examine({ name: 'poster', at: inside(HANGS.poster()), box: [0.84, 1.1, 0.1], turn: [0, turn, 0], range: 4, lines: two('poster') });
  area.examine({ name: 'stove', at: inside([2.98, FLOOR + 0.5, 0.62]), box: [0.5, 0.95, 0.72], turn: [0, turn, 0], range: 4 });
  area.examine({ name: 'rug', at: inside([0.1, FLOOR + 0.02, 1.75]), box: [2.2, 0.04, 1.4], turn: [0, turn, 0], range: 4 });
  area.examine({ name: 'cash_register', at: inside([-1.62, FLOOR + 1.3, -0.9]), box: [0.45, 0.5, 0.45], turn: [0, turn, 0], range: 3, lines: ['look_till'] });

  const outside = (name: string, number: number, [w, h, d]: V3, options: { up?: number; range?: number; label?: string; lines?: string[] } = {}) => {
    const [x, z, way] = THINGS[name][number];
    area.examine({ name, at: [x, (options.up ?? 0) + h / 2, z], box: [w, h, d], turn: [0, way, 0], range: 8, ...options });
  };
  outside('flagpole', 0, [0.4, 8, 0.4], { range: 12 });
  outside('motorboat', 0, [2, 1, 4.4], { up: -0.3 });
  outside('canoe', 0, [1, 0.6, 4.4]);
  outside('swing_frame', 0, [3, 2.3, 1.2], { label: 'Look at the swings', lines: ['look_swings'] });
  outside('horseshoe_pit', 0, [1.2, 0.5, 1.2], { lines: ['look_horseshoes'] });
  outside('life_ring_post', 0, [0.7, 1.7, 0.4], { label: 'Look at the life ring', lines: ['look_life_ring'] });
  outside('line_pole', 0, [0.4, 2.2, 0.4], { label: 'Look at the socks', lines: ['look_socks'], range: 6 });
  THINGS.trash_bins.forEach((_, i) => outside('trash_bins', i, [1.6, 1.1, 0.9], { lines: ['look_trash'] }));
  for (const { kind, at: [x, y, z], turn: way } of OFFICE_BINS) {
    area.examine({ name: `office_${kind}`, at: inside([x, y + 0.53, z]), box: [0.64, 1.06, 0.7],
      turn: [0, turn + way, 0], range: 5, lines: ['look_trash'] });
  }
  // Out on the water, away from the boats.
  area.examine({ name: 'lake', at: [0, WATER - 0.05, 130], box: [240, 0.1, 180], range: 60, lines: two(dark ? 'lake_night' : 'lake_day') });
  if (!dark) return;
  const [wx, wz, way] = THINGS[MUSIC.name][MUSIC.number];
  area.examine({ name: 'dancing_lady', label: 'Look at the lady in the window', at: [wx, 1.75, wz], box: [2.4, 1, 4.6], turn: [0, way, 0], range: 14, lines: two('lady') });
  const moon = new Vector3(...SUN).normalize();
  area.examine({ name: 'moon', at: [0, -90, 0], box: [0.1, 0.1, 0.1], range: 1000, lines: two('moon'), aimed: (_, to) => (to.angleTo(moon) < 0.06 ? 900 : null) });
}
