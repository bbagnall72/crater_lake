import { ExtrudeGeometry, LatheGeometry, Path, Shape, TorusGeometry, Vector2 } from 'three';
import { Builder } from '../../../engine/build';

const plain = () => new Builder(() => [0.98, 0.98]);
const gold = 0xd9b571;
const hole = (y: number) => {
  const path = new Path();
  path.absarc(0, y, 0.0024, 0, Math.PI * 2, false);
  return path;
};

export function keyModel() {
  const b = plain();
  const tag = new Shape();
  tag.moveTo(-0.012, 0.037);
  tag.quadraticCurveTo(0, 0.052, 0.012, 0.037);
  tag.lineTo(0.021, 0.004);
  tag.lineTo(0.021, -0.004);
  tag.lineTo(0.012, -0.037);
  tag.quadraticCurveTo(0, -0.052, -0.012, -0.037);
  tag.lineTo(-0.021, -0.004);
  tag.lineTo(-0.021, 0.004);
  tag.holes.push(hole(0.039));
  b.add(new ExtrudeGeometry(tag, { depth: 0.003, bevelSegments: 1, bevelSize: 0.0005, bevelThickness: 0.0005, curveSegments: 4 }), {
    at: [0, 0, -0.0015],
    gloss: 0.26,
    uv: (p, n) => [(120 + (n.z < 0 ? -1 : 1) * p.x * 4400) / 1024, (200 - p.y * 4300) / 1024],
  });
  for (const side of [-1, 1]) {
    const rim = tag.getPoints(4);
    rim.push(rim[0]);
    b.pipe(
      rim.map((p) => [p.x * 0.955, p.y * 0.975, side * 0.002]),
      0.00055,
      {
        sides: 4,
        uv: () => [0.1, 0.02],
        gloss: 0.55,
      },
    );
    for (let i = 0; i < 5; i++) {
      const y = 0.031 + i * 0.002;
      const width = 0.025 - i * 0.0018;
      for (const end of [-1, 1]) {
        if (end > 0 && i > 2) continue;
        b.box([width, 0.001, 0.0012], [0, end * y, side * 0.002], { color: 0xeddac0, uv: () => [0.1, 0.02], gloss: 0.55 });
      }
    }
  }
  for (const z of [-0.00075, 0.00075]) b.add(new TorusGeometry(0.011, 0.00075, 4, 16), { at: [z, 0.05, 0], turn: [0, 72, 0], color: 0xe4dbbc, gloss: 0.9 });

  const key = new Shape();
  key.moveTo(-0.009, -0.01);
  key.lineTo(-0.009, 0.001);
  key.quadraticCurveTo(0, 0.01, 0.009, 0.001);
  for (const [x, y] of [
    [9, -10],
    [5, -12],
    [5, -15],
    [3, -17],
    [4, -20],
    [2, -23],
    [4, -25],
    [3, -28],
    [4, -31],
    [1, -35],
    [3, -37],
    [2, -40],
    [-2, -44],
    [-4, -43],
    [-4, -12],
  ])
    key.lineTo(x / 1000, y / 1000);
  key.holes.push(hole(0));
  for (const sign of [-1, 1]) {
    const notch = new Path();
    notch.moveTo(sign * 0.004, -0.003);
    notch.lineTo(sign * 0.007, -0.001);
    notch.lineTo(sign * 0.007, -0.006);
    key.holes.push(notch);
  }
  const brass = plain();
  brass.add(new ExtrudeGeometry(key, { depth: 0.0018, bevelEnabled: false, curveSegments: 4 }), { color: 0xb79856, gloss: 0.7 });
  for (const z of [0, 0.0018]) brass.box([0.0012, 0.031, 0.0004], [-0.002, -0.027, z], { color: 0x5f4717 });
  b.join(brass, [0.004, 0.043, -0.008], [0, 0, 42]);
  b.shade((_, n) => 0.64 + 0.34 * Math.abs(n.z) + 0.32 * n.y);
  return b;
}

export function penModel() {
  const b = plain();
  const black = 0x111217;
  const barrel = (profile: [number, number][], color: number) =>
    b.lathe(
      profile.map(([r, y]) => [r / 1000, y / 1000]),
      [0, 0, 0],
      { color, turn: [90, 0, 0], gloss: 0.65, sides: 16 },
    );
  barrel(
    [
      [0, -75],
      [2.6, -75],
      [2.8, -74],
      [2.8, -64],
    ],
    black,
  );
  barrel(
    [
      [3, -65],
      [4.8, -65],
      [5.2, -64],
      [5.2, -62],
      [5.6, -62],
      [5.6, -61],
    ],
    gold,
  );
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16;
    const point = (r: number, z: number, angle: number): [number, number, number] => [r * Math.cos(angle), r * Math.sin(angle), z];
    const next = a + Math.PI / 16;
    b.quad([point(0.0052, -0.061, a), point(0.0052, -0.061, next), point(0.0058, -0.005, next), point(0.0058, -0.005, a)], {
      color: [0x263c35, 0x537869, 0x669389, 0x34594f][i % 4],
      gloss: 0.65,
    });
  }
  barrel(
    [
      [5.9, -5],
      [5.9, -2.5],
    ],
    gold,
  );
  // Separate halves keep each inscription on its own side of the barrel.
  const profile = [
    [5.8, -2.5],
    [5.75, 30],
    [5.3, 49],
    [4.4, 62],
    [2, 76],
    [1, 76],
  ].map(([r, y]) => new Vector2(r / 1000, y / 1000));
  for (const side of [-1, 1]) {
    b.add(new LatheGeometry(profile, 8, (side * Math.PI) / 2, Math.PI), {
      turn: [90, 0, 0],
      gloss: 0.45,
      uv: (p) => [(775 - p.y * 9900) / 1024, (836 + (side < 0 ? 72 : 0) + Math.max(-30, Math.min(30, side * p.x * 7000))) / 1024],
    });
  }
  barrel(
    [
      [1, 76],
      [0.6, 79],
      [0, 80],
    ],
    0xbdb4a6,
  );
  // The clip lies a quarter turn round from both lines of type.
  b.pipe(
    [
      [-0.004, 0, -0.063],
      [-0.008, 0, -0.062],
      [-0.008, 0, -0.057],
    ],
    0.00085,
    { color: gold, gloss: 0.8 },
  );
  b.lathe(
    [
      [0.0022, -0.062],
      [0.0014, -0.056],
      [0.0017, -0.038],
      [0.0022, -0.027],
      [0.0018, -0.023],
      [0, -0.021],
    ],
    [-0.008, 0, 0],
    { sides: 8, scale: [0.38, 1, 1], turn: [90, 0, 0], color: gold, gloss: 0.8 },
  );
  b.ball(0.0018, [-0.0068, 0, -0.026], { scale: [0.8, 1, 2], sides: 6, color: gold, gloss: 0.7 });
  b.shade((_, n) => 0.8 + 0.2 * Math.abs(n.y) + 0.21 * n.x);
  return b;
}
