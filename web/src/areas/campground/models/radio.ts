import {
  BoxGeometry, ExtrudeGeometry, PlaneGeometry, Shape, type BufferGeometry,
} from 'three';
import { Builder } from '../../../engine/build';
import type { V3 } from '../../../engine/area';

export const VOLUME: V3 = [0.113, 0.097, 0.063];
export const DISPLAY: V3 = [0, 0.153, 0.068];

function plate(width: number, height: number, radius: number, depth: number, bevel = 0): BufferGeometry {
  const outline = new Shape();
  const x = width / 2, y = height / 2;
  outline.moveTo(-x + radius, -y);
  outline.lineTo(x - radius, -y);
  outline.quadraticCurveTo(x, -y, x, -y + radius);
  outline.lineTo(x, y - radius);
  outline.quadraticCurveTo(x, y, x - radius, y);
  outline.lineTo(-x + radius, y);
  outline.quadraticCurveTo(-x, y, -x, y - radius);
  outline.lineTo(-x, -y + radius);
  outline.quadraticCurveTo(-x, -y, -x + radius, -y);
  return new ExtrudeGeometry(outline, {
    depth, curveSegments: 3, bevelEnabled: bevel > 0,
    bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1,
  }).translate(0, 0, -depth / 2);
}

export function cabinet() {
  const body = new Builder();
  const shell = { color: 0x60272b, gloss: 0.32 };
  const chrome = { color: 0xbfc1ba, gloss: 0.85 };
  body.add(plate(0.292, 0.197, 0.019, 0.101, 0.007), { ...shell, at: [0, 0.108, 0] });
  body.add(plate(0.274, 0.178, 0.016, 0.006, 0.002), { color: 0x341e21, gloss: 0.22, at: [0, 0.108, -0.057] });
  body.add(plate(0.263, 0.166, 0.013, 0.003), { ...shell, at: [0, 0.108, -0.062] });
  const handle: V3[] = [
    [-0.085, 0.206, 0], [-0.085, 0.237, 0], [-0.08, 0.25, 0], [-0.07, 0.255, 0],
    [-0.052, 0.258, 0], [0.052, 0.258, 0], [0.07, 0.255, 0], [0.08, 0.25, 0], [0.085, 0.237, 0], [0.085, 0.206, 0],
  ];
  body.pipe(handle, 0.0082, { ...shell, sides: 6 });
  for (const x of [-0.085, 0.085]) {
    body.box([0.027, 0.007, 0.027], [x, 0.211, 0], chrome);
    body.box([0.041, 0.008, 0.054], [x, 0.005, 0], { color: 0x292323 });
  }
  body.add(plate(0.198, 0.068, 0.009, 0.005, 0.001), { ...chrome, at: [-0.014, 0.058, 0.059] });
  body.add(plate(0.189, 0.060, 0.008, 0.002), { color: 0xa18445, at: [-0.014, 0.058, 0.063] });
  for (const y of [0.041, 0.052, 0.063, 0.074]) {
    body.add(new BoxGeometry(0.179, 0.0016, 0.002), { ...chrome, at: [-0.014, y, 0.064] });
  }
  const rim = (radius: number, depth: number, at: V3) =>
    body.rod(radius, depth, at, { ...chrome, sides: 24, turn: [90, 0, 0] });
  rim(0.049, 0.010, [0, 0.153, 0.059]);
  body.rod(0.045, 0.004, [0, 0.153, 0.065], { color: 0x543824, sides: 24, turn: [90, 0, 0] });
  rim(0.022, 0.005, [VOLUME[0], VOLUME[1], 0.06]);
  return body;
}

export function dial() {
  const face = new Builder();
  face.rod(0.041, 0.001, [0, 0, 0], { color: 0xc4964e, sides: 24, turn: [90, 0, 0] });
  for (let i = 0; i < 19; i++) {
    const angle = (-132 + i * 14.67) * Math.PI / 180;
    const radius = i % 3 ? 0.034 : 0.0328;
    face.add(new PlaneGeometry(0.0012, i % 3 ? 0.0035 : 0.007), {
      at: [radius * Math.sin(angle), radius * Math.cos(angle), 0.001],
      color: 0x4a2d20, turn: [0, 0, -angle * 180 / Math.PI],
    });
  }
  face.box([0.0016, 0.029, 0.001], [0.004, 0.013, 0.0014], { color: 0x8b3325, turn: [0, 0, -17] });
  return face;
}

export function volumeKnob() {
  const knob = new Builder();
  knob.lathe([[0, 0], [0.019, 0], [0.019, 0.006], [0.016, 0.012], [0, 0.012]], [0, 0, 0], {
    color: 0x573538, gloss: 0.36, sides: 12, turn: [90, 0, 0],
  });
  knob.box([0.0018, 0.008, 0.001], [0, 0.010, 0.012], { color: 0xe7d8b2 });
  return knob;
}

export const MODELS = {
  radio: () => ({
    looks: { plain: cabinet().join(dial(), DISPLAY).join(volumeKnob(), VOLUME) }, blocks: [],
  }),
};
