import { DoubleSide, Mesh } from 'three';
import { Builder } from '../engine/build';
import { plain, furniturePaint } from './furniturePaint';

const edge = (x: number) => 0.308 - 0.087 * Math.sqrt(Math.max(0, 1 - (Math.min(Math.abs(x), 0.955 - Math.abs(x)) / 0.134) ** 2));
export const cotWidth = (x: number) => 2 * edge(x);

function draw() {
  const b = new Builder(plain);
  const wood = { color: 0x996644 };
  for (const s of [-1, 1]) {
    b.rod(0.021, 1.91, [0, 0.405, s * 0.29], { ...wood, turn: [0, 0, 90], sides: 8 });
    b.rod(0.021, 0.72, [s * 0.954, 0.405, 0], { ...wood, turn: [90, 0, 0], sides: 8 });
    for (const x of [-0.84, 0, 0.84]) b.box([0.032, 0.032, 0.682], [x + s * 0.017, 0.204, 0], { ...wood, turn: [s * 34, 0, 0] });
  }
  const cloth = (x: number, z: number): [number, number, number] => [x, 0.409 + 0.021 * (z / 0.308) ** 2, z];
  b.surface(
    64,
    6,
    (u, v) => {
      const x = (u - 0.5) * 1.91;
      return cloth(x, (1 - 2 * v) * edge(x));
    },
    { color: 0xe1dacd, uvAt: (u, v) => [0.01 + 0.98 * u, 0.99 - 0.48 * v] },
  );
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      b.surface(
        10,
        4,
        (u, v) => {
          const a = v * Math.PI,
            x = (0.122 + u * 0.711) * t;
          return [x, 0.406 + 0.024 * Math.cos(a), s * (0.29 + 0.024 * Math.sin(a))];
        },
        { color: 0xe8dac6 },
      );
    }
  const steel = { color: 0x77716a, gloss: 0.48 };
  for (const x of [-0.84, 0, 0.84]) {
    for (const s of [-1, 1]) {
      b.box([0.005, 0.037, 0.226], [x + s * 0.036, 0.204, 0], { ...steel, turn: [s * 34, 0, 0] });
      b.box([0.101, 0.006, 0.024], [x, 0.427, s * 0.29], steel);
      b.box([0.096, 0.023, 0.006], [x, 0.403, s * 0.311], steel);
      for (const dx of [-0.033, 0.033]) b.rod(0.005, 0.004, [x + dx, 0.431, s * 0.29], { color: 0x443934, sides: 5 });
      if (x) {
        b.box([0.046, 0.046, 0.039], [x + s * 0.017, 0.081, s * 0.182], { color: 0x795038, turn: [s * 34, 0, 0] });
        b.box([0.048, 0.006, 0.039], [x + s * 0.017, 0.099, s * 0.169], { color: 0xb18d65, turn: [s * 34, 0, 0] });
        b.box([0.005, 0.05, 0.014], [x + s * 0.043, 0.071, s * 0.182], { color: 0x63402b, turn: [s * 12, 0, 0] });
      }
    }
    b.rod(0.013, 0.084, [x, 0.204, 0], { ...steel, turn: [0, 0, 90], sides: 7 });
  }
  for (const s of [-1, 1]) {
    b.surface(
      64,
      1,
      (u, v) => {
        const x = (u - 0.5) * 1.91;
        const [a, y, z] = cloth(x, s * (edge(x) - 0.005 - 0.009 * v));
        return [a, y + 0.001, z];
      },
      { color: 0xd4c5b2 },
    );
    b.box([0.017, 0.006, 0.43], [s * 0.939, 0.414, 0], { color: 0xdacdbb });
  }
  // The two outside trestles rake out from the pivots under the rails.
  for (let i = 0; i < b.positions.length; i += 3) {
    const x = b.positions[i],
      y = b.positions[i + 1];
    if (Math.abs(x) > 0.72 && y < 0.4) b.positions[i] += Math.sign(x) * (0.4 - y) * 0.115;
  }
  return b.build();
}
let shape: ReturnType<typeof draw>;
export function cot() {
  const paint = furniturePaint();
  paint.side = DoubleSide;
  return new Mesh((shape ??= draw()), paint);
}
