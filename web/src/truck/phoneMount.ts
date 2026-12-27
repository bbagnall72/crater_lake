import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Builder } from '../engine/build';
import type { V3 } from '../engine/shapes';
import { DASH_UP } from './dashboard';
import { PLAIN } from '../objects/sheet';
import { PHONE } from '../objects/truckParts';

/** On the sloped passenger pad, beside the centre stack. */
export const PHONE_MOUNT_AT: V3 = [0.365, 1.16255 + DASH_UP, -1.095];
/** The handset and cradle share this pose, measured from the suction cup. A long arm brings them within reach of both front seats. */
export const MOUNTED_PHONE_AT: V3 = [-0.19, 0.12, 0.2];
export const MOUNTED_PHONE_YAW = -12;

export function drawPhoneMount(): Builder {
  const plastic = { color: 0x27282a, gloss: 0.08 };
  const rubber = { color: 0x1a1b1c };
  const collar = { color: 0x343537, gloss: 0.24 };
  const cup = new Builder(PLAIN);
  cup.lathe([[0, 0], [0.039, 0], [0.04, 0.002], [0.038, 0.006], [0.032, 0.009]], [0, 0, 0], { ...rubber, sides: 20 });
  cup.lathe([[0.034, 0.006], [0.034, 0.009], [0.029, 0.014], [0.015, 0.018], [0, 0.018]], [0, 0, 0], { ...plastic, sides: 20 });
  cup.add(new RoundedBoxGeometry(0.022, 0.007, 0.015, 1, 0.002), { ...plastic, at: [0.023, 0.016, -0.006], turn: [0, 20, -8] });
  const mount = new Builder(PLAIN).join(cup, [0, 0, 0], [-14, 0, -3.6]);
  const [x, y, z] = MOUNTED_PHONE_AT;
  const end: V3 = [x + 0.006, y - 0.025, z - 0.028];
  mount.pipe([[0, 0.013, 0], [-0.004, 0.045, 0.002], [-0.035, 0.075, 0.03], [x * 0.55, 0.086, z * 0.5], [x * 0.86, y - 0.027, z * 0.7], end], 0.009, { ...plastic, sides: 10 });
  mount.ball(0.011, end, { ...plastic, sides: 10 });

  const [wide, high, thick] = PHONE;
  const cradle = new Builder(PLAIN);
  const mould = ([w, h, d]: V3, at: V3, r: number) =>
    cradle.add(new RoundedBoxGeometry(w, h, d, 1, r), { ...plastic, at });
  mould([0.054, 0.104, 0.013], [0, -0.027, -0.011], 0.004);
  const ring = new Builder(PLAIN);
  ring.surface(40, 3, (u, v) => {
    const a = u * Math.PI * 2;
    const radius = 0.012 + (0.002 + 0.0012 * (1 - Math.cos(20 * a)) / 2) * Math.min(1, 3 * v, 3 * (1 - v));
    return [radius * Math.sin(a), 0.013 * v, radius * Math.cos(a)];
  }, collar);
  cradle.join(ring, [0, -0.025, -0.029], [90, 0, 0]);
  for (const side of [-1, 1]) {
    cradle.box([0.02, 0.018, 0.008], [side * 0.031, -0.025, -0.011], plastic);
    mould([0.012, 0.029, 0.015], [side * (wide / 2 + 0.008), -0.025, -0.0045], 0.0025);
    cradle.box([0.002, 0.022, 0.006], [side * (wide / 2 + 0.001), -0.025, -0.0005], rubber);
  }
  mould([0.024, 0.008, 0.018], [0, -high / 2 - 0.006, -0.006], 0.002);
  cradle.box([0.017, 0.002, thick], [0, -high / 2 - 0.001, 0], rubber);
  return mount.join(cradle, MOUNTED_PHONE_AT, [0, MOUNTED_PHONE_YAW, 0]);
}
