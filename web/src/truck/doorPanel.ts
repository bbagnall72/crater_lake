import { Color, ShapeUtils, Vector2 } from 'three';
import type { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { curve, on, plain, steps } from '../objects/truckInside';

type Point = [number, number];
type Depth = number | ((x: number, y: number) => number);
type Finish = { color?: number; gloss?: number; tone?: number; picture?: (x: number, y: number) => Point };
type Face = { edge: Point[]; depth: Depth };

/** Metres along the door for a column. Its first part is hidden behind the end of the dashboard. */
export interface DoorSize { front: number; rear: number; inner: number; bottom: number; top: number }

const place = ({ front, rear, inner, bottom, top }: DoorSize) => (x: number, y: number, out: number): V3 => {
  return [inner - out, bottom + ((667 - y) / 549) * (top - bottom), front + ((857 - x) / 761) * (rear - front)];
};

const DIAGONAL = Math.SQRT1_2;
const floorDepth = -0.005;
const dialDepth = 0.0035;
const keyHeight = 0.007;
const rockerWidth = 23;
const rockerHeight = 13.5;
const ROCKERS = [
  ['front_left', 653, 205.5], ['front_right', 653, 190.5],
  ['rear_left', 617, 205.5], ['rear_right', 617, 190.5],
] as const;
const SELECT = [737, 194, 16, 20] as const;
const LOCKS = [['unlock', 669, 278, 13, 23], ['lock', 686, 278, 12, 23]] as const;
const [DIAL_X, DIAL_Y, DIAL_RADIUS] = [707, 204, 17];
const ARROWS = ['mirror_forward', 'mirror_down', 'mirror_back', 'mirror_up'] as const;

const shelfDepth = (size: DoorSize, y: number) => 0.015 + (y - 179) * (size.top - size.bottom) / 549;
/** Convert a horizontal pixel radius to a vertical one measured on the sloping face. */
const circleY = (size: DoorSize) => ((size.rear - size.front) / 761) / ((size.top - size.bottom) / 549) * DIAGONAL;

/** Positions on the face, with the third coordinate measured perpendicular to it. */
function consolePlane(size: DoorSize, lock = false) {
  const at = place(size);
  return (x: number, y: number, out: number): V3 => {
    const base = lock ? 0.074 + shelfDepth(size, y) - shelfDepth(size, 289) : shelfDepth(size, y);
    const [across, up, along] = at(x, y, base + out * DIAGONAL);
    return [across, up + out * DIAGONAL, along];
  };
}

export type DoorKey = { name: string; part: string; at: V3; way: number };
export type MovingKeys = { look: Builder; spans: Map<string, [number, number]> };

/** The fingertip lands on the moving face, from inside the driver's door. */
export function doorKeys(size: DoorSize): DoorKey[] {
  const at = consolePlane(size);
  const lockAt = consolePlane(size, true);
  const driver = ([x, y, z]: V3): V3 => [-x, y, z];
  return [
    ...ROCKERS.flatMap(([part, x, y]) => [1, -1].map((way) => ({
      name: part + (way > 0 ? '_open' : '_close'), part, way,
      at: driver(at(x + rockerWidth / 2, y + rockerHeight * (0.5 + way * 0.29), floorDepth + keyHeight)),
    }))),
    ...ARROWS.map((name, i) => {
      const a = i * Math.PI / 2;
      const radius = DIAL_RADIUS * 0.66;
      return { name, part: 'dial', way: 0, at: driver(at(DIAL_X + radius * Math.cos(a), DIAL_Y + radius * circleY(size) * Math.sin(a), dialDepth)) };
    }),
    { name: 'mirror_select', part: 'mirror_select', way: 0, at: driver(at(SELECT[0] + SELECT[2] / 2, SELECT[1] + SELECT[3] / 2, floorDepth + keyHeight)) },
    ...LOCKS.map(([name, x, y, w, h]) => ({ name, part: name, way: 0, at: driver(lockAt(x + w / 2, y + h / 2, keyHeight)) })),
  ];
}

const SHELL: Point[] = [[96, 118], [305, 118], [355, 123], [395, 136], [480, 169], [525, 179], [758, 179], [781, 185], [857, 185], [857, 560], [854, 593], [842, 627],
  [822, 648], [792, 661], [756, 667], [302, 667], [258, 662], [218, 649], [180, 627],
  [151, 597], [131, 560], [121, 520], [111, 420], [101, 267]];
const LIP: Point[] = [[119, 488], [159, 498], [184, 538], [210, 551], [254, 554], [470, 555],
  [501, 559], [541, 575], [767, 575], [791, 569], [806, 552], [814, 516], [857, 510],
  ...SHELL.slice(9, 22)];
const LEATHER: Point[] = [[111, 305], [467, 305], [482, 321], [519, 381], [543, 416],
  [576, 419], [584, 413], [585, 315], [641, 314], [649, 322], [649, 500], [641, 514],
  [540, 514], [520, 508], [492, 491], [465, 489], [173, 489], [153, 481], [145, 462], [121, 458]];
const PAD: Point[] = [[157, 250], [465, 250], [478, 254], [481, 267], [472, 282], [469, 303],
  [453, 320], [159, 320], [141, 312], [132, 298], [132, 273], [141, 257]];
const SPEAKER: Point[] = [[668, 326], [748, 326], [762, 330], [773, 343], [810, 402],
  [816, 418], [816, 469], [809, 483], [796, 488], [670, 488], [658, 481], [653, 468], [653, 343], [658, 332]];

/** Sample a quadratic corner between the tangent points on either side. */
function round(edge: Point[], radii: number[], limit = 0.49): Point[] {
  return edge.flatMap((p, i) => {
    const radius = radii[i];
    if (!radius) return [p];
    const tangent = (q: Point): Point => {
      const distance = Math.min(radius, Math.hypot(q[0] - p[0], q[1] - p[1]) * limit);
      const part = distance / Math.hypot(q[0] - p[0], q[1] - p[1]);
      return [p[0] + (q[0] - p[0]) * part, p[1] + (q[1] - p[1]) * part];
    };
    const a = tangent(edge[(i + edge.length - 1) % edge.length]);
    const b = tangent(edge[(i + 1) % edge.length]);
    return Array.from({ length: 8 }, (_, step): Point => {
      const t = step / 7;
      const u = 1 - t;
      return [a[0] * u * u + 2 * p[0] * u * t + b[0] * t * t,
        a[1] * u * u + 2 * p[1] * u * t + b[1] * t * t];
    });
  });
}

const rect = (x: number, y: number, w: number, h: number, r: number): Point[] =>
  [[x + r, y], [x + w - r, y], [x + w, y + r], [x + w, y + h - r],
    [x + w - r, y + h], [x + r, y + h], [x, y + h - r], [x, y + r]];
const roundedRect = (x: number, y: number, w: number, h: number, r: number): Point[] =>
  round([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], [r, r, r, r]);
const inset = (edge: Point[], x: number, y: number, u: number, v = u): Point[] =>
  edge.map(([a, b]) => [x + (a - x) * u, y + (b - y) * v]);

/** All profiles are clockwise in picture coordinates. Their depths run toward the cabin. */
export function doorPanel(b: Builder, size: DoorSize, front: boolean, moving?: MovingKeys) {
  const at = place(size);
  const fixed = b;
  const control = (name: string, draw: () => void) => {
    if (moving) b = moving.look;
    const first = b.corners;
    draw();
    moving?.spans.set(name, [first, b.corners]);
    b = fixed;
  };
  let mould = at;
  const point = ([x, y]: Point, depth: Depth) => mould(x, y, typeof depth === 'number' ? depth : depth(x, y));
  const face = ({ edge, depth }: Face, { color = 0xffffff, gloss = 0, tone = 1, picture }: Finish, holes: Point[][] = []) => {
    const first = b.corners;
    const tint = new Color(color).multiplyScalar(tone);
    const vertices = edge.concat(...holes);
    const positions = vertices.map((p) => point(p, depth));
    const a = point([600, 200], depth);
    const c = point([600, 201], depth);
    const slope = (c[0] - a[0]) / (c[1] - a[1]);
    const normal = Math.hypot(1, slope);
    for (const [i, p] of vertices.entries()) {
      b.positions.push(...positions[i]);
      b.normals.push(-1 / normal, slope / normal, 0);
      b.colors.push(tint.r, tint.g, tint.b);
      b.gloss.push(gloss);
      b.uvs.push(...(picture?.(...p) ?? plain()));
    }
    const contour = vertices.map(([x, y]) => new Vector2(x, y));
    let offset = edge.length;
    const cutouts = holes.map((hole) => {
      const start = offset;
      offset += hole.length;
      return contour.slice(start, offset);
    });
    for (const [a, c, d] of ShapeUtils.triangulateShape(contour.slice(0, edge.length), cutouts)) {
      const positive = contour[c].clone().sub(contour[a]).cross(contour[d].clone().sub(contour[a])) > 0;
      b.indices.push(first + a, first + (positive ? c : d), first + (positive ? d : c));
    }
  };
  const wall = (back: Face, near: Face, finish: Finish) => {
    for (const [i, a] of back.edge.entries()) {
      const j = (i + 1) % back.edge.length;
      const c = back.edge[j];
      const [d, e] = [near.edge[i], near.edge[j]];
      b.quad([point(a, back.depth), point(c, back.depth), point(e, near.depth), point(d, near.depth)],
        { color: finish.color, gloss: finish.gloss, uv: plain, tintAt: () => finish.tone ?? 1,
          uvAt: finish.picture && ((u, v) => finish.picture!((a[0] + (c[0] - a[0]) * u) * (1 - v) + (d[0] + (e[0] - d[0]) * u) * v,
            (a[1] + (c[1] - a[1]) * u) * (1 - v) + (d[1] + (e[1] - d[1]) * u) * v)) });
    }
  };
  const rings = (profiles: Face[], finish: Finish, cap = true) => {
    for (let i = 1; i < profiles.length; i++) wall(profiles[i - 1], profiles[i], finish);
    if (cap) face(profiles[profiles.length - 1], finish);
  };

  const lower = round([[857, 510], [857, 667], [302, 667], [137, 667], [119, 488]],
    [0, 105, 0, 160, 0], 0.90);
  const shell = front ? [...SHELL.slice(0, 9), ...lower, ...SHELL.slice(22)] : SHELL;
  const lip = front ? [...LIP.slice(0, 13), ...lower.slice(1, -1)] : LIP;
  const leatherEdge = front ? round([[111, 305], [470, 305], [541, 419], [584, 419], [585, 314],
    [649, 314], [649, 514], [530, 514], [477, 489], [151, 489], [145, 458], [121, 458]],
    [0, 10, 20, 12, 0, 8, 10, 20, 14, 20, 0, 0]) : LEATHER;
  const pad = front ? round([[132, 250], [481, 250], [469, 320], [132, 320]], [28, 22, 22, 28]) : PAD;
  const speaker = front ? round([[653, 326], [763, 326], [816, 412], [816, 488], [653, 488]],
    [20, 18, 14, 20, 20]) : SPEAKER;

  // Back of the door and of both open cavities. The red shell remains behind the panel.
  face({ edge: shell, depth: 0.002 }, { color: 0x242527 });
  rings([{ edge: shell, depth: 0.002 }, { edge: inset(shell, 477, 375, 0.985), depth: 0.011 }], { color: 0x303133 });
  const lipFace = inset(lip, 483, 607, 0.964, 0.81);
  rings([{ edge: lip, depth: 0.012 }, { edge: lip, depth: 0.038 },
    { edge: lipFace, depth: 0.054 }], { color: 0x3e3f41, gloss: 0.11 });
  // Turn the mouth down into the bin, then close the floor against the back.
  const mouth = lip.slice(0, 13);
  for (let i = 1; i < mouth.length; i++) {
    const [a, c] = [mouth[i - 1], mouth[i]];
    const low = ([x, y]: Point): Point => [x, y + 29];
    b.quad([point(c, 0.037), point(a, 0.037), point(low(a), 0.029), point(low(c), 0.029)],
      { uv: plain, color: 0x252628 });
    b.quad([point(low(a), 0.002), point(low(c), 0.002), point(low(c), 0.029), point(low(a), 0.029)],
      { uv: plain, color: 0x1f2022 });
  }

  // The soft upper bolster stops at the sloping wood strip.
  const bolster: Point[] = [[96, 118], [303, 118], [352, 123], [389, 135], [433, 155],
    [480, 172], [480, 256], [461, 269], [112, 313], [104, 303]];
  const field = inset(bolster, 282, 215, 0.965, 0.79);
  rings([{ edge: bolster, depth: 0.011 }, { edge: bolster, depth: 0.027 },
    { edge: inset(bolster, 282, 215, 0.983, 0.94), depth: 0.047 },
    { edge: field, depth: 0.04 }], { color: 0x505153, gloss: 0.14 }, false);
  rings([{ edge: field, depth: 0.04 }, { edge: inset(field, 282, 215, 0.90, 0.78), depth: 0.030 }],
    { color: 0x3c3d3f, gloss: 0.09 });
  const shoulderY = curve(field.slice(0, 6));
  for (let i = 0; i < 42; i++) {
    const stitch = (t: number, y: number) => {
      const x = field[0][0] + t * (field[5][0] - field[0][0]);
      return at(x, shoulderY(x) + y, 0.0405);
    };
    const [u, v] = [i / 42, (i + 0.64) / 42];
    b.quad([stitch(u, 0), stitch(v, 0), stitch(v, 1.2), stitch(u, 1.2)],
      { uv: plain, color: 0x676460 });
  }

  const wood: Point[] = [[476, 165], [504, 174], [539, 179], [567, 178], [582, 181],
    [586, 206], [585, 274], [567, 283], [480, 278], [477, 238]];
  const grain = on('door');
  const veneer = inset(wood, 530, 225, 0.92, 0.96);
  rings([{ edge: wood, depth: 0.014 }, { edge: wood, depth: 0.025 }, { edge: veneer, depth: 0.035 }],
    { color: 0x96938c, gloss: 0.48 }, false);
  face({ edge: veneer, depth: 0.035 }, { gloss: 0.32, picture: (x, y) => grain(485 + (x - 480) * 0.88, 191 + (y - 174) * 0.75) });

  // Front moulding and angled control shelf. The bezel surrounds an actual well.
  const slope = (y: number) => shelfDepth(size, y);
  const surround: Point[] = [[580, 179], [753, 179], [771, 185], [845, 185], [857, 196],
    [857, 228], [583, 228]];
  const apron: Point[] = [[583, 228], [857, 228], [852, 487], [842, 510], [647, 517], [647, 319], [619, 278]];
  const shelf = (_: number, y: number) => slope(y);
  const apronDepth = (_: number, y: number) => slope(228) - (y - 228) * 0.000107;
  const well = roundedRect(front ? 598 : 694, 187, front ? 168 : 65, 37, 8);
  const opening = inset(well, front ? 682 : 726, 205, 0.94, 0.77);
  const floor = { edge: opening, depth: floorDepth };
  face({ edge: surround, depth: shelf }, { color: 0x3e3f41, gloss: 0.17 }, [well]);
  const lock = roundedRect(663, 273, 41, 33, 6);
  const apronFace = { edge: apron, depth: apronDepth };
  const apronFinish = { color: 0x353638, gloss: 0.13 };
  wall({ edge: apron, depth: 0.011 }, apronFace, apronFinish);
  face(apronFace, apronFinish, front ? [lock] : []);
  const crease: Point[] = [[743, 230], [768, 230], [825, 337], [853, 388],
    [852, 483], [824, 417], [793, 352]];
  const fold = (x: number, y: number) => apronDepth(x, y) + 0.001;
  wall({ edge: crease, depth: fold },
    { edge: inset(crease, 807, 344, 0.82, 0.96), depth: (x, y) => apronDepth(x, y) + 0.006 },
    { color: 0x424345, gloss: 0.16 });
  face({ edge: inset(crease, 807, 344, 0.82, 0.96), depth: (x, y) => apronDepth(x, y) + 0.006 },
    { color: 0x404143, gloss: 0.14 });
  wall({ edge: surround, depth: 0.011 }, { edge: surround, depth: shelf }, { color: 0x303133 });
  mould = consolePlane(size);
  wall(floor, { edge: well, depth: 0 }, { color: 0x595b5c, gloss: 0.25 });
  face(floor, { color: 0x1b1c1e });
  mould = at;

  // The leather panel has a sculpted diagonal shoulder and an open finger well behind the moving pull.
  const leather = { tone: 1.40, picture: (x: number, y: number) => grain(177 + (x - 110) * 0.41, 360 + (y - 305) * 0.48) };

  rings([{ edge: leatherEdge, depth: 0.011 }, { edge: leatherEdge, depth: 0.036 },
    { edge: inset(leatherEdge, 385, 407, 0.963, 0.83), depth: 0.054 }], leather);
  const cushion: Point[] = [[159, 338], [385, 338], [410, 343], [425, 354],
    [499, 458], [511, 474], [488, 483], [175, 482], [160, 476], [151, 461], [151, 356]];
  rings([{ edge: cushion, depth: 0.054 }, { edge: inset(cushion, 304, 407, 0.95, 0.91), depth: front ? 0.065 : 0.063 },
    { edge: inset(cushion, 304, 407, 0.91, 0.83), depth: 0.055 }], leather);
  rings([{ edge: pad, depth: 0.023 }, { edge: pad, depth: 0.054 },
    { edge: inset(pad, 306, 282, 0.996, 0.91), depth: 0.069 },
    { edge: inset(pad, 306, 282, 0.985, 0.76), depth: (x) => 0.078 - Math.max(0, (x - 429) / 52) * 0.014 }],
    { tone: 1.27, picture: (x, y) => grain(152 + (x - 132) * 0.90, 260 + (y - 250) * 0.65), gloss: 0.15 });
  const seam = (x: number) => 332 + 0.014 * (x - 160);
  b.quad([at(159, seam(159), 0.055), at(458, seam(458), 0.055),
    at(458, seam(458) + 3, 0.0545), at(159, seam(159) + 3, 0.0545)], { uv: plain, color: 0x744829 });
  for (let x = 163; x < 454; x += 7) {
    b.quad([at(x, seam(x) - 0.5, 0.0555), at(x + 4, seam(x) - 1, 0.0555),
      at(x + 4, seam(x) + 0.5, 0.0555), at(x, seam(x) + 1, 0.0555)],
      { uv: plain, color: 0xb88358 });
  }
  const grip: Point[] = [[455, 290], [591, 290], [591, 431], [538, 438]];
  const innerGrip = inset(grip, 547, 357, 0.88, 0.89);
  wall({ edge: grip, depth: 0.046 }, { edge: innerGrip, depth: 0.019 }, { color: 0x37383a });
  face({ edge: innerGrip, depth: 0.019 }, { color: 0x303133 });
  for (const [x, y] of [[470, 337], [496, 378]]) {
    rings([{ edge: rect(x, y, 584 - x, 13, 4), depth: 0.020 },
      { edge: rect(x + 2, y + 2, 580 - x, 8, 3), depth: 0.030 }], { color: 0x424345, gloss: 0.13 });
  }

  const key = (x: number, y: number, w: number, h: number, depth: number, label?: string) => {
    const edge = rect(x, y, w, h, 1.7);
    const top = inset(edge, x + w / 2, y + h / 2, 0.91, 0.87);
    const crown = depth + keyHeight;
    rings([{ edge, depth }, { edge, depth: crown - 0.0015 },
      { edge: top, depth: crown }], { color: 0x454749, gloss: 0.24 }, false);
    face({ edge: top, depth: crown }, { color: 0x37393b, gloss: 0.21 });
    const legend = (edge: Point[]) => face({ edge, depth: crown + 0.0005 }, { color: 0xb1b2ae });
    if (label === 'lock' || label === 'unlock') {
      const [cx, cy] = [x + w / 2, y + h * 0.57];
      legend(rect(cx - 3.3, cy - 0.6, 6.6, 4.6, 0.6));
      const lift = label === 'unlock' ? 2.0 : 0;
      legend([[cx - 2.5, cy - 0.7 - lift], [cx - 2.5, cy - 3.6 - lift],
        [cx - 1.3, cy - 4.8 - lift], [cx + 1.3, cy - 4.8 - lift], [cx + 2.5, cy - 3.6 - lift],
        [cx + 2.5, cy], [cx + 1.3, cy], [cx + 1.3, cy - 3.4 - lift],
        [cx - 1.3, cy - 3.4 - lift], [cx - 1.3, cy - 0.7 - lift]]);
    } else if (label === 'mirror_select') {
      const [cx, cy] = [x + w / 2, y + h * 0.48];
      legend([[cx - 4.8, cy - 2.5], [cx - 3.6, cy - 2.5], [cx - 3.6, cy + 1.4],
        [cx - 1.2, cy + 1.4], [cx - 1.2, cy + 2.5], [cx - 4.8, cy + 2.5]]);
      legend([[cx + 1.2, cy - 2.5], [cx + 4.4, cy - 2.5], [cx + 5.0, cy - 1.7],
        [cx + 5.0, cy], [cx + 3.8, cy + 0.4], [cx + 5.0, cy + 2.5], [cx + 3.6, cy + 2.5],
        [cx + 2.4, cy + 0.4], [cx + 2.4, cy + 2.5], [cx + 1.2, cy + 2.5]]);
      face({ edge: rect(cx + 2.4, cy - 1.5, 1.5, 1.0, 0.1),
        depth: crown + 0.0008 }, { color: 0x454749 });
    } else {
      legend(rect(x + w * 0.28, y + h * 0.66, w * 0.44, 2.2, 0.65));
    }
  };
  mould = consolePlane(size);
  if (front) {
    for (const [name, x, y] of ROCKERS) control(name, () => key(x, y, rockerWidth, rockerHeight, floor.depth));
    control('dial', () => {
      const [cx, cy] = [DIAL_X, DIAL_Y];
      const [rx, ry] = [DIAL_RADIUS, DIAL_RADIUS * circleY(size)];
      const dial: Point[] = Array.from({ length: 32 }, (_, i) => [cx + rx * Math.cos(i * Math.PI / 16), cy + ry * Math.sin(i * Math.PI / 16)]);
      rings([{ edge: dial, depth: floor.depth }, { edge: dial, depth: dialDepth - 0.0017 },
        { edge: inset(dial, cx, cy, 0.93), depth: dialDepth }], { color: 0x8c9090, gloss: 0.4 }, false);
      face({ edge: inset(dial, cx, cy, 0.85), depth: dialDepth }, { color: 0x343638, gloss: 0.23 });
      face({ edge: inset(dial, cx, cy, 0.93), depth: dialDepth }, { color: 0x8c9090, gloss: 0.4 }, [inset(dial, cx, cy, 0.85).reverse()]);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        const arrow = [[0.77, 0], [0.49, 0.14], [0.49, -0.14]].map(([r, t]): Point =>
          [cx + rx * (r * Math.cos(a) - t * Math.sin(a)), cy + ry * (r * Math.sin(a) + t * Math.cos(a))]);
        face({ edge: arrow, depth: dialDepth + 0.0005 }, { color: 0xbfc2c0 });
      }
    });
    control('mirror_select', () => key(...SELECT, floor.depth, 'mirror_select'));
    const rim = inset(lock, 684, 289, 0.93);
    const tilted = consolePlane(size, true);
    const trimDepth = (x: number, y: number) => size.inner - tilted(x, y, 0)[0];
    mould = at;
    wall({ edge: rim, depth: trimDepth }, { edge: lock, depth: apronDepth },
      { color: 0x646663, gloss: 0.26 });
    mould = tilted;
    const innerRim = inset(rim, 684, 289, 0.91);
    face({ edge: rim, depth: 0 }, { color: 0x6c6c68, gloss: 0.32 }, [innerRim.slice().reverse()]);
    face({ edge: innerRim, depth: 0 }, { color: 0x242628, gloss: 0.17 });
    for (const [name, x, y, w, h] of LOCKS) control(name, () => key(x, y, w, h, 0, name));
  } else key(714, 193, 25, 24, floor.depth);
  mould = at;

  const rim = inset(speaker, 731, 407, 0.96);
  const mesh = inset(speaker, 731, 407, 0.90);
  rings([{ edge: speaker, depth: 0.066 }, { edge: rim, depth: 0.071 },
    { edge: mesh, depth: 0.068 }], { color: 0x92908c, gloss: 0.38 }, false);
  face({ edge: mesh, depth: 0.068 }, { picture: (x, y) => grain(673 + (x - 653) * 0.65, 377 + (y - 326) * 0.56) });
}

/** The handle on the picture: where its middle is on the panel, and its size. */
const [LEFT, RIGHT, TOP, LOW] = [444, 653, 269, 319];
export function handlePlace(size: DoorSize): { pivot: V3; middle: V3; long: number } {
  const at = place(size);
  const pivot = at(RIGHT - 12, (TOP + LOW) / 2, 0.055);
  const middle = at((LEFT + RIGHT) / 2, (TOP + LOW) / 2, 0.075);
  return { pivot, middle, long: at(LEFT, 294, 0)[2] - at(RIGHT, 294, 0)[2] };
}

/** The silver handle of a right-hand door, measured from its pivot at the front end: it lies along +z, and -x is into the cab. */
export function doorHandle(b: Builder, long: number) {
  const section: Point[] = [[-0.022, -0.019], [-0.022, 0.017], [-0.021, 0.021],
    [-0.016, 0.028], [-0.011, 0.030], [0.003, 0.030], [0.008, 0.024],
    [0.008, -0.024], [0.003, -0.029], [-0.014, -0.029], [-0.020, -0.024]];
  const tones = [0xa3a3a1, 0xa4a4a2, 0xc9cac8, 0x939492, 0x818280,
    0x727371, 0x616260, 0x565755, 0x575856, 0x727371, 0x8c8c8a];
  const ends = steps([0, 0.004, 0.008, long - 0.008, long - 0.004, long]);
  const taper = steps([0.73, 0.93, 1, 1, 0.93, 0.73]);
  const at = ([x, y]: Point, z: number): V3 => [-0.007 + (x + 0.007) * taper(z), y * taper(z), ends(z) - 0.014];
  for (const [i, a] of section.entries()) {
    const c = section[(i + 1) % section.length];
    b.surface(5, 1, (u, v) => at([a[0] + (c[0] - a[0]) * v, a[1] + (c[1] - a[1]) * v], u),
      { uv: plain, color: tones[i], gloss: 0.29 });
    for (const end of [0, 1]) {
      const [d, e] = end ? [c, a] : [a, c];
      const center = at([-0.007, 0], end);
      b.quad([at(d, end), at(e, end), center, center], { uv: plain, color: 0x797a78, gloss: 0.22 });
    }
  }
  // Its foot, which goes into the panel.
  b.box([0.04, 0.02, 0.024], [0.03, 0, 0.03], { uv: plain, color: 0x1a1b1d });
}
