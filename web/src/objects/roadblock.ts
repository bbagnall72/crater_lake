import { Vector3, type MeshLambertMaterial } from 'three';
import data from '../art/roadblock.json';
import sheet from '../art/roadblock.webp?url';
import { loadPictures } from '../engine/art';
import { Builder } from '../engine/build';
import { litPaint } from '../engine/paint';
import type { V3 } from '../engine/shapes';

/** The boulder and the stick from the fallen tree, on a sheet of their own. tools/art/lake_road.py makes it. */
export const { sheet: ROADBLOCK } = await loadPictures({ sheet });
export const roadblockPaint = (): MeshLambertMaterial => litPaint(ROADBLOCK);

const cuts = data.cuts as unknown as Record<string, [number, number, number, number]>;
const inside = (n: number) => Math.max(0.01, Math.min(0.99, n));
const on = (view: string, u: number, v: number): [number, number] => {
  const [x, y, w, h] = cuts[view];
  return [x + w * inside(u), y + h * inside(v)];
};

/** Width, height and depth in metres. */
export const BOULDER: V3 = [0.29, 0.26, 0.21];
/** `cells` is how finely each side is divided. */
export function drawBoulder(cells = 7): Builder {
  const b = new Builder();
  const [X, Y, Z] = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];
  // Six sides, each with its own picture, bulging out into one stone. [picture, outward, right, up]
  const sides: [string, Vector3, Vector3, Vector3][] = [
    ['front', Z, X, Y], ['back', Z.clone().negate(), X.clone().negate(), Y], ['side', X, Z.clone().negate(), Y], ['side', X.clone().negate(), Z, Y],
    ['top', Y, X, Z.clone().negate()], ['top', Y.clone().negate(), X, Z],
  ];
  for (const [view, out, right, up] of sides) {
    const at = (u: number, v: number) => {
      const p = out.clone().addScaledVector(right, u * 2 - 1).addScaledVector(up, v * 2 - 1);
      const round = p.clone().normalize().multiplyScalar(1.22);
      p.lerp(round, 0.62);
      const bump = 1 + 0.035 * Math.sin(p.x * 5 + 1) * Math.sin(p.y * 4.3 + 2) + 0.03 * Math.sin(p.z * 6 + p.x * 3);
      return p.multiplyScalar(bump);
    };
    b.surface(cells, cells, (u, v) => { const p = at(u, v); return [(p.x * BOULDER[0]) / 2, (p.y * BOULDER[1]) / 2, (p.z * BOULDER[2]) / 2]; }, {
      uvAt: (u, v) => { const p = at(u, v); return on(view, 0.5 + p.dot(right) * 0.46, 0.5 - p.dot(up) * 0.46); },
      tintAt: (u, v) => 0.9 + 0.12 * at(u, v).y,
    });
  }
  return b;
}

/** Six feet of branch along z, with its thin end at -z. The picture is somewhat too tall for that length. */
export const STICK = { long: 1.83, thick: 0.085 };
const TALL = 0.145;
export function drawStick(): Builder {
  const b = new Builder();
  const pick = (list: number[][], t: number) => {
    const x = Math.min(t * (list.length - 1), list.length - 1 - 1e-6);
    const i = Math.floor(x);
    return [0, 1].map((k) => list[i][k] + (list[i + 1][k] - list[i][k]) * (x - i));
  };
  // The first and the last place are cut off by the edge of the picture.
  const { stick_front: front, stick_top: top } = Object.fromEntries(Object.entries(data.shape).map(([name, list]) => [name, [list[1], ...list.slice(1, -1), list[list.length - 2]]]));
  const ring = (t: number, a: number): V3 => {
    const [[my, ry], [mx, rx]] = [pick(front, t), pick(top, t)];
    // The knots stand out less from above, so that it does not look flattened.
    return [((mx - 0.5) * 0.7 + Math.cos(a) * rx * 0.94) * TALL, ((0.5 - my) + Math.sin(a) * ry) * TALL, STICK.long * (0.5 - t)];
  };
  b.surface(11, 48, (u, v) => ring(1 - v, u * Math.PI * 2 + Math.PI), {
    uvAt: (u, v) => { const [m, r] = pick(front, 1 - v); return on('stick_front', 1 - v, m - Math.sin(u * Math.PI * 2 + Math.PI) * r * 0.9); },
    tintAt: (u) => 0.86 + 0.14 * Math.sin(u * Math.PI * 2 + Math.PI),
  });
  for (const end of [0, 1]) {
    b.surface(11, 1, (u, v) => {
      const a = (end ? -1 : 1) * u * Math.PI * 2;
      const [rim, middle] = [ring(end, a), [0, 0, 0].map((_, k) => (ring(end, 0)[k] + ring(end, Math.PI)[k]) / 2)];
      return rim.map((n, k) => n + (middle[k] - n) * v * 0.999) as V3;
    }, { uvAt: (u, v) => { const a = u * Math.PI * 2; return on('stick_end', 0.5 + Math.cos(a) * 0.42 * (1 - v), 0.5 + Math.sin(a) * 0.42 * (1 - v)); } });
  }
  return b;
}
