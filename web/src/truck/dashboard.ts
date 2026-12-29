import { ExtrudeGeometry, Path, Shape, ShapeGeometry, TorusGeometry, Vector2 } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Builder, type Uv } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { drawHoodRelease } from '../objects/truckParts';
import { DIAL, dialAngle, figures } from './speedometer';

const black = 0x101217, leather = 0x34363b, rubber = 0x212329, silver = 0xbcc1c4, bronze = 0xb3a8a4, slate = 0x4c4e52;
const ice = 0xd3f4ff, blue = 0x46baff, red = 0xff593e;

/** Metres that the dashboard was raised, so that its top is level with the lower edge of the glass. Whatever is on it goes along. */
export const DASH_UP = 0.1;
export const GLOVE_HINGE: V3 = [0.519, 0.911, -0.924];
export const GLOVE_HANDLE: V3 = [-0.146, 0.103, 0.015];
export const GLOVE_MOUTH = { left: 0.295, right: 0.743, floor: 0.912, top: 1.074, back: -1.142, front: -0.947 };

// Panel dimensions in millimetres. z is the front face.
function panel(b: Builder) {
  return (x: number, y: number, z: number, w: number, h: number, d: number, color: number, r = 0, gloss = 0.15) => {
    const at: V3 = [x / 1000, y / 1000, (z - d / 2) / 1000];
    if (r) b.add(new RoundedBoxGeometry(w / 1000, h / 1000, d / 1000, 1, r / 1000), { at, color, gloss });
    else b.box([w / 1000, h / 1000, d / 1000], at, { color, gloss });
  };
}

// Fine marks on the displays and switches.
function line(b: Builder, x: number, y: number, z: number, w: number, color: number, points: number[][]) {
  for (let i = 1; i < points.length; i++) {
    const [a, c] = points[i - 1], [dx, dy] = [points[i][0] - a, points[i][1] - c];
    const scale = w / Math.hypot(dx, dy);
    b.surface(1, 1, (u, v) => [(x + a + dx * u - dy * scale * (v - 0.5)) / 1000,
      (y + c + dy * u + dx * scale * (v - 0.5)) / 1000, z / 1000], { color });
  }
}

// A moulded face with a bevel following its outline.
function mould(b: Builder, outline: number[][], z: number, depth: number, r: number, color: number, gloss = 0.16) {
  const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
  const body = new ExtrudeGeometry(shape, { depth: depth - 2 * r, bevelSize: r, bevelThickness: r, bevelSegments: 2 });
  b.add(body, { at: [0, 0, (z - depth + r) / 1000], scale: [0.001, 0.001, 0.001], color, gloss });
}

const RELEASE_PIVOT: V3 = [-0.585, -0.111, -0.064];

export function hoodReleasePivot(tilt: number): V3 {
  const [x, y, z] = RELEASE_PIVOT;
  const angle = tilt * Math.PI / 180;
  return [x, 1 + DASH_UP + y * Math.cos(angle) - z * Math.sin(angle),
    -0.939 + y * Math.sin(angle) + z * Math.cos(angle)];
}

function lowerFascia(b: Builder, uv: Uv, tilt: number, movingRelease: boolean) {
  const rounded = (x: number, y: number, w: number, h: number, r: number) => {
    const shape = new Shape();
    shape.moveTo(x + r, y);
    shape.lineTo(x + w - r, y);
    shape.quadraticCurveTo(x + w, y, x + w, y + r);
    shape.lineTo(x + w, y + h - r);
    shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    shape.lineTo(x + r, y + h);
    shape.quadraticCurveTo(x, y + h, x, y + h - r);
    shape.lineTo(x, y + r);
    shape.quadraticCurveTo(x, y, x + r, y);
    return shape;
  };
  const fascia = rounded(-805, -257, 1064, 415, 22);
  const mouth = rounded(-625, -249, 80, 159, 11);
  const throat = rounded(-621, -245, 72, 151, 8);
  const floor = rounded(-617, -241, 64, 143, 7);
  fascia.holes.push(mouth);
  const scale: V3 = [0.001, 0.001, 0.001];
  b.add(new ShapeGeometry(fascia, 4), { at: [0, 0, -0.044], scale, color: leather, gloss: 0.15 });
  const wall = (outer: Shape, inner: Shape, start: number, end: number, color: number) => {
    const a = outer.getPoints(4), c = inner.getPoints(4);
    const point = (p: Vector2, z: number): V3 => [p.x / 1000, p.y / 1000, z];
    for (let i = 1; i < a.length; i++) {
      b.quad([point(a[i - 1], start), point(a[i], start), point(c[i], end), point(c[i - 1], end)], { color, gloss: 0.12 });
    }
  };
  // Return the exposed perimeter into the dash behind the fascia.
  const edge = fascia.getPoints(4);
  for (let i = 1; i < edge.length; i++) {
    const [a, c] = [edge[i - 1], edge[i]];
    b.quad([[c.x / 1000, c.y / 1000, -0.044], [a.x / 1000, a.y / 1000, -0.044],
      [a.x / 1000, a.y / 1000, -0.167], [c.x / 1000, c.y / 1000, -0.167]], { color: leather, gloss: 0.1 });
  }
  wall(mouth, throat, -0.044, -0.048, 0x303237);
  wall(throat, floor, -0.048, -0.111, 0x25262a);
  b.add(new ShapeGeometry(floor, 4), { at: [0, 0, -0.111], scale, color: 0x202125 });
  // The barrel is held by a cheek on either side of the paddle.
  for (const side of [-1, 1]) {
    b.rod(0.014, 0.006, [RELEASE_PIVOT[0] + side * 0.03, RELEASE_PIVOT[1], RELEASE_PIVOT[2]],
      { turn: [0, 0, 90], sides: 14, color: 0x303035, gloss: 0.15 });
  }
  if (!movingRelease) b.join(drawHoodRelease().project(uv), RELEASE_PIVOT, [-tilt, 0, 0]);
}

export function dashboard(b: Builder, uv: Uv, lock: V3, tilt: number, movingRelease = false) {
  const pad = panel(b);
  const up = DASH_UP * 1000;
  // Break the lower dash around the glove-box opening.
  pad(-730, 916 + up / 2, -993, 160, 369 + up, 317, leather, 12);
  pad(-140, 916 + up / 2, -993, 808, 369 + up, 317, leather, 12);
  pad(-598, 916 + up / 2, -1110, 124, 369 + up, 200, leather);
  pad(792, 916 + up / 2, -993, 36, 369 + up, 317, leather, 8);
  pad(519, 809, -993, 516, 190, 317, leather);
  pad(519, 1138, -993, 516, 124, 317, leather);
  gloveBin(b);
  pad(0, 1092 + up, -1030, 1620, 92, 275, slate, 35);
  pad(0, 870, -1260, 1600, 500, 20, black);
  // The top of the dashboard goes on under the glass, all the way to its lower edge and into both corners.
  b.surface(14, 5, (u, v) => {
    const x = (u - 0.5) * 2 * (0.8 + 0.075 * v);
    const glass = -1.42 + 0.13 * (x / 0.84) ** 2 - 0.012;
    return [x, 1.137 + DASH_UP + (0.105 - DASH_UP) * v, -1.235 + (glass + 1.235) * v];
  }, { color: 0x2a2b2c });
  for (const s of [-1, 1]) b.surface(3, 3, (u, v) => [s * (0.79 + v * 0.085), 1.1 + v * 0.15, s > 0 ? -1.12 - u * 0.24 : -1.36 + u * 0.24], { color: 0x232425 });
  for (const s of [-1, 1]) b.box([0.02, 0.2, 0.19], [s * 0.853, 1.135, -1.295], { color: 0x232425 });
  const face = new Builder(uv);
  const p = panel(face);
  lowerFascia(face, uv, tilt, movingRelease);
  p(792, -35, -44, 26, 393, 174, leather, 6);
  p(519, 69, -44, 520, 186, 174, leather);
  p(519, -207, -44, 520, 49, 174, leather);
  p(0, 61, -19, 1580, 163, 82, black, 34);
  // The passenger pad falls away above the end vent.
  mould(face, [[228, 132], [644, 126], [658, 147], [744, 149], [716, 164], [274, 191], [228, 191]], -10, 171, 10, slate);
  p(458, 62, -10, 397, 122, 50, 0x303032, 15);
  insert(face);
  p(451, 7, -6, 350, 3, 5, 0x696467);
  p(519, -203, -31, 530, 39, 54, leather, 9);

  const hood = [[-623, 14], [-621, 125]];
  for (let i = 0; i <= 16; i++) {
    const angle = Math.PI * i / 16;
    hood.push([-420 - 200 * Math.cos(angle), 134 + 64 * Math.sin(angle)]);
  }
  hood.push([-217, 34], [-252, 14]);
  mould(face, hood, 18, 192, 14, leather);
  mould(face, hood.map(([x, y]) => [x, y - 12]), 19, 42, 5, black);
  instruments(face);
  centre(face);
  for (const x of [-713, 713]) outerVent(face, x);
  trim(face);
  navigation(face);
  controls(face);
  b.join(face, [0, 1 + DASH_UP, -0.939], [tilt, 0, 0]);
  pad(lock[0] * 1000, lock[1] * 1000, lock[2] * 1000, 66, 70, 120, rubber, 12);
  const from = b.corners;
  b.pipe([[-0.42, 0.94, -1.025], [-0.42, 1.045, -0.79]], 0.052, { color: black, sides: 14 });
  b.pipe([[-0.389, 1.017, -0.867], [-0.29, 1.086, -0.885], [-0.223, 1.146, -0.898]], 0.009, { color: rubber, sides: 8 });
  b.lathe([[0.009, 0], [0.016, 0.012], [0.016, 0.053], [0.014, 0.056], [0, 0.056]],
    [-0.258, 1.115, -0.891], { color: rubber, turn: [-11, 0, -48], sides: 14 });
  b.rod(0.0165, 0.004, [-0.221, 1.148, -0.897], { color: silver, turn: [-11, 0, -48], sides: 14, gloss: 0.46 });
  for (let i = from; i < b.corners; i++) b.positions[i * 3 + 1] += DASH_UP;
}

function gloveBin(b: Builder) {
  const { left, right, floor, top, back, front } = GLOVE_MOUTH;
  const x = (left + right) / 2, y = (floor + top) / 2, z = (back + front) / 2;
  const wide = right - left, high = top - floor, deep = front - back;
  const felt = { color: 0x34353a, gloss: 0 };
  b.box([wide, 0.012, deep], [x, floor - 0.006, z], felt);
  b.box([wide, 0.012, deep], [x, top + 0.006, z], felt);
  b.box([wide, high, 0.012], [x, y, back - 0.006], felt);
  for (const side of [left - 0.006, right + 0.006]) {
    b.box([0.012, high, deep], [side, y, z], felt);
    b.box([0.029, high, 0.014], [side + Math.sign(side - x) * 0.014, y, front - 0.007], { color: rubber });
  }
}

/** The glove-box door, in the same tilted coordinates as the rest of the fascia. */
export function gloveDoor(b: Builder, uv: Uv, tilt: number) {
  const door = new Builder(uv);
  const p = panel(door);
  const rounded = (path: Path, x: number, y: number, w: number, h: number, r: number) => {
    path.moveTo(x + r, y);
    path.lineTo(x + w - r, y);
    path.quadraticCurveTo(x + w, y, x + w, y + r);
    path.lineTo(x + w, y + h - r);
    path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    path.lineTo(x + r, y + h);
    path.quadraticCurveTo(x, y + h, x, y + h - r);
    path.lineTo(x, y + r);
    path.quadraticCurveTo(x, y, x + r, y);
  };
  const face = new Shape(), recess = new Path();
  rounded(face, 259, -178, 520, 152, 14);
  rounded(recess, 318, -101, 110, 32, 8);
  face.holes.push(recess);
  door.add(new ExtrudeGeometry(face, { depth: 11, bevelThickness: 2, bevelSize: 2, bevelSegments: 1, curveSegments: 3 }), {
    at: [0, 0, -0.039], scale: [0.001, 0.001, 0.001], color: 0x505359, gloss: 0.12,
  });
  p(519, -103, -39, 518, 148, 13, 0x383a3f, 5);
  p(519, -63, -50, 477, 8, 15, rubber, 3);
  p(373, -85, -37, 108, 30, 6, black, 2);
  p(382, -82, -25, 79, 17, 11, 0x373b3e, 5);
  door.rod(0.007, 0.003, [0.337, -0.085, -0.033], { color: 0x686b6e, turn: [90, 0, 0], sides: 10 });
  p(337, -85, -31, 2, 6, 1, black);
  b.join(door, [0, 1 + DASH_UP, -0.939], [tilt, 0, 0]);
}

// A shallow bow catches the light along the brushed passenger insert.
function insert(b: Builder) {
  b.surface(4, 14, (u, v) => [0.271 + 0.375 * u, 0.012 + 0.099 * v, -0.009 + 0.002 * Math.sin(Math.PI * v)], {
    color: 0x434345, gloss: 0.22,
    tintAt: (u, v) => (0.48 + v * 0.6 + 0.06 * Math.cos(v * 96)) * (0.91 + 0.09 * Math.sin(u * Math.PI)),
  });
}

function centre(b: Builder) {
  const p = panel(b);
  const crown = [[-166, -45], [-178, 149], [-174, 174], [-153, 195], [-117, 216], [-94, 219],
    [144, 219], [164, 216], [204, 195], [226, 174], [230, 149], [224, -45]];
  mould(b, crown, -8, 196, 19, 0x747578, 0.28);
  mould(b, crown, -5, 63, 11, leather);
  mould(b, crown, -2, 35, 5, black);
  for (const x of [-136, 191]) {
    p(x, 130, 3, 69, 116, 22, leather, 10);
    vent(b, x, 130, 6, 63, 108);
  }
  p(191, 37, 5, 64, 60, 20, rubber, 8);
  p(191, 37, 11, 54, 47, 25, leather, 7);
  p(191, 37, 14, 33, 5, 5, silver);
  for (const x of [-36, 84]) {
    p(x, 204, 17, 57, 22, 14, leather, 3);
    p(x, 204, 18, 14, 2, 2, silver);
  }
}

// Nearly flat on the face, rolling back into the dash at both edges.
function trim(b: Builder) {
  const p = panel(b);
  for (const side of [-1, 1]) {
    b.surface(32, 8, (u, v) => {
      const t = 32 * (side > 0 ? u : 1 - u);
      const a = Math.PI * (v - 0.5);
      const width = 15 + 4 * Math.min(1, Math.max(0, (t - 14) / 4));
      const r = width * Math.sin(a);
      let x = 0, y = 0, z = -5;
      if (t <= 16) {
        x = t * 46;
        const start = side > 0 ? 225 : 178;
        const rise = (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, (x - start) / 148)))) / 2;
        y = -61 + 41 * rise + r;
        z += 19 * (1 - rise);
      } else if (t <= 22) {
        const angle = (t - 16) * Math.PI / 12;
        x = 736 + (48 - r) * Math.sin(angle);
        y = 28 - (48 - r) * Math.cos(angle);
      } else if (t <= 24) {
        x = 784 - r;
        y = 28 + (t - 22) * 34;
      } else if (t <= 30) {
        const angle = (t - 24) * Math.PI / 12;
        x = 736 + (48 - r) * Math.cos(angle);
        y = 96 + (48 - r) * Math.sin(angle);
      } else {
        x = 736 - (t - 30) * 40;
        y = 144 - r;
      }
      return [side * x / 1000, y / 1000, (z - 2 * Math.sin(a) ** 2 - 15 * Math.sin(a) ** 14) / 1000];
    }, { color: bronze, gloss: 0.24 });
    p(side * 784, 65, 0, 39, 27, 23, silver, 4, 0.55);
    p(side * 784, 65, 1, 5, 22, 3, leather);
  }
}

function outerVent(b: Builder, x: number) {
  vent(b, x, 59, -10, 108, 115);
  const p = panel(b);
  p(x - Math.sign(x) * 56, 60, -7, 11, 106, 20, 0x625f5d, 5, 0.45);
  for (let i = -2; i <= 2; i++) p(x + i * 7, 7, -7, 3, 2, 4, silver);
}

function vent(b: Builder, x: number, y: number, z: number, w: number, h: number) {
  const p = panel(b);
  p(x, y, z, w, h, 38, 0x08090b, 17);
  for (let i = -3; i <= 3; i++) p(x, y + i * h / 8, z + 4, w - 14, 2, 7, 0x48494b);
  for (const s of [-1, 1]) p(x + s * w / 5, y, z + 2, 3, h - 12, 5, rubber);
  p(x, y, z + 10, 31, 12, 13, 0x515154, 4);
  for (const side of [-1, 1]) p(x + side * 12, y, z + 11, 4, 10, 6, silver);
  p(x, y + 2, z + 11, 20, 2, 3, 0x86878b);
}

function instruments(b: Builder) {
  const p = panel(b);
  p(-420, 92, 21, 348, 119, 40, 0x11243d, 18);
  for (const x of [-0.526, -0.314]) {
    b.surface(36, 1, (u, v) => {
      const a = (1.25 - 1.5 * u) * Math.PI;
      return [x + (0.043 + v * 0.0015) * Math.cos(a), 0.09 + (0.043 + v * 0.0015) * Math.sin(a), 0.022];
    }, { color: 0x71a9c7 });
    for (let i = 0; i <= 24; i++) {
      const a = (-135 + i * 11.25) * Math.PI / 180;
      b.surface(1, 1, (u, v) => {
        const r = 0.04 - (1 - v) * (i % 3 ? 0.003 : 0.007);
        return [x + r * Math.sin(a) + (u - 0.5) * 0.002 * Math.cos(a),
          0.09 + r * Math.cos(a) - (u - 0.5) * 0.002 * Math.sin(a), 0.022];
      }, { color: i % 3 ? 0x6499be : ice });
    }
  }
  // The left dial counts miles an hour. Its needle, and the number in the right one, are in speedometer.ts.
  for (let mph = 0; mph <= DIAL; mph += 20) {
    const a = dialAngle(mph);
    figures(b, String(mph), -0.526 + 0.0262 * Math.sin(a), 0.09 + 0.0262 * Math.cos(a), 0.0225, 0.0075, ice);
  }
  b.rod(0.005, 0.003, [-0.526, 0.09, 0.024], { color: silver, turn: [90, 0, 0] });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 6; i++) p(-420 + s * (12 + i * 6), 133, 23, 4, 6, 2, i < 4 ? blue : silver);
    b.pipe([[-0.42 + s * 0.024, 0.115, 0.023], [-0.42 + s * 0.057, 0.055, 0.023]], 0.0015, { color: blue });
  }
  // "mph" under the number.
  const letters = (x: number, points: number[][]) => line(b, x, 66, 22.6, 1.1, 0x71a9c7, points);
  letters(-325, [[-3, -2.5], [-3, 2.5], [0, 2.5], [0, -2.5]]);
  letters(-325, [[0, 2.5], [3, 2.5], [3, -2.5]]);
  letters(-314, [[-2, -5], [-2, 2.5], [2, 2.5], [2, -2.5], [-2, -2.5]]);
  letters(-304, [[-2, -2.5], [-2, 5]]);
  letters(-304, [[-2, 2.5], [2, 2.5], [2, -2.5]]);
  // Rear view of the truck between the lane marks.
  mould(b, [[-442, 84], [-438, 100], [-432, 106], [-408, 106], [-402, 100], [-398, 84]], 24, 3, 1, 0x8aacd0);
  p(-420, 96, 25, 29, 12, 2, 0x233954);
  p(-420, 78, 26, 46, 16, 4, 0x446382);
  for (const x of [-439, -401]) p(x, 77, 27, 5, 11, 2, red);
}

function navigation(b: Builder) {
  panel(b)(24, 81, 12, 252, 188, 22, 0x07090c, 0, 0.1);
}

/** The black centre turns inside the satin ring. */
export function volumeFace() {
  return new Builder()
    .rod(0.014, 0.003, [0, 0, 0.0185], { sides: 20, turn: [90, 0, 0], color: black })
    .box([0.003, 0.008, 0.002], [0, 0.009, 0.021], { color: ice })
    .build();
}

function controls(b: Builder) {
  const p = panel(b);
  mould(b, [[-179, -57], [-177, -183], [-162, -211], [-123, -220], [171, -220], [210, -211],
    [225, -183], [229, -57]], 3, 112, 13, leather);
  p(24, -142, 7, 381, 134, 54, black, 18);
  p(24, -205, 6, 246, 37, 44, 0x0c0d0f, 14);
  p(24, -225, 13, 244, 11, 36, leather, 5);

  p(-707, -112, -25, 166, 135, 61, black, 16);
  for (const [x, y, radius, z] of [[-136, 37, 23, 5], [-715, -102, 21, -22], [-30, -103, 17, 10], [78, -103, 17, 10],
    [-73, -158, 23, 10], [121, -158, 23, 10]]) {
    for (const [r, depth, color] of [[radius + 3, 7, rubber], [radius, 18, 0xf2f5fc], [radius - 3, 20, black]]) {
      if (x === -30 && color === black) continue;
      b.rod(r / 1000, depth / 1000, [x / 1000, y / 1000, (z + depth / 2) / 1000], { color, sides: 20, turn: [90, 0, 0], gloss: color === black ? 0.035 : 0.5 });
    }
    if (x === -30) continue;
    p(x, y + 9, z + 21, 3, 6, 2, ice);
    p(x, y - 4, z + 21, 12, 3, 2, y === -158 ? (x < 0 ? blue : red) : silver);
  }
  for (const y of [-103, -158]) {
    const count = y === -103 ? 2 : 4;
    p(24, y, 10, 250, 32, 17, rubber, 7);
    for (const side of [-1, 1]) p(24, y + 15 * side, 11, 196, 2, 3, 0x666569);
    for (let i = 0; i < count; i++) {
      const x = 24 + (i - (count - 1) / 2) * 32;
      p(x, y, 15, 30, 24, 11, leather, 4);
      p(x, y, 16, 14, 3, 2, silver);
      p(x, y + 7, 16, 6, 2, 2, i ? ice : 0xffb562);
    }
  }
  for (const x of [-133, 181]) for (const y of [-111, -165]) {
    p(x, y, 14, 53, 46, 24, 0x404143, 8);
    if (y === -111) {
      const sign = x < 0 ? -1 : 1;
      for (const dx of [-5, 5]) line(b, x + dx, y, 15, 2, ice, [[-3 * sign, 5], [3 * sign, 0], [-3 * sign, -5]]);
    } else {
      line(b, x, y, 15, 2, silver, [[-11, 5], [-7, -5], [7, -5], [11, 5], [0, 8], [-11, 5]]);
      for (const dx of [-4, 0, 4]) line(b, x + dx, y, 15, 1.5, x < 0 ? blue : ice, [[0, -2], [0, 4]]);
    }
  }
  for (const x of [-763, -666]) for (const y of [-79, -103, -127]) {
    p(x, y, -20, 32, 20, 8, leather);
    p(x, y, -19, 14, 3, 2, silver);
  }
}

// Round the horn pad gently into the three spokes.
function horn(wheel: Builder) {
  const round = (x: number) => Math.sign(x) * Math.abs(x) ** 0.56;
  wheel.surface(40, 12, (u, v) => {
    const angle = u * 2 * Math.PI, a = Math.PI * (v - 0.5);
    const y = round(Math.sin(angle)) * round(Math.cos(a));
    const x = round(Math.cos(angle)) * round(Math.cos(a));
    return [x * (0.084 + 0.006 * y), 0.072 * y - 0.005, 0.035 * round(Math.sin(a)) - 0.004];
  }, { color: 0x3c3d40, gloss: 0.18 });
}

export function steering(uv: Uv, mount: { at: V3; tilt: number }) {
  const wheel = new Builder(uv);
  const p = panel(wheel);
  wheel.add(new TorusGeometry(0.17, 0.0175, 10, 48), { color: 0x212124, gloss: 0.22 });
  for (const s of [-1, 1]) {
    for (const a of [-42, 42]) {
      const t = a * Math.PI / 180;
      wheel.surface(12, 3, (u, v) => {
        const r = 0.0176 + 0.0007 * Math.sin(Math.PI * v);
        const a = (s > 0 ? t : Math.PI - t) + 0.012 * (0.5 - v);
        const d = 0.17 + r * Math.cos(2 * Math.PI * u);
        return [d * Math.cos(a), d * Math.sin(a), r * Math.sin(2 * Math.PI * u)];
      }, { color: black });
    }
    p(s * 108, 0, 7, 117, 73, 37, rubber, 17);
    p(s * 109, 2, 10, 66, 54, 19, 0x818184, 9);
    p(s * 109, 2, 12, 62, 50, 16, black, 8);
    for (const dx of [-14, 14]) for (const dy of [-13, 2, 17]) {
      const x = s * 109 + dx;
      p(x, dy, 14, 26, 13, 5, leather);
      if (dx === -14 || dy === 2) {
        p(x, dy, 15, 8, 1.5, 2, silver);
        if (dy === 17) p(x, dy, 15, 1.5, 7, 2, silver);
      } else {
        const dir = dy === -13 ? -1 : 1;
        line(wheel, x, dy, 15, 1.5, silver, [[-4, -2 * dir], [0, 2 * dir], [4, -2 * dir]]);
      }
    }
  }
  mould(wheel, [[-62, -56], [-55, -127], [-45, -143], [-26, -148], [26, -148], [45, -143],
    [55, -127], [62, -56]], 6, 34, 9, 0x505155, 0.35);
  mould(wheel, [[-49, -82], [-45, -121], [-41, -129], [-33, -133], [33, -133], [41, -129], [45, -121], [49, -82]],
    10, 20, 6, 0x626367, 0.43);
  p(0, -108, 12, 88, 44, 32, rubber, 14);
  p(0, -110, 14, 79, 32, 24, 0x08090b, 11);
  const pad = new Builder(uv);
  horn(pad);
  for (const [r, z, color] of [[12, 31, 0x8b8c8e], [10, 33, 0x15212c]]) {
    pad.rod(r / 1000, 0.003, [0, 0, z / 1000], { turn: [90, 0, 0], scale: [2.3, 1, 1], sides: 24, color, gloss: 0.24 });
  }
  return {
    wheel: new Builder(uv).join(wheel, mount.at, [mount.tilt, 0, 0]),
    pad: new Builder(uv).join(pad, mount.at, [mount.tilt, 0, 0]),
  };
}
