import { Builder } from '../engine/build';
import { along, BED, ease, GLOSS, PAINT, REAR_WHEEL, sideAt } from './shape';
import { CORNER } from './rearLamps';
import type { V3 } from '../engine/shapes';
import { Vector3 } from 'three';
import { PLATE, spread } from '../objects/truckSheet';

/** Full extents of the molded wheel housings, also used for the cargo collision blocks. */
export const BED_WELL = { inner: 0.46, outer: 0.86, height: 0.165, length: 0.76 };

export function bed(b: Builder) {
  const [, floor] = BED;
  const [north, south, wide] = [0.955, 2.53, 0.775];
  const foot = 0.035;
  const liner = { color: 0x45484c, gloss: 0.2 };
  const rib = (u: number, count: number) => (0.5 - 0.5 * Math.cos(u * count * 2 * Math.PI)) ** 2;
  const floorX = along([-wide, ...Array.from({ length: 97 }, (_, i) => (i / 96 - 0.5) * 1.38), wide]);
  const floorZ = along([south + 0.02, south - 0.03, south - 0.10, 1.85, 1.35, north + 0.12, north + 0.05, north - 0.015]);
  const floorRib = (x: number, z: number) =>
    rib((x + 0.69) / 1.38, 16) * ease(north + 0.04, north + 0.12, z)
    * ease(south - 0.03, south - 0.10, z) * Number(Math.abs(x) < 0.69);
  const scuff = (x: number, z: number) => Math.max(
    0.23 * ease(0.055, 0, Math.abs(x + 0.26)) * ease(0.36, 0, Math.abs(z - 1.89)),
    0.18 * ease(0.048, 0, Math.abs(x - 0.10)) * ease(0.55, 0, Math.abs(z - 1.36)),
    0.16 * ease(0.032, 0, Math.abs(x + 0.10)) * ease(0.49, 0, Math.abs(z - 2.24)),
  );
  b.surface(98, 7, (u, v) => {
    const [x, z] = [floorX(u), floorZ(v)];
    return [x, floor - 0.011 + 0.011 * floorRib(x, z), z];
  }, { ...liner, tintAt: (u, v) => 0.62 + 0.38 * floorRib(floorX(u), floorZ(v)) + scuff(floorX(u), floorZ(v)) });
  b.box([1.55, 0.043, 0.02], [0, floor - 0.0325, south + 0.01], liner);

  // The same molded section turns up three sides. Its foot overlaps the floor,
  // and its upper flange slips underneath the existing rail caps.
  const profile = along([0, 0.03, 0.08, 0.12, 0.35, 0.72, 0.92, 1]);
  const section = (v: number, raised: number): [number, number] => {
    if (v < 0.12) {
      const a = v / 0.12 * Math.PI / 2;
      return [foot * (1 - Math.sin(a)), floor - 0.014 + foot * (1 - Math.cos(a))];
    }
    const t = (v - 0.12) / 0.88;
    return [0.008 * raised * ease(0, 0.18, t) * ease(0.96, 0.79, t) - 0.038 * ease(0.90, 1, v),
      floor - 0.014 + foot + t * (1.266 - floor + 0.014 - foot)];
  };
  const wallTint = (v: number, raised: number) => 0.53 + ease(0, 0.42, v) * (0.20 + 0.22 * raised);

  for (const s of [-1, 1]) {
    b.surface(40, 7, (u, v) => {
      const z = north - 0.015 + (s > 0 ? u : 1 - u) * (south - north + 0.065);
      const [inset, y] = section(profile(v), rib(u, 8));
      const x = wide - inset;
      const outer = sideAt(1.26, Math.min(z, CORNER)) + 0.004;
      const t = (outer - x) / (outer - (wide - 0.01));
      const cap = 1.262 + 0.022 * Math.sqrt(Math.sin(Math.PI * Math.max(0, Math.min(1, t))));
      return [s * x, y + (cap + 0.001 - 1.266) * ease(0.92, 1, profile(v)), z];
    }, { ...liner, tintAt: (u, v) => wallTint(profile(v), rib(u, 8)) });
    // Rear jamb closes the end of the return beneath the wraparound rail.
    b.box([0.065, 0.526, 0.055], [s * 0.8075, 1.013, 2.545], { ...liner, color: 0x34363a });
    b.surface(6, 4, (u, v) => {
      const z = 0.945 + (s > 0 ? 1 - u : u) * (CORNER - 0.945);
      const outer = sideAt(1.26, z) + 0.004;
      const t = v;
      return [s * (outer + (wide - 0.01 - outer) * t), 1.262 + 0.022 * Math.sin(t * Math.PI) ** 0.5, z];
    }, { color: 0x1b1c1e, gloss: 0.12 });
  }
  b.surface(45, 7, (u, v) => {
    const [inset, y] = section(profile(v), rib(u, 9));
    return [(u - 0.5) * 1.63, y, north + inset];
  }, { ...liner, tintAt: (u, v) => wallTint(profile(v), rib(u, 9)) });
  b.box([1.72, 0.03, 0.05], [0, 1.262, 0.94], { color: 0x1b1c1e });

  for (const s of [-1, 1]) {
    const { inner, outer, height, length } = BED_WELL;
    const center: V3 = [s * (inner + outer) / 2, floor + (height - 0.045) / 2, REAR_WHEEL];
    const half: V3 = [(outer - inner) / 2, (height + 0.045) / 2, length / 2];
    const radius = 0.034;
    // Project six subdivided faces onto a rounded box. Faces share the same
    // edge samples, leaving flat tops and sides between the rounded edges.
    const place = (t: number, h: number) =>
      along([-h, -h + radius * 0.45, -h + radius, h - radius, h - radius * 0.45, h])(t);
    for (let axis = 0; axis < 3; axis++) {
      const right = (axis + 1) % 3;
      const up = (axis + 2) % 3;
      for (const face of [-1, 1]) b.surface(5, 5, (u, v) => {
        const p: V3 = [0, 0, 0];
        p[axis] = face * half[axis];
        p[right] = place(face > 0 ? u : 1 - u, half[right]);
        p[up] = place(v, half[up]);
        const core = p.map((x, k) => Math.max(radius - half[k], Math.min(half[k] - radius, x)));
        const offset = new Vector3(...p).sub(new Vector3(...core)).setLength(radius);
        return offset.add(new Vector3(...core)).add(new Vector3(...center)).toArray();
      }, { ...liner, tintAt: (u, v) => axis === 1 ? 0.94 : 0.72 + 0.24 * (axis === 0 ? v : u) });
    }
  }
}

/** The line that the tailgate turns about, and what its handle hangs from. */
export const GATE: V3 = [0, 0.725, 2.575];
export const GATE_HANDLE: V3 = [0, 1.158, 2.612];

/** Tailgate with a pressed panel, a black edge on top, a plain badge, and the liner of the bed on its inside. Drawn as it is when shut. */
export function tailgate(b: Builder) {
  const [low, high, inner, outer, half] = [0.7, 1.26, 2.53, 2.615, 0.75];
  b.surface(18, 10, (u, v) => {
    const x = (u - 0.5) * half * 2;
    const y = low + v * (high - low);
    const pressed = ease(0.72, 0.66, Math.abs(x)) * ease(0.02, 0.1, v) * ease(0.86, 0.78, v);
    return [x, y, outer - pressed * 0.02 + 0.012 * Math.exp(-(((v - 0.9) / 0.06) ** 2))];
  }, { color: PAINT, gloss: GLOSS });
  for (const s of [-1, 1]) {
    b.surface(1, 4, (u, v) => [s * half, low + v * (high - low), s > 0 ? outer + (inner - outer) * u : inner + (outer - inner) * u], { color: 0x5c0f14 });
    b.box([0.008, 0.56, 0.004], [s * 0.745, 0.98, 2.614], { color: 0x250507 });
  }
  b.surface(1, 1, (u, v) => [(u - 0.5) * half * 2, low, inner + (outer - inner) * v], { color: 0x3d0a0e });
  // The liner: flat, with three ribs across.
  b.surface(2, 24, (u, v) => [(0.5 - u) * half * 2, low + v * (high - low), inner + (Math.sin(v * Math.PI * 7) > 0.2 ? 0.006 : 0)], { color: 0x1d1e20 });
  b.box([1.52, 0.035, 0.09], [0, 1.27, 2.575], { color: 0x1b1c1e });
  b.box([0.2, 0.085, 0.012], [0, 1.13, 2.608], { color: 0x141516 });
}
/** The flap in the middle of the tailgate that opens it. */
export function tailgateHandle(b: Builder) {
  const [x, y, z] = GATE_HANDLE;
  b.box([0.155, 0.05, 0.012], [x, y - 0.025, z + 0.008], { color: 0x2a2b2d, gloss: 0.25 }).box([0.155, 0.01, 0.022], [x, y - 0.049, z + 0.006], { color: 0x3a3c3e, gloss: 0.3 });
}

export function back(b: Builder) {
  // What the tailgate shuts against: the end of the floor, and the posts beside it.
  b.box([1.5, 0.1, 0.02], [0, 0.697, 2.545], { color: 0x3d0a0e });
  for (const s of [-1, 1]) b.box([0.03, 0.5, 0.012], [s * 0.764, 1.01, 2.524], { color: 0x1b1c1e });
  // Bumper with a step and the licence plate.
  b.surface(24, 7, (u, v) => {
    const x = (u - 0.5) * 1.78;
    const a = (v - 0.5) * Math.PI;
    const dip = 0.03 * ease(0.42, 0.34, Math.abs(x)) * ease(-0.2, 0.6, Math.sin(a));
    return [x, 0.56 + 0.09 * Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.7 - dip, 2.6 + 0.12 * Math.cos(a) ** 0.4 - Math.max(0, (Math.abs(x) - 0.76) / 0.13) ** 2 * 0.1];
  }, { color: 0x808386, gloss: 0.92 });
  b.box([0.9, 0.012, 0.13], [0, 0.625, 2.65], { color: 0x1d1e20 }).box([0.72, 0.13, 0.02], [0, 0.55, 2.712], { color: 0x232426 });
  b.quad([[-0.155, 0.475, 2.728], [0.155, 0.475, 2.728], [0.155, 0.625, 2.728], [-0.155, 0.625, 2.728]], { uvAt: spread(PLATE) });
  b.box([0.1, 0.07, 0.16], [0, 0.42, 2.62], { color: 0x1a1a1a });
}
