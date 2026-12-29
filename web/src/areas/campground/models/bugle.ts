import { Builder } from '../../../engine/build';
import type { V3 } from '../../../engine/area';

/** Mouthpiece at the origin. The bell faces away from the lips along +z. */
export const BUGLE_GRIP: V3 = [0, -0.053, 0.12];

export function bugle() {
  const shape = new Builder();
  const brass = { color: 0xc28a37, gloss: 0.68 };
  shape.pipe([
    [0, 0, 0.02], [0, 0, 0.173], [0, -0.004, 0.197], [0, -0.018, 0.21],
    [0, -0.036, 0.209], [0, -0.051, 0.194], [0, -0.055, 0.17], [0, -0.055, 0.104],
    [0, -0.058, 0.084], [0.004, -0.071, 0.071], [0.005, -0.09, 0.075],
    [0, -0.103, 0.09], [0, -0.106, 0.112], [0, -0.106, 0.152],
  ], 0.007, { ...brass, sides: 8 });
  shape.lathe([
    [0.0065, 0.092], [0.010, 0.12], [0.013, 0.16], [0.019, 0.19], [0.026, 0.214],
    [0.038, 0.236], [0.050, 0.249], [0.052, 0.251], [0.050, 0.254], [0.047, 0.253],
    [0.035, 0.238], [0.022, 0.218], [0.013, 0.192], [0.007, 0.157], [0, 0.15],
  ], [0, -0.106, 0.06], { ...brass, sides: 12, turn: [90, 0, 0] });
  shape.lathe([[0.007, 0], [0.010, 0.001], [0.011, 0.004], [0.008, 0.008], [0.005, 0.014], [0.0068, 0.023]],
    [0, 0, 0], { color: 0xc6b597, gloss: 0.9, sides: 10, turn: [90, 0, 0] });
  shape.box([0.006, 0.045, 0.012], [0, -0.025, 0.144], { ...brass, turn: [0, 0, -3] });
  return shape;
}

export const MODELS = { bugle: () => ({ looks: { plain: new Builder().join(bugle(), [0, 0.17, 0]) }, blocks: [] }) };
