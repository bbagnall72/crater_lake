import type { V3 } from '../engine/area';
import { Builder } from '../engine/build';

export const CABIN_CONTENTS = [
  { name: 'camcorder', box: [0.058, 0.066, 0.118], at: [0.396, 0.945, -1.015], turn: [0, 13, 0], color: 0x202125 },
  { name: 'owners_handbook', box: [0.119, 0.014, 0.119], at: [0.553, 0.919, -1.04], turn: [0, -6, 0], color: 0xc6c1ab },
  { name: 'tyre_gauge', box: [0.019, 0.016, 0.134], at: [0.679, 0.920, -1.047], turn: [0, -18, 0], color: 0x83868a },
  { name: 'gum', box: [0.082, 0.016, 0.042], at: [-0.052, 0.815, -0.273], turn: [0, -7, 0], color: 0x24796a },
  { name: 'notepad', box: [0.077, 0.015, 0.090], at: [0.044, 0.8145, -0.263], turn: [0, 4, 0], color: 0xbfa372 },
  { name: 'sunglasses', box: [0.143, 0.019, 0.052], at: [0.005, 0.6815, -0.129], turn: [0, -4, 0], color: 0x352d28 },
  { name: 'coins', box: [0.049, 0.005, 0.025], at: [-0.062, 0.6745, -0.083], turn: [0, 13, 0], color: 0xa48159 },
] satisfies { name: keyof typeof CABIN_LOOKS; box: V3; at: V3; turn: V3; color: number }[];

export const CABIN_LOOKS = {
  camcorder: () => new Builder()
    .box([0.05, 0.059, 0.093], [0, -0.003, -0.009], { color: 0x222327 })
    .box([0.005, 0.044, 0.066], [0.026, -0.002, -0.01], { color: 0x35363a })
    .box([0.027, 0.007, 0.05], [0.005, 0.029, -0.025], { color: 0x37383b })
    .box([0.012, 0.001, 0.012], [0.004, 0.033, -0.036], { color: 0x16171a })
    .rod(0.024, 0.023, [0, 0.002, 0.046], { sides: 16, turn: [90, 0, 0], color: 0x3c3e44 })
    .rod(0.017, 0.002, [0, 0.002, 0.058], { sides: 16, turn: [90, 0, 0], color: 0x171c28 })
    .rod(0.009, 0.001, [0, 0.002, 0.059], { sides: 10, turn: [90, 0, 0], color: 0x343b50 }),
  owners_handbook: () => {
    const b = new Builder()
      .box([0.114, 0.011, 0.115], [0, -0.001, 0], { color: 0xd7cfb7 })
      .box([0.119, 0.002, 0.119], [0, 0.005, 0], { color: 0x9ca9a4 })
      .box([0.003, 0.012, 0.119], [-0.058, 0, 0], { color: 0x707d78 })
      .box([0.076, 0.001, 0.007], [-0.006, 0.006, 0.027], { color: 0x405552 });
    for (let i = 0; i < 3; i++) b.box([0.048 - 0.007 * i, 0.001, 0.002], [-0.018, 0.006, 0.015 - i * 0.006], { color: 0x647573 });
    return b;
  },
  tyre_gauge: () => new Builder()
    .rod(0.005, 0.112, [0, -0.003, 0.007], { sides: 8, turn: [90, 0, 0], color: 0x92979a })
    .rod(0.008, 0.018, [0, 0, -0.053], { sides: 8, turn: [55, 0, 0], color: 0x4c5054 })
    .box([0.003, 0.002, 0.05], [0.004, 0.003, 0.024], { color: 0x42484c }),
  gum: () => new Builder()
    .box([0.082, 0.016, 0.042], [0, 0, 0], { color: 0x318f76 })
    .box([0.015, 0.016, 0.042], [0.032, 0.0002, 0], { color: 0xc4ded1 })
    .box([0.034, 0.001, 0.007], [-0.008, 0.008, 0], { color: 0xe2e9da }),
  notepad: () => {
    const b = new Builder()
      .box([0.077, 0.010, 0.085], [0, -0.002, 0.002], { color: 0xdad2af })
      .box([0.077, 0.001, 0.085], [0, 0.004, 0.002], { color: 0xbb9e69 });
    for (let i = -3; i <= 3; i++) {
      b.rod(0.006, 0.002, [i * 0.01, 0.001, -0.04], { sides: 8, turn: [0, 0, 90], color: 0x4f4c47 });
      b.rod(0.0035, 0.0021, [i * 0.01, 0.001, -0.04], { sides: 8, turn: [0, 0, 90], color: 0x252523 });
    }
    return b;
  },
  sunglasses: () => {
    const b = new Builder();
    for (const side of [-1, 1]) {
      b.rod(0.03, 0.008, [side * 0.037, 0, 0], { sides: 12, scale: [1, 1, 0.71], color: 0x382b25 });
      b.rod(0.027, 0.002, [side * 0.037, 0.004, 0], { sides: 12, scale: [1, 1, 0.70], color: 0x242d35 });
      b.box([0.006, 0.006, 0.046], [side * 0.041, -0.006, 0], { turn: [0, side * 58, 0], color: 0x47362c });
    }
    return b.box([0.024, 0.007, 0.009], [0, 0, -0.007], { color: 0x4e3b30 });
  },
  coins: () => new Builder()
    .rod(0.012, 0.002, [-0.012, -0.001, 0], { sides: 14, color: 0xa76b45 })
    .rod(0.010, 0.001, [-0.012, 0.0003, 0], { sides: 14, color: 0xb98256 })
    .rod(0.011, 0.002, [0.012, -0.001, 0.002], { sides: 14, color: 0x9ea0a0 })
    .rod(0.009, 0.001, [0.012, 0.0003, 0.002], { sides: 14, color: 0xb0b2ad }),
};
