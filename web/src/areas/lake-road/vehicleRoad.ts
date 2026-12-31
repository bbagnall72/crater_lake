import type { Area } from '../../engine/area';
import { edgeAt, LAYOUT, WHEAT_LEFT, WHEAT_RIGHT } from '../roadside/layout';
import { END } from '../roadside/ground';
import type { Pose } from '../../truck/driving';
import { FOREST, lipAt, SHACK, TREE } from './layout';
import { FORK_Z, onShoreRoad } from './shoreRoute';

const HALF = 1.13;
const NOSE = -3.14;
const TAIL = 2.92;
const GATE = TREE + 2.35;
const FOREST_EDGE = 4.22;
const SHACK_END = SHACK.z + 20;
const [SIGN_X, SIGN_Z] = LAYOUT.sign;
const [POLE_X, LAST_POLE] = LAYOUT.poles[LAYOUT.poles.length - 1];
const SIGNS = [1270, 1174, 984, 494, 406, 247, -138, -246, -344, -430];
const BLOCKS = [
  [SHACK.x + SIGN_X, SHACK.z + SIGN_Z, 0.45],
  ...SIGNS.map((z) => [2.95, z, 0.22]),
  [-3, -149, 0.25], [3.78, TREE + 2.94, 0.49], [-5.55, TREE + 0.65, 0.65],
  [-3.2, FORK_Z - 4.8, 0.45],
  ...LAYOUT.poles.map(([x, z]) => [SHACK.x + x, SHACK.z + z, 0.34]),
];
for (let z = SHACK.z + LAST_POLE - 41; z > FOREST + 8; z -= 41) BLOCKS.push([SHACK.x + POLE_X, z, 0.34]);

export interface RoadObstacle { x: number; z: number; radius: number }

/** The road and shoulders are one strip. The open field and the shack's turnout flare out of it. */
function inside(x: number, z: number, open: boolean, min: number, max: number) {
  if (z < FORK_Z) return open && onShoreRoad(x, z, min, max);
  if (z > SHACK_END || (!open && z < GATE)) return false;
  if (z > FOREST) {
    const local = z - SHACK.z;
    const field = local < -END ? -2 * END - local : local;
    const left = SHACK.x + edgeAt(WHEAT_LEFT, field) + (local >= -58.2 ? 0.81 : 0.3);
    const fenced = local >= -58.2 && local <= -23.8;
    const right = Math.min(10.1, SHACK.x + edgeAt(WHEAT_RIGHT, field) - (fenced ? 0.81 : 0.35));
    // The gravel narrows before the first row of trees.
    const fieldWidth = Math.min(1, Math.max(0, (z - FOREST - 4) / 12));
    return x >= -FOREST_EDGE + fieldWidth * (left + FOREST_EDGE) && x <= FOREST_EDGE + fieldWidth * (right - FOREST_EDGE);
  }
  const clearing = z < TREE + 13 && z > TREE - 5;
  const left = clearing ? -4.8 : -FOREST_EDGE;
  return x >= left && x <= Math.min(FOREST_EDGE, lipAt(z) - 0.07);
}

/** Check the whole truck. Sample along both sides so the nose and bed cannot bridge the lip or enter a ditch. */
export function vehicleRoad(area: Area, gorge: RoadObstacle[], open: () => boolean, rocks: () => RoadObstacle[], min = () => -Infinity, max = () => Infinity) {
  return ({ x, z, heading }: Pose) => {
    const c = Math.cos(heading), s = Math.sin(heading);
    const clear = open(), first = min(), last = max();
    for (let i = 0; i <= 12; i++) {
      const dz = NOSE + (TAIL - NOSE) * i / 12;
      for (const dx of [-HALF, HALF]) {
        if (!inside(x + dx * c + dz * s, z - dx * s + dz * c, clear, first, last)) return false;
      }
    }
    const meets = (bx: number, bz: number, radius: number) => {
      const along = bz - z;
      if (Math.abs(along) > 4.3 || Math.abs(bx - x) > 4.3) return false;
      const across = bx - x;
      const dx = across * c - along * s, dz = across * s + along * c;
      const gapX = Math.max(0, Math.abs(dx) - HALF);
      const gapZ = Math.max(NOSE - dz, 0, dz - TAIL);
      return gapX * gapX + gapZ * gapZ < radius * radius;
    };
    if (z > 193 && z < 218 && rocks().some((rock) => meets(rock.x, rock.z, rock.radius))) return false;
    if (BLOCKS.some(([bx, bz, r]) => meets(bx, bz, r))) return false;
    if (z > -78 && z < 27 && gorge.some(({ x, z, radius }) => meets(x, z, radius))) return false;
    if (Math.abs(z - TREE) < 28) for (const { mesh, tag } of area.physics.props) {
      if (tag === 'rock' && mesh.position.y > -0.2 && mesh.position.y < 1.45 && meets(mesh.position.x, mesh.position.z, 0.44)) return false;
    }
    return true;
  };
}
