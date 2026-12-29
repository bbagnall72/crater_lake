import { Builder } from '../engine/build';
import { along, arch, ARCH, BELT, DOORS, FENDER, fenderTop, footAt, FRONT_WHEEL, GLOSS, hoodEdge, nose, PAINT, REAR_WHEEL, round, sideAt, SILL, SPLIT, steps, topAt, TYRE, WHEEL } from './shape';
import { CORNER } from './rearLamps';
import { LAMP, lerp } from './front';
import { onSheet, PLAIN } from '../objects/truckSheet';

/** Fenders, doors and the side of the bed in one sheet, with holes for the wheels. */
export function side(b: Builder, distant = false) {
  const foot = (at: number) => Math.max(footAt(at), arch(at));
  const sheet = (places: number[], up: number, top: (at: number) => number) => {
    const z = along(places.slice().reverse());
    b.surface(places.length - 1, up, (u, v) => {
      const at = z(u);
      const y = foot(at) + (top(at) - foot(at)) * v;
      return [sideAt(y, at), y, at];
    }, { color: PAINT, gloss: GLOSS });
  };
  const [front, , back] = DOORS;
  sheet([FENDER, ...round(FRONT_WHEEL).filter((z) => z > FENDER + 0.004), -1.26, front], distant ? 7 : 22, topAt);
  sheet([back, 0.93, 0.965, 1.05, ...round(REAR_WHEEL), 2.14, 2.3, CORNER], distant ? 7 : 22, topAt);
  sheet([front, ...steps(front, back, 8), back], 3, () => SILL);
  // The rolled edge of the wheel arch, and the dark well behind it.
  for (const wheel of [FRONT_WHEEL, REAR_WHEEL]) {
    const start = wheel === FRONT_WHEEL ? 0.5 : 0.12; // the front end goes behind the bumper
    const rim = (u: number, out: number, end = start) => { const a = 0.12 + u * (Math.PI - end - 0.12); return [wheel + (ARCH - out) * Math.cos(a), WHEEL + (ARCH - out) * Math.sin(a)]; };
    b.surface(20, 1, (u, v) => { const [zz, y] = rim(u, (1 - v) * 0.034 - 0.004); return [sideAt(Math.max(y, 0.44), zz) - 0.001 - (1 - v) * 0.03, y, zz]; }, { color: 0x6d1014 });
    // The well is seen from below, and from above with the hood open.
    for (const above of [false, true]) b.surface(16, 1, (u, v) => { const [zz, y] = rim(above ? 1 - u : u, -0.03, 0.12); return [0.5 + v * 0.36, y, zz]; }, { color: 0x0c0c0c });
    b.surface(16, 1, (u, v) => { const [zz, y] = rim(u, -0.03, 0.12); return [0.56, WHEEL - 0.1 + (y - WHEEL + 0.1) * v, zz]; }, { color: 0x0a0a0a });
  }
  // Seams between the panels: thin dark strips that follow the sheet.
  const seam = (points: [number, number][], wide = 0.009) => {
    for (let i = 1; i < points.length; i++) {
      const [[z0, y0], [z1, y1]] = [points[i - 1], points[i]];
      const long = Math.hypot(z1 - z0, y1 - y0);
      const [nz, ny] = [(-(y1 - y0) / long) * wide * 0.5, ((z1 - z0) / long) * wide * 0.5];
      for (const turned of [false, true]) b.surface(Math.ceil(long / 0.09), 1, (s, v) => {
        const u = turned ? 1 - s : s;
        const [zz, y] = [z0 + (z1 - z0) * u + nz * (v * 2 - 1), y0 + (y1 - y0) * u + ny * (v * 2 - 1)];
        return [sideAt(y, zz) + 0.0025, y, zz];
      }, { color: 0x250507 });
    }
  };
  seam([[0.945, 1.26], [0.945, 0.46]], 0.016);
  // The frame round the doors: sill, both ends, and the post between them.
  b.box([0.36, 0.06, back - front], [0.72, SILL - 0.028, (front + back) / 2], { color: 0x2a0c0f });
  for (const [z, way] of [[front, 1], [back, -1]]) {
    b.box([0.085, BELT - SILL + 0.1, 0.01], [0.8625, (BELT + SILL) / 2, z - way * 0.004], { color: 0x1d1e21 });
    b.box([0.255, 0.54, 0.01], [0.6925, 0.83, z - way * 0.004], { color: 0x1d1e21 }); // lower than the dashboard
  }
  b.box([0.05, BELT - SILL, 0.09], [0.77, (BELT + SILL) / 2, DOORS[1]], { color: 0x1d1e21 });
  // A rocker strip, a side badge and the fuel lid.
  b.box([0.012, 0.028, 0.2], [sideAt(1.06, -1.5) + 0.004, 1.06, -1.5], { color: 0xc4c7c9, gloss: 0.8 });
  b.surface(24, 1, (u, v) => {
    const a = -u * Math.PI * 2;
    const [y, zz] = [1.03 + Math.sin(a) * (0.078 - v * 0.008), 1.17 + Math.cos(a) * (0.078 - v * 0.008)];
    return [sideAt(y, zz) + 0.002, y, zz];
  }, { color: 0x250507 });
  b.surface(1, 1, (u, v) => [sideAt(0.5, 0) - 0.05 * (1 - v), 0.4 + v * 0.045, 0.98 - u * 2.2], { color: 0x1a1a1a });
  // The top of the fender, from its shoulder to the hood. In front of this the corner takes over.
  b.surface(10, 4, (u, v) => fenderTop(-1.4 + (FENDER + 1.4) * u, v), { color: PAINT, gloss: GLOSS });
  for (const turned of [false, true]) {
    b.surface(16, 1, (s, v) => {
      const zz = -1.4 + (nose(LAMP.hood)[2] + 1.4) * (turned ? 1 - s : s);
      return [SPLIT, lerp(Math.max(hoodEdge(zz) - 0.13, LAMP.high + 0.012), hoodEdge(zz), v), zz]; // it ends above the headlamp
    }, { color: 0x6d1014 });
  }
}

/** Tyre with a rounded shoulder and tread, and a five-spoke wheel. */
export function drawWheel(distant = false) {
  const w = new Builder(onSheet(PLAIN));
  const outline: [number, number][] = [[0.24, -0.1], [0.3, -0.125], [0.35, -0.115], [0.378, -0.085], [0.385, -0.05], [0.385, 0.05], [0.378, 0.085], [0.35, 0.115], [0.3, 0.125], [0.242, 0.1]];
  w.lathe(outline, [0, 0, 0], { sides: 30, color: TYRE });
  for (let i = 0; !distant && i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    for (const s of [-1, 1]) w.box([0.045, 0.075, 0.016], [Math.sin(a + s * 0.03) * 0.378, s * 0.066, Math.cos(a + s * 0.03) * 0.378], { turn: [0, (a * 180) / Math.PI, 0], color: 0x363636 });
  }
  w.lathe([[0.262, 0.1], [0.256, 0.114], [0.246, 0.108], [0.232, 0.05], [0.2, 0.03], [0.03, 0.03]], [0, 0, 0], { sides: 30, color: 0x74777a, gloss: 0.4 });
  w.lathe([[0.215, 0.041], [0, 0.041]], [0, 0, 0], { sides: 20, color: 0x26282a });
  // Five pairs of spokes that run into the rim.
  for (let i = 0; i < 10; i++) {
    const a = ((i >> 1) / 5) * Math.PI * 2;
    const s = i % 2 ? 1 : -1;
    w.surface(distant ? 1 : 3, distant ? 2 : 5, (u, v) => {
      const r = 0.05 + v * 0.198;
      const wide = 0.017 + 0.02 * v ** 3 + 0.004 * (1 - v);
      const side = s * (0.026 + v * 0.018) + (0.5 - u) * 2 * wide;
      const y = 0.1 - 0.014 * Math.sin(v * 3.1) - Math.abs(u - 0.5) ** 2 * 0.09;
      return [Math.sin(a) * r + Math.cos(a) * side, y, Math.cos(a) * r - Math.sin(a) * side];
    }, { color: 0xa6a9ac, gloss: 0.55 });
  }
  w.lathe([[0.075, 0.07], [0.068, 0.108], [0.03, 0.116], [0, 0.116]], [0, 0, 0], { sides: 14, color: 0x9a9da0, gloss: 0.55 });
  return w;
}

export function wheels(b: Builder, distant = false) {
  const w = drawWheel(distant);
  for (const z of [FRONT_WHEEL, REAR_WHEEL]) b.join(w, [0.79, WHEEL, z], [0, 0, -90]);
}
