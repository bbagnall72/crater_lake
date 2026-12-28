import type { Object3D } from 'three';
import type { Area } from '../../engine/area';
import type { GroundKind, GroundPoint } from '../../engine/footsteps';
import { LAYOUT, SHORE, smooth } from './layout';
import type { Block } from './models/model';
import { FLOOR, OFFICE_ROOM, PORCH, RUG } from './models/office';

const TAKES = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** The same centerlines and widths that paint the gravel on the ground. */
function strip(line: readonly GroundPoint[], half: number): GroundPoint[] {
  const edge = (side: number) => line.map(([x, z], i): GroundPoint => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const scale = side * half / Math.hypot(dx, dz);
    return [x - dz * scale, z + dx * scale];
  });
  return [...edge(1), ...edge(-1).reverse()];
}

export function addGroundSounds(area: Area) {
  area.ground('grass');
  for (const { line, half } of LAYOUT.roads) area.ground('gravel', strip(smooth(line, 3), half));
  for (const { box: [left, north, right, south] } of LAYOUT.gravel) {
    area.ground('gravel', { at: [(left + right) / 2, 0, (north + south) / 2], box: [right - left, 1, south - north] });
  }
  area.ground('sand', [...smooth(LAYOUT.beach, 2), [44, 45], [17.5, 45]]);
  area.ground('water', strip(SHORE, 0.65));
}

export function addPlatformSounds(area: Area, name: string, parent: Object3D, blocks: Block[]) {
  let kind: GroundKind;
  if (/^(office|dock|tent_canvas|cottage_)/.test(name)) kind = 'wood';
  else if (/^(washroom|boat_ramp|garage)$/.test(name)) kind = 'stone';
  else if (/^(trailer_[abc]|pontoon)$/.test(name)) kind = 'metal';
  else return;

  for (const { at: [x, y, z], box: [w, h, d], turn, shade } of blocks) {
    const top = y + h / 2;
    if (!shade && !turn && w >= 0.7 && d >= 0.24 && h <= 0.42 && top <= 0.65) {
      area.ground(kind, { parent, at: [x, top, z], box: [w, 0.28, d] });
    }
  }

  if (name === 'office') {
    area.ground('carpet', { parent, at: [RUG.x, FLOOR, RUG.z], box: [RUG.wide, 0.26, RUG.deep] });
    const room = [[-2.9, 1.03], [-1.45, 2.22], [0, 3.22], [1.63, 2.67], [1.69, 0.74], [-1.29, 0.17], [-2.65, -0.43], [-0.52, -2.15]];
    const deck = [[-2.84, 0.6], [-1.98, 1.35], [-1.02, 0.66], [-0.3, 1.34], [0.26, 0.5], [0.62, 1.61], [1.62, 0.76], [2.92, 1.27]];
    room.forEach(([x, z], i) => area.footsteps.board([x, FLOOR, z], TAKES[i], 0.89 + 0.034 * i, parent));
    deck.forEach(([x, z], i) => area.footsteps.board([x, FLOOR, OFFICE_ROOM.outside + z], TAKES[(i + 4) % 8], 0.84 + 0.041 * i, parent));
    area.ground('wood', { parent, at: [0, FLOOR, PORCH - 0.065], box: [7.6, 0.22, 0.13] });
  } else if (name === 'dock') {
    [1.65, 3.1, 5.4, 7.2, 9.05, 10.7].forEach((z, i) => {
      area.footsteps.board([i % 2 ? 0.32 : -0.27, 0.42, z], TAKES[(i + 2) % 8], 0.83 + 0.048 * i, parent, 0.48);
    });
  } else if (name === 'tent_canvas') {
    area.footsteps.board([0.16, 0.28, 1.88], 3, 0.96, parent, 0.4);
    area.footsteps.board([-0.32, 0.28, 0.62], 7, 1.09, parent, 0.38);
    area.footsteps.board([0.41, 0.28, -0.4], 5, 0.87, parent);
  }
}
