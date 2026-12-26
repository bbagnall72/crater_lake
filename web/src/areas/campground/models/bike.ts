import { TorusGeometry } from 'three';
import { Builder } from '../../../engine/build';
import type { V3 } from '../../../engine/shapes';
import type { Models } from './model';
import { PLAIN } from './camping';

export const YELLOW = 0xedbc0a;
const black = 0x29292c;
export const axle = 0.555;

export function wheel() {
  const b = new Builder(PLAIN);
  b.add(new TorusGeometry(0.331, 0.032, 8, 48), { color: 0x282729 });
  b.add(new TorusGeometry(0.295, 0.012, 4, 48), { color: black });
  for (let i = 0; i < 64; i++) {
    const a = i * Math.PI / 32;
    b.box([0.012, 0.022, 0.051], [0.364 * Math.cos(a), 0.364 * Math.sin(a), i % 2 ? 0.007 : -0.007],
      { turn: [0, 0, i * 360 / 64], color: 0x383739 });
  }
  for (let i = 0; i < 28; i++) {
    const a = i * Math.PI / 14;
    if (i % 7 === 0) {
      for (const s of [-1, 1]) b.box([0.009, 0.071, 0.003], [0.295 * Math.cos(a), 0.295 * Math.sin(a), s * 0.012],
        { turn: [0, 0, i * 360 / 28], color: 0x8b2621 });
    }
    b.pipe([[0, 0, i % 2 ? 0.036 : -0.036], [0.295 * Math.cos(a), 0.295 * Math.sin(a), 0]], 0.0017, { sides: 3, color: 0x777779 });
  }
  b.rod(0.028, 0.145, [0, 0, 0], { turn: [90, 0, 0], color: 0xa51923, gloss: 0.4, sides: 8 });
  b.add(new TorusGeometry(0.087, 0.006, 3, 24), { at: [0, 0, -0.05], color: 0xa7a5a2 });
  for (let i = 0; i < 3; i++) b.box([0.17, 0.009, 0.003], [0, 0, -0.05], { color: 0x999999, turn: [0, 0, i * 60] });
  return b;
}

export function frame(color = YELLOW) {
  const b = new Builder(PLAIN);
  const paint = { color, gloss: 0.5, sides: 9 };
  const dark = { color: black, sides: 7 };
  const steel = { sides: 4, gloss: 0.4, color: 0x747372 };
  const crank: V3 = [-0.15, 0.325, 0];
  const seat: V3 = [-0.23, 0.62, 0];
  b.pipe([crank, [-0.245, 0.685, 0]], 0.021, paint)
    .pipe([seat, [-0.17, 0.635, 0], [0.27, 0.884, 0]], 0.023, paint)
    .pipe([crank, [0.216, 0.795, 0], [0.29, 0.84, 0]], 0.033, paint)
    .pipe([[0.316, 0.791, 0], [0.25, 0.93, 0]], 0.034, paint)
    .pipe([[-0.245, 0.68, 0], [-0.317, 0.955, 0]], 0.014, dark)
    .ball(1, [-0.361, 0.968, 0], { scale: [0.082, 0.028, 0.071], ...dark })
    .ball(1, [-0.277, 0.97, 0], { scale: [0.11, 0.014, 0.025], ...dark })
    .pipe([[0.31, 0.798, 0], [0.22, 1.012, 0], [0.295, 1.012, 0]], 0.019, dark);
  for (const s of [-1, 1]) {
    b.pipe([[0.27, 1.04, s * 0.22], [0.325, 1.016, s * 0.245], [0.33, 1, s * 0.31]], 0.006, dark)
      .pipe([[0.32, 1.018, s * 0.234], [0.365, 0.994, s * 0.09], [0.381, 0.939, -s * 0.04],
        [0.35, 0.887, -s * 0.065], s > 0 ? [0.521, 0.43, -0.07] : [-0.23, 0.605, 0.016]], 0.003, { ...dark, sides: 3 })
      .rod(0.019, 0.009, [0.251, 1.045, s * 0.388], { ...dark, color: 0x86242c, turn: [90, 0, 0] })
      .box([0.034, 0.034, 0.033], [0.27, 1.04, s * 0.228], dark)
      .box([0.039, 0.052, 0.026], [s * axle - 0.065, 0.418, -0.058], dark);
    b.pipe([[-0.402, 0.961, s * 0.035], [-0.32, 0.928, s * 0.017], [-0.235, 0.962, s * 0.014]], 0.004, steel)
      .pipe([[0.31, 1.015, s * 0.208], [0.34, 0.974, s * 0.115], [0.35, 0.959, s * 0.038], [0.281, 0.894, 0]], 0.0025, { ...dark, sides: 3 });
    const pedal = -0.15 + s * 0.163;
    for (const edge of [-1, 1]) {
      b.box([0.012, 0.018, 0.097], [pedal + edge * 0.04, 0.325, s * 0.144], dark)
        .box([0.078, 0.018, 0.01], [pedal, 0.325, s * 0.144 + edge * 0.045], dark);
    }
    b.box([0.013, 0.018, 0.113], [pedal, 0.325, s * 0.14], dark);
    const rear: V3 = [-axle, 0.37, s * 0.082];
    b.pipe([rear, [-0.38, 0.356, s * 0.077], crank], 0.015, paint)
      .pipe([rear, [-0.34, 0.552, s * 0.05], [-0.285, 0.59, s * 0.034], seat], 0.014, paint)
      .pipe([[axle, 0.37, s * 0.069], [0.416, 0.642, s * 0.069]], 0.026, dark)
      .pipe([[0.42, 0.635, s * 0.069], [0.326, 0.794, s * 0.069]], 0.017, { ...dark, color: 0x454547 })
      .pipe([[0.326, 0.794, s * 0.069], [0.31, 0.8, 0]], 0.025, dark)
      .pipe([[0.27, 1.04, s * 0.25], [0.25, 1.045, s * 0.39]], 0.018, dark)
      .pipe([[-0.15, 0.325, 0], [-0.15, 0.325, s * 0.085], [-0.15 + s * 0.163, 0.325, s * 0.085]], 0.016, dark)
      .pipe([[0.295, 1.012, 0], [0.293, 1.013, s * 0.1], [0.275, 1.04, s * 0.22], [0.25, 1.045, s * 0.39]], 0.014, dark);
  }
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    b.box([0.013, 0.012, 0.007], [-axle + 0.099 * Math.cos(a), 0.37 + 0.099 * Math.sin(a), 0.032],
      { ...steel, turn: [0, 0, i * 15] });
  }
  // Chainring, stacked sprockets and the return through the jockey wheels.
  b.add(new TorusGeometry(0.061, 0.008, 4, 20), { at: [-0.15, 0.325, 0.064], ...dark });
  for (let i = 0; i < 5; i++) {
    b.rod(0.098 - i * 0.015, 0.006, [-axle, 0.37, 0.032 + i * 0.009],
      { ...steel, color: i % 2 ? 0x323235 : 0x565555, sides: 16, turn: [90, 0, 0] });
    b.pipe([[-0.15, 0.325, 0.064], [-0.15 + 0.061 * Math.cos(i * 1.257), 0.325 + 0.061 * Math.sin(i * 1.257), 0.064]], 0.007, dark);
  }
  b.pipe([[-axle, 0.416, 0.06], [-0.15, 0.39, 0.064]], 0.004, steel)
    .pipe([[-0.15, 0.26, 0.064], [-0.594, 0.169, 0.07], [-0.61, 0.195, 0.07], [-0.54, 0.265, 0.07], [-0.603, 0.37, 0.06]], 0.004, steel)
    .pipe([[-axle, 0.37, 0.09], [-0.535, 0.265, 0.09], [-0.59, 0.19, 0.09]], 0.014, dark)
    .rod(0.029, 0.028, [-0.59, 0.19, 0.08], { ...dark, turn: [90, 0, 0] })
    .rod(0.025, 0.018, [-0.245, 0.687, 0], { ...dark, turn: [0, 0, 15] })
    .pipe([[0.425, 0.625, -0.069], [0.424, 0.686, -0.044], [0.424, 0.705, 0], [0.424, 0.686, 0.044], [0.425, 0.625, 0.069]], 0.012, dark);
  b.pipe([[-0.234, 0.34, -0.05], [-0.32, 0.044, -0.25]], 0.012, dark)
    .ball(0.019, [-0.32, 0.044, -0.25], { ...dark, sides: 5 });
  return b;
}

export const MODELS: Models = {
  bicycle() {
    const b = frame();
    for (const x of [-axle, axle]) b.join(wheel(), [x, 0.37, 0]);
    return { looks: { gear: b }, blocks: [] };
  },
};
