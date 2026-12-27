import { Gear, mix } from './camping';
import type { Models } from './model';

function bag(lean = 0, black = false) {
  const b = new Gear();
  b.loose = true;
  const rings = [
    [0, 0],
    [0, 180],
    [9, 215],
    [39, 214],
    [74, 207],
    [110, 211],
    [133, 205],
    [160, 205],
    [193, 199],
    [260, 199],
    [344, 194],
    [390, 189],
    [425, 183],
    [472, 183],
    [524, 167],
    [564, 134],
    [598, 88],
    [620, 35],
    [625, 17],
    [636, 17],
    [649, 37],
    [703, 87],
    [734, 96],
    [714, 62],
    [671, 0],
  ];
  b.surface(
    36,
    rings.length - 1,
    (u, v) => {
      const t = v * (rings.length - 1),
        i = Math.min(Math.floor(t), rings.length - 2);
      const [y, r] = rings[i].map((n, k) => mix(n, rings[i + 1][k], t - i));
      const a = u * Math.PI * 2;
      const corners = Math.exp(-((y - 10) ** 2) / 720) * Math.sin(a) ** 16;
      const pleats = Math.sin(11 * a + 0.4 * Math.sin(5 * a) + y * 0.006);
      const pinch = Math.max(0, Math.min(1, (y - 440) / 170));
      const radius = r * (1 + corners * 0.27 + (0.035 + pinch * 0.15) * pleats + 0.025 * Math.sin(4 * a + t));
      const height = y + Math.min(y / 55, 1) * Math.min(1, Math.abs(y - 630) / 100) * (10 * Math.sin(5 * a + t * 0.4) + 7 * Math.cos(9 * a));
      return [(radius * Math.sin(a) + (lean * y * y) / 550000) * 0.001, height * 0.001, radius * Math.cos(a) * 0.00084];
    },
    { color: black ? 0x27272b : 0x396656, gloss: 0.32, uvAt: (u, v) => [u, 0.52 + 0.46 * v] },
  );
  // Narrow glints on the ridges, interrupted where a fold changes direction.
  for (let i = 0; i < b.corners; i++) {
    const a = ((i % 37) * Math.PI) / 18,
      row = Math.floor(i / 37);
    const edge = Math.sin(11 * a + row * 0.8) * Math.cos(4 * a - row * 1.6);
    b.gloss[i] = row === 18 || row === 19 ? 0.08 : 0.28 + 0.57 * Math.max(0, edge) ** 2;
  }
  return { looks: { fabric: b }, blocks: [] };
}
export const MODELS: Models = { sack: () => bag(), slouch: () => bag(135), black: () => bag(-35, true) };
