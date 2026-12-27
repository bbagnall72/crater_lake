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
      const corners = Math.exp(-(y ** 2) / 500) * Math.sin(a) ** 16;
      const pleats = Math.sin(16 * a + 0.25 * Math.sin(5 * a) + y * 0.003);
      const pinch = Math.max(0, Math.min(1, (y - 440) / 170));
      const radius = r * (1 + corners * 0.27 + (0.012 + pinch * 0.13) * pleats + 0.012 * Math.sin(4 * a + t));
      const height = y + Math.min(y / 100, 1) * Math.min(1, Math.abs(y - 630) / 100) * (10 * Math.sin(5 * a + t * 0.4) + 7 * Math.cos(9 * a));
      return [(radius * Math.sin(a) + (lean * y * y) / 550000) * 0.001, height * 0.001, radius * Math.cos(a) * 0.00084];
    },
    { color: 0xffffff, gloss: 0.08, uvAt: (u, v) => {
      const t = v * (rings.length - 1), i = Math.min(Math.floor(t), rings.length - 2);
      const y = mix(rings[i][0], rings[i + 1][0], t - i);
      const a = u * Math.PI * 2;
      // The picture from the front, and the same one mirrored behind, so that no seam shows at the sides.
      return [0.5 + 0.494 * Math.sin(a), (black ? 0.5 : 0) + 0.5 * Math.max(0.004, Math.min(0.996, 1 - y / 734))];
    } },
  );
  return { looks: { fabric: b }, blocks: [] };
}
export const MODELS: Models = { sack: () => bag(), slouch: () => bag(135), black: () => bag(-35, true) };
