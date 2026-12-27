import { Bone, CatmullRomCurve3, Color, Float32BufferAttribute, MeshBasicMaterial, Skeleton, SkinnedMesh, Sphere, Uint16BufferAttribute, Vector3, type Texture } from 'three';
import { Builder } from '../../engine/build';
import type { V3 } from '../../engine/shapes';

export const widowUV = (x: number, y: number, w = 1, h = 1) => (u: number, v: number): [number, number] =>
  [(x + 0.5 + (w - 1) * u) / 1024, 1 - (y + 0.5 + (h - 1) * (1 - v)) / 1024];

const KNITS = widowUV(4, 686, 196, 80);
const SKIN = widowUV(208, 686, 80, 80);
const SLIPPER = widowUV(296, 686, 80, 80);
const HAIR = widowUV(4, 774, 140, 70);
const PINK = widowUV(152, 774, 80, 70);

const ease = (a: number, b: number, x: number) => {
  const f = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
};

/** Cross-sections measured from the silhouettes. The overhead photo supplies their fore-and-aft proportions. */
type Ring = [y: number, wide: number, deep: number, centre?: number];
const GOWN: Ring[] = [
  [0.17, 0.213, 0.147], [0.183, 0.224, 0.154], [0.22, 0.224, 0.157], [0.47, 0.208, 0.151],
  [0.78, 0.197, 0.142], [0.98, 0.183, 0.145], [1.15, 0.176, 0.123], [1.28, 0.184, 0.120],
  [1.36, 0.192, 0.105, 0.012], [1.405, 0.163, 0.087, 0.018], [1.428, 0.085, 0.065, 0.026],
  [1.43, 0.057, 0.052, 0.025],
];
const HEAD: Ring[] = [
  [1.412, 0.052, 0.053, 0.022], [1.465, 0.059, 0.064, 0.02], [1.494, 0.063, 0.077, 0.012],
  [1.522, 0.079, 0.092, 0.011], [1.549, 0.087, 0.094, 0.012], [1.58, 0.091, 0.102, 0.015],
  [1.613, 0.089, 0.090, 0.014], [1.645, 0.088, 0.085, 0.019], [1.673, 0.077, 0.073, 0.022],
  [1.696, 0.054, 0.062, 0.023], [1.708, 0.001, 0.001, 0.023],
];

function wrap(b: Builder, rings: Ring[], rows: number, uvAt: ReturnType<typeof widowUV>, gown = false) {
  const bottom = rings[0][0], top = rings.at(-1)![0];
  b.surface(32, rows, (u, v) => {
    const y = bottom + (top - bottom) * v;
    const next = rings.findIndex((r) => r[0] >= y);
    const j = next < 0 ? rings.length - 2 : Math.max(0, next - 1);
    const a = rings[j], c = rings[j + 1];
    const f = (y - a[0]) / (c[0] - a[0]);
    const arc = 2 * Math.PI * u;
    const fold = gown ? (0.015 * Math.sin(arc * 9 + y * 1.5) + 0.006 * Math.cos(arc * 15 - y)) * (1 - v * 0.8) : 0;
    const crown = gown ? 1 : 1 + 0.16 * ease(1.54, 1.64, y);
    const nose = gown ? 0 : 0.019 * Math.exp(-Math.pow((y - 1.568) / 0.023, 2)) * Math.pow(Math.max(0, -Math.cos(arc)), 48);
    return [
      Math.sin(arc) * crown * (a[1] + f * (c[1] - a[1]) + fold),
      y + (gown ? 0.005 * Math.cos(arc * 6) * (1 - v) ** 8 : 0),
      (a[3] ?? 0) * (1 - f) + (c[3] ?? 0) * f + Math.cos(arc) * (a[2] + f * (c[2] - a[2]) + fold) - nose,
    ];
  }, { uvAt });
}

export function widowFigure(map: Texture) {
  const b = new Builder();
  const weights: number[] = [], indices: number[] = [];
  const addWeights = (first: number, a: number, c: number, mix: (y: number) => number) => {
    for (let i = first; i < b.corners; i++) {
      const f = mix(b.positions[i * 3 + 1]);
      indices.push(a, c, 0, 0);
      weights.push(1 - f, f, 0, 0);
    }
  };
  wrap(b, GOWN, 26, widowUV(4, 4, 392, 456), true);
  for (let i = 0; i < b.corners; i++) {
    const y = b.positions[i * 3 + 1];
    const hips = ease(.48, 1.04, y);
    const chest = ease(.98, 1.36, y);
    indices.push(1, 2, 3, 0);
    weights.push(1 - hips, hips * (1 - chest), hips * chest, 0);
  }
  const headStart = b.corners;
  wrap(b, HEAD, 20, widowUV(4, 468, 392, 208));
  const ball = (at: V3, size: V3, uvAt: ReturnType<typeof widowUV>, turn: V3 = [0, 0, 0]) =>
    b.ball(1, at, { scale: size, turn, sides: 8, uv: (p) => uvAt(0.5 + 0.45 * p.x / size[0], 0.5 + 0.45 * p.y / size[1]) });
  // The grey wound hair sits between the pink lips of each roller.
  const roller = (x: number, y: number, z: number, tilt: number, yaw: number) => {
    const way = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 0, 1), tilt * Math.PI / 180)
      .applyAxisAngle(new Vector3(0, 1, 0), yaw * Math.PI / 180);
    const centre = new Vector3(x, y, z);
    const turn: V3 = [0, yaw, tilt];
    ball([x, y, z], [0.039, 0.024, 0.024], HAIR, turn);
    for (const end of [-1, 1]) {
      ball(centre.clone().addScaledVector(way, end * 0.032).toArray(), [0.009, 0.024, 0.024], PINK, turn);
    }
  };
  roller(0, 1.706, 0.027, 0, 0);
  roller(0, 1.679, 0.088, 0, 0);
  roller(0, 1.639, 0.112, 0, 0);
  roller(0, 1.613, 0.113, 0, 0);
  for (const s of [-1, 1]) {
    roller(s * .071, 1.664, .065, s * -16, s * -32);
    roller(s * .096, 1.641, .072, s * -22, s * -42);
    roller(s * .079, 1.608, .071, s * -31, s * -40);
  }
  addWeights(headStart, 3, 4, (y) => ease(1.42, 1.52, y));

  for (const [side, s] of [-1, 1].entries()) {
    const start = b.corners;
    const arm = 5 + side;
    const rise = s === 1 ? .027 : 0;
    // Upper arm drops and comes forward. The forearm crosses the chest to the opposite sleeve.
    const points: V3[] = [[s * .139, 1.35, .003], [s * .178, 1.338, -.023], [s * .202, 1.276, -.067],
      [s * .197, 1.194 + rise, -.137], [s * .156, 1.183 + rise, -.182], [s * .087, 1.209 + rise, -.205],
      [-s * .009, 1.242 + rise, -.211], [-s * .112, 1.277 + rise, -.181], [-s * .166, 1.291 + rise, -.148]];
    const radii = [.059, .065, .063, .060, .058, .052, .043, .038, .035];
    const path = points.map((p) => new Vector3(...p));
    const curve = new CatmullRomCurve3(path);
    b.surface(16, 16, (u, v) => {
      const along = v * (path.length - 1);
      const i = Math.min(path.length - 2, Math.floor(along));
      const f = along - i;
      const tangent = curve.getTangent(v);
      const right = new Vector3().crossVectors(tangent, new Vector3(0, 0, 1)).normalize();
      const up = right.clone().cross(tangent);
      const angle = -u * 2 * Math.PI;
      const r = radii[i] * (1 - f) + radii[i + 1] * f;
      return curve.getPoint(v).addScaledVector(right, Math.cos(angle) * r)
        .addScaledVector(up, Math.sin(angle) * r).toArray();
    }, { uvAt: KNITS });
    ball([-s * .195, 1.309 + rise, -.108], [.032, .039, .024], SKIN, [0, s * 23, s * -18]);
    for (let i = 0; i < 4; i++) {
      const y = 1.344 + rise - i * .013;
      b.pipe([[-s * .206, y, -.116], [-s * .240, y - .005, -.053], [-s * .232, y - .010, .024], [-s * .209, y - .016, .057 - i * .006]],
        .0085, { sides: 6, uv: () => SKIN(.4, .44 + i * .09) });
    }
    ball([-s * .188, 1.343 + rise, -.107], [.009, .027, .011], SKIN, [0, 0, -s * 25]);
    for (let i = start; i < b.corners; i++) {
      const row = (i - start) / 17;
      const f = ease(0, 4, row);
      indices.push(3, arm, 0, 0);
      weights.push(1 - f, f, 0, 0);
    }
  }

  for (const [i, s] of [-1, 1].entries()) {
    const start = b.corners;
    ball([s * .088, .135, .007], [.035, .13, .033], SKIN);
    ball([s * .088, .041, -.04], [.052, .038, .111], SLIPPER, [0, s * 6, 0]);
    ball([s * .088, .016, -.043], [.053, .015, .112], SLIPPER);
    addWeights(start, 7 + i, 0, () => 0);
  }

  const key = new Vector3(.78, .44, -.35).normalize();
  b.shade((_, n) => {
    const side = Math.max(0, n.dot(key));
    const fill = .36 + .24 * Math.max(0, n.z) + .08 * Math.max(0, n.y);
    return new Color(fill * .93 + .5 * side, fill + .37 * side, fill * 1.12 + .22 * side);
  });
  const geometry = b.build();
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  const mesh = new SkinnedMesh(geometry, new MeshBasicMaterial({ map, vertexColors: true }));
  mesh.name = 'widow';
  const bones = Array.from({ length: 9 }, () => new Bone());
  const [root, hem, hips, chest, head, left, right, footL, footR] = bones;
  mesh.add(root);
  root.add(hem, hips, footL, footR);
  hips.add(chest);
  chest.add(head, left, right);
  hem.position.y = .27;
  hips.position.y = .93;
  chest.position.y = .32;
  head.position.set(0, .21, .025);
  left.position.set(-.15, .095, 0);
  right.position.set(.15, .095, 0);
  footL.position.x = -.088;
  footR.position.x = .088;
  mesh.bind(new Skeleton(bones));
  mesh.boundingSphere = new Sphere(new Vector3(0, .9, 0), 1.05);

  function dance(t: number) {
    const sway = Math.sin(t * 1.46);
    const turn = Math.sin(t * .34);
    const sweep = Math.sign(turn) * ease(.35, .995, Math.abs(turn));
    mesh.rotation.y = 1.38 * sweep;
    hips.position.x = .065 * sway;
    hips.rotation.set(.017 * Math.sin(t * 1.46 - .25), -.08 * Math.sin(t * 1.46 - .35), -.054 * sway);
    chest.rotation.set(-.035, .07 * sway, .038 * Math.sin(t * 1.46 - .35));
    hem.position.x = .036 * Math.sin(t * 1.46 - .68);
    hem.rotation.set(.023 * Math.sin(t * 1.46 - .8), .08 * Math.sin(t * 1.46 - .76), -.04 * Math.sin(t * 1.46 - .72));
    head.rotation.set(-.018, -.065 * sweep, -.099 + .034 * Math.sin(t * .84));
    left.rotation.z = .023 * sway;
    right.rotation.z = .023 * sway;
    footL.rotation.x = .13 * Math.max(0, sway) ** 2;
    footR.rotation.x = .13 * Math.max(0, -sway) ** 2;
  }
  return { mesh, dance };
}
