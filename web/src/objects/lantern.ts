import { Group, Mesh, MeshPhongMaterial, type Vector3 } from 'three';
import { Builder } from '../engine/build';
import { furniturePaint, plain } from './furniturePaint';

export const BULB = 0.145,
  HANDLE = 0.425;
const red = { uv: (p: Vector3): [number, number] => [0.75 + 2.32 * p.x, 0.31 + 0.115 * Math.sin(p.y * 44)], color: 0xfffafa, gloss: 0.35 };
const iron = { color: 0x67615a, sides: 4 };
function draw() {
  const b = new Builder(plain),
    bail = new Builder(plain),
    glass = new Builder();
  b.lathe(
    [
      [0, 0],
      [0.08, 0],
      [0.08, 0.005],
      [0.076, 0.014],
      [0.066, 0.021],
      [0.065, 0.043],
      [0.061, 0.052],
      [0.053, 0.061],
      [0.038, 0.068],
      [0, 0.069],
    ],
    [0, 0, 0],
    red,
  );
  b.lathe(
    [
      [0, 0.19],
      [0.046, 0.19],
      [0.032, 0.202],
      [0.032, 0.225],
      [0.055, 0.225],
      [0.055, 0.228],
      [0.041, 0.235],
      [0.041, 0.253],
      [0.039, 0.255],
      [0.039, 0.272],
      [0.037, 0.275],
      [0.03, 0.28],
      [0.029, 0.281],
      [0, 0.281],
      [0, 0.289],
      [0.03, 0.29],
      [0.043, 0.292],
      [0, 0.302],
    ],
    [0, 0, 0],
    red,
  );
  glass.lathe(
    [
      [0.039, 0.094],
      [0.056, 0.112],
      [0.06, 0.14],
      [0.055, 0.172],
      [0.041, 0.192],
    ],
    [0, 0, 0],
  );
  b.rod(0.038, 0.026, [0, 0.081, 0], { color: 0x70412e });
  for (const s of [-1, 1]) {
    b.pipe(
      [
        [0.046, 0.058],
        [0.068, 0.059],
        [0.08, 0.064],
        [0.087, 0.074],
        [0.088, 0.084],
        [0.074, 0.225],
        [0.071, 0.236],
        [0.064, 0.244],
        [0.054, 0.248],
        [0.036, 0.248],
      ].map(([x, y]) => [x * s, y, 0]),
      0.013,
      { ...red, sides: 8 },
    );
    bail.pipe(
      [
        [0.086, 0],
        [0.084, 0.033],
        [0.09, 0.087],
        [0.089, 0.111],
        [0.083, 0.133],
        [0.071, 0.152],
        [0.055, 0.168],
        [0.033, 0.181],
        [0.012, 0.188],
        [0, 0.195],
      ].map(([x, y]) => [x * s, y, 0]),
      0.0023,
      iron,
    );
  }
  b.pipe(
    Array.from({ length: 15 }, (_, i) => [0.014 * Math.sin((i * Math.PI) / 7), 0.32 - 0.018 * Math.cos((i * Math.PI) / 7), 0]),
    0.0016,
    { ...red, sides: 4 },
  );
  const rust = { color: 0x754635, gloss: 0.26, sides: 12 };
  b.lathe(
    [
      [0.036, 0.087],
      [0.046, 0.091],
      [0.046, 0.096],
      [0.018, 0.098],
      [0.014, 0.105],
      [0.007, 0.107],
      [0.007, 0.123],
      [0, 0.123],
    ],
    [0, 0, 0],
    rust,
  );
  b.rod(0.004, 0.036, [0.036, 0.081, 0.018], { ...rust, turn: [0, 0, 90] });
  b.rod(0.011, 0.007, [0.054, 0.081, 0.018], { ...iron, sides: 10, turn: [0, 0, 90] });
  const bulb = new Builder(plain);
  bulb.ball(0.014, [0, BULB, 0], { color: 0xffefd0, scale: [1, 1.4, 1], sides: 8 });
  b.rod(0.006, 0.014, [0, 0.124, 0], rust);
  for (const s of [-1, 1]) {
    b.pipe(
      [
        [s * 0.043, 0.096, 0],
        [s * 0.059, 0.107, 0],
        [s * 0.064, 0.121, 0],
        [s * 0.068, 0.149, 0],
        [s * 0.078, 0.163, 0],
      ],
      0.0018,
      iron,
    );
    b.pipe(
      [
        [s * 0.046, 0.096, -0.008],
        [s * 0.036, 0.115, -0.048],
        [s * 0.019, 0.13, -0.059],
        [0, 0.143, -0.062],
        [-s * 0.025, 0.156, -0.055],
        [-s * 0.056, 0.17, -0.011],
      ],
      0.0017,
      iron,
    );
    b.rod(0.015, 0.004, [s * 0.081, 0.152, 0], { ...red, sides: 8, turn: [0, 0, s * 6] });
    b.rod(0.013, 0.005, [s * 0.074, 0.226, 0], { ...red, sides: 8, turn: [0, 0, s * 6] });
    b.rod(0.005, 0.018, [s * 0.021, 0.285, 0], { ...red, sides: 6 });
  }
  b.pipe(
    Array.from({ length: 15 }, (_, i) => {
      const a = (i * Math.PI) / 14;
      return [0.064 * Math.cos(a), 0.134 + 0.04 * Math.sin(a), 0.057 * Math.sin(a)];
    }),
    0.0018,
    iron,
  );
  b.lathe(
    [
      [0.044, 0.191],
      [0.046, 0.193],
      [0.044, 0.195],
    ],
    [0, 0, 0],
    red,
  );
  b.lathe(
    [
      [0.077, 0.003],
      [0.081, 0.004],
      [0.08, 0.007],
    ],
    [0, 0, 0],
    red,
  );
  return [b, bail, glass, bulb].map((part) => part.build());
}
let parts: ReturnType<typeof draw>;
export function lantern(night = false) {
  const [body, wire, globe, bulb] = (parts ??= draw());
  const lamp = new Group(),
    paint = furniturePaint();
  const handle = new Mesh(wire, paint);
  handle.position.y = 0.23;
  lamp.add(
    new Mesh(body, paint),
    new Mesh(bulb, new MeshPhongMaterial({ color: 0xffefd0, emissive: night ? 0xfff6c0 : 0x191714 })),
    handle,
    new Mesh(
      globe,
      new MeshPhongMaterial({
        transparent: true,
        color: 0xb9c7c6,
        shininess: 50,
        specular: 0xffffff,
        opacity: night ? 0.73 : 0.36,
        depthWrite: false,
        emissive: night ? 0xffbd68 : 0x111111,
      }),
    ),
  );
  return { lamp, handle };
}
