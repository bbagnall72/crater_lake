import { BoxGeometry, type Vector3 } from 'three';
import type { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { draw, PLAIN, slide, threeWays } from './sheet';

/** Outside, in metres: from the back to the latches (x), the box and its lid (y), and along (z). */
export const TOOLBOX = { deep: 0.27, low: 0.155, lid: 0.09, long: 0.48 };
const { deep, low, lid, long } = TOOLBOX;
const HIGH = low + lid;
const STEEL = 0x8d8c86;
/** How light the plastic is. */
const BLACK = 0.015;

/** The pictures of the box, laid on so that the latches look along x. `floor` is where its underside is. */
const pictures = (floor: number) => {
  const v = (p: Vector3) => 1 - (p.y - floor) / HIGH;
  return threeWays(slide('toolbox_front', (p) => 0.5 - (p.z / long) * 0.95, v), slide('toolbox_top', (p) => 0.5 - p.z / long, (p) => 0.48 + (p.x / deep) * 0.9), slide('toolbox_side', (p) => 0.5 + (p.x / deep) * 0.88, v));
};

/** A box whose top is smaller than its foot. */
function tapered(size: V3, top: [number, number]): BoxGeometry {
  const geometry = new BoxGeometry(...size);
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) if (position.getY(i) > 0) position.setXYZ(i, position.getX(i) * top[0], position.getY(i), position.getZ(i) * top[1]);
  geometry.computeVertexNormals();
  return geometry;
}

/** The box without its lid. It stands on 0. */
export function drawToolbox(): Builder {
  const b = draw();
  const wall = 0.012;
  const [x, z] = [deep / 2 - 0.006, long / 2 - 0.006];
  for (const s of [-1, 1]) {
    b.box([wall, low, z * 2], [s * (x - wall / 2), low / 2, 0], { gloss: 0.1 });
    b.box([x * 2 - wall * 2, low, wall], [0, low / 2, s * (z - wall / 2)], { gloss: 0.1 });
    // The rim that the lid closes on.
    b.box([0.012, 0.014, long], [s * (deep / 2 - 0.006), low - 0.012, 0]).box([deep - 0.024, 0.014, 0.012], [0, low - 0.012, s * (long / 2 - 0.006)]);
  }
  // Inside, and on the edge that the lid closes on, it is plain black plastic.
  const plain = (p: Vector3, n: Vector3) => Math.abs(n.y) > 0.5 || (Math.abs(n.x) > 0.5 ? n.x * p.x : n.z * p.z) < 0;
  const outside = pictures(0);
  b.project((p, n) => (plain(p, n) ? PLAIN : outside)(p, n)).shade((p, n) => (plain(p, n) ? BLACK : 1));
  return b.box([x * 2 - wall * 2, 0.006, z * 2 - wall * 2], [0, 0.004, 0], { color: 0x212224, uv: PLAIN });
}

/** The lid, with its handle and latches. Its hinge is at 0: the lid lies toward x. */
export function drawToolboxLid(): Builder {
  const b = draw();
  b.add(new BoxGeometry(deep, lid * 0.55, long), { at: [0, low + lid * 0.275, 0], gloss: 0.1 });
  b.add(tapered([deep, lid * 0.45, long], [0.84, 0.92]), { at: [0, low + lid * 0.775, 0], gloss: 0.1 });
  const outside = pictures(0);
  const under = (n: Vector3) => n.y < -0.5;
  b.project((p, n) => (under(n) ? PLAIN : outside)(p, n)).shade((_, n) => (under(n) ? BLACK : 1));
  // Handle.
  for (const z of [-0.075, 0.075]) b.box([0.03, 0.022, 0.018], [0, HIGH + 0.006, z], { color: 0x1a1b1d, uv: PLAIN });
  b.rod(0.011, 0.14, [0, HIGH + 0.013, 0], { turn: [90, 0, 0], sides: 10, color: 0x141516, uv: PLAIN });
  // Latches, which hang down over the box.
  for (const z of [-0.128, 0.128]) {
    b.box([0.012, 0.075, 0.046], [deep / 2 + 0.005, low - 0.008, z], { color: STEEL, gloss: 0.45 });
    b.box([0.012, 0.022, 0.054], [deep / 2 + 0.009, low + 0.022, z], { color: 0xa9a7a0, gloss: 0.5 });
  }
  b.rod(0.006, long * 0.9, [-deep / 2, low, 0], { turn: [90, 0, 0], sides: 6, color: STEEL });
  for (let i = 0; i < b.corners; i++) {
    b.positions[i * 3] += deep / 2;
    b.positions[i * 3 + 1] -= low;
  }
  return b;
}
