import { type BufferAttribute, DynamicDrawUsage, PlaneGeometry, Sphere, Vector3 } from 'three';

type ClothOptions = {
  width: number; height: number; columns: number; rows: number;
  /** Grid coordinates from the top left. Defaults to the whole left edge. */
  pins?: [number, number][];
  /** kg per square metre. */
  density?: number;
  /** Vertical support plane. Keep x * px + z * pz >= offset, with a unit normal. */
  barrier?: { x: number; z: number; offset: number };
};

export const CLOTH_STEP = 1 / 60;

/** A hanging sheet. Its origin is the middle of the left edge, +x across, +y up.
 * Call step once per fixed tick, then draw once before rendering. */
export class Cloth {
  readonly geometry: PlaneGeometry;
  private p: Float32Array;
  private previous: Float32Array;
  private n: Float32Array;
  private lastNormals: Float32Array;
  private fixed: Uint8Array;
  private links: Float32Array;
  private stretch: number;
  private pressure: number;
  private travel = 0;
  private eddies = new Float32Array(256);
  /** RMS particle speed in metres per second. */
  motion = 0;

  constructor(private options: ClothOptions) {
    const { width, height, columns, rows, pins, density = 0.09 } = options;
    const g = this.geometry = new PlaneGeometry(width, height, columns, rows);
    for (let i = 0; i < g.attributes.position.count; i++) g.attributes.position.setX(i, width * (i % (columns + 1)) / columns);
    g.boundingSphere = new Sphere(new Vector3(), width + height * 1.5);
    this.p = (g.attributes.position as BufferAttribute).setUsage(DynamicDrawUsage).array.slice() as Float32Array;
    this.n = (g.attributes.normal as BufferAttribute).setUsage(DynamicDrawUsage).array.slice() as Float32Array;
    this.lastNormals = this.n.slice();
    this.pressure = 0.5 * 1.225 / density;
    const stride = columns + 1;
    const fixed = this.fixed = new Uint8Array(stride * (rows + 1));
    if (pins) for (const [x, y] of pins) fixed[x + stride * y] = 1;
    else for (let y = 0; y <= rows; y++) fixed[stride * y] = 1;

    // A slight initial crease breaks planar symmetry under gravity.
    let seed = 7321;
    for (let i = 0; i < this.eddies.length; i++) {
      seed = Math.imul(1664525, seed) + 1013904223 | 0;
      this.eddies[i] = seed / 2147483648;
    }
    for (let i = 0; i < fixed.length; i++) if (!fixed[i]) this.p[3 * i + 2] = 0.009 * this.eddies[i & 255];
    this.previous = this.p.slice();
    const links: number[] = [];
    const link = (a: number, b: number, length: number, strength: number) => {
      if (fixed[a] && fixed[b]) return;
      const share = strength / (2 - fixed[a] - fixed[b]);
      links.push(3 * a, 3 * b, length, fixed[a] ? 0 : share, fixed[b] ? 0 : share);
    };
    const dx = width / columns, dy = height / rows, diagonal = Math.hypot(dx, dy);
    for (let y = 0; y <= rows; y++) for (let x = 0; x <= columns; x++) {
      const i = y * stride + x;
      if (x) link(i, i - 1, dx, 1);
      if (y) link(i, i - stride, dy, 1);
      if (x && y) {
        link(i, i - stride - 1, diagonal, 0.65);
        link(i - 1, i - stride, diagonal, 0.65);
      }
    }
    this.stretch = links.length;
    // Softer chords across two adjacent panels resist sharp bends.
    for (let y = 0; y <= rows; y++) for (let x = 0; x <= columns; x++) {
      const i = y * stride + x;
      if (x > 1) link(i, i - 2, 2 * dx, 0.15);
      if (y > 1) link(i, i - 2 * stride, 2 * dy, 0.15);
    }
    this.links = new Float32Array(links);
  }

  private noise(at: number) {
    const i = Math.floor(at), f = at - i;
    return this.eddies[i & 255] * (1 - f) + this.eddies[(i + 1) & 255] * f;
  }

  /** Air speed along +x and +z in m/s. Phase offsets the travelling eddies
   * between nearby sheets. Hand centres are in the same space as the sheet. */
  step(wind: number, cross: number, phase = 0, hands?: Vector3[]) {
    const { p, previous, n, fixed, links, pressure } = this;
    const dt = CLOTH_STEP;
    this.travel += wind * dt * 0.7;
    const { columns, barrier } = this.options;
    const stride = 3 * (columns + 1);
    const damping = 0.74 + 0.23 * Math.min(1, Math.abs(wind) / 1.45);
    for (let i = 0; i < p.length; i += 3) {
      if (fixed[i / 3]) continue;
      const x = p[i], y = p[i + 1], z = p[i + 2];
      const vx = (x - previous[i]) * damping, vy = (y - previous[i + 1]) * damping, vz = (z - previous[i + 2]) * damping;
      previous[i] = x; previous[i + 1] = y; previous[i + 2] = z;
      // Relative air displacement per tick. Panel area cancels against particle mass.
      // Advect two scales of turbulence with the wind, slower in the pole's wake.
      const flow = this.travel - x;
      const swirl = this.noise(flow * 1.35 + y * 0.55 + phase) + 0.52 * this.noise(flow * 4 - y * 1.5 + 40 + phase);
      const lee = barrier ? 1 - 0.58 / (1 + 12 * x * x + 80 * z * z) : 1;
      const ax = wind * lee * dt - vx, ay = wind * 0.21 * this.noise(flow * 2 + 81 + phase) * dt - vy;
      const az = (cross + wind * 0.55 * swirl) * dt - vz;
      const nx = n[i], ny = n[i + 1], nz = n[i + 2];
      const incidence = nx * ax + ny * ay + nz * az;
      const speed = Math.sqrt(ax * ax + ay * ay + az * az);
      // Skin friction along the flow, pressure normal to the cloth. Bound the
      // impulse so a light panel cannot overshoot the air speed in one step.
      const drag = Math.min(0.2, pressure * speed * 0.043);
      const lift = incidence * Math.min(0.86, pressure * (speed + 0.5 * Math.abs(incidence)));
      p[i] += vx + ax * drag + nx * lift;
      p[i + 1] += vy + ay * drag + ny * lift - 9.81 * dt * dt;
      p[i + 2] += vz + az * drag + nz * lift;
    }

    if (hands) for (let h = 0; h < hands.length; h++) {
      const hand = hands[h];
      for (let i = 0; i < p.length; i += 3) {
        if (fixed[i / 3]) continue;
        const x = p[i] - hand.x, y = p[i + 1] - hand.y, z = p[i + 2] - hand.z;
        const d = x * x + y * y + z * z;
        if (d >= 0.12 * 0.12) continue;
        const push = 0.12 / Math.sqrt(d + 1e-10) - 1;
        p[i] += push * x; p[i + 1] += push * y; p[i + 2] += push * z;
      }
    }

    for (let pass = 0; pass < 5; pass++) {
      const end = pass ? this.stretch : links.length;
      for (let k = 0; k < end; k += 5) {
        const a = links[k] | 0, b = links[k + 1] | 0;
        const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
        const error = 1 - links[k + 2] / Math.sqrt(x * x + y * y + z * z + 1e-12);
        const l = error * links[k + 3], r = error * links[k + 4];
        p[a] += x * l; p[a + 1] += y * l; p[a + 2] += z * l;
        p[b] -= x * r; p[b + 1] -= y * r; p[b + 2] -= z * r;
      }
    }
    let energy = 0;
    const limit = this.options.width / columns * 1.02;
    for (let i = 0; i < p.length; i += 3) {
      if (fixed[i / 3]) continue;
      // Finish from the hoist out so no row can stretch under sustained load.
      if (i % stride && !this.options.pins) {
        const x = p[i] - p[i - 3], y = p[i + 1] - p[i - 2], z = p[i + 2] - p[i - 1];
        const length = Math.sqrt(x * x + y * y + z * z);
        if (length > limit) {
          const pull = 1 - limit / length;
          p[i] -= pull * x; p[i + 1] -= pull * y; p[i + 2] -= pull * z;
        }
      }
      if (barrier) {
        const push = barrier.offset - p[i] * barrier.x - p[i + 2] * barrier.z;
        if (push > 0) { p[i] += push * barrier.x; p[i + 2] += push * barrier.z; }
      }
      const dx = p[i] - previous[i], dy = p[i + 1] - previous[i + 1], dz = p[i + 2] - previous[i + 2];
      energy += dx * dx + dy * dy + dz * dz;
    }
    this.motion = Math.sqrt(3 * energy / p.length) / dt;
    this.lastNormals.set(n);
    // Tangents through neighbouring particles, one-sided along the hems.
    for (let i = 0; i < p.length; i += 3) {
      const a = i % stride ? i - 3 : i, b = (i + 3) % stride ? i + 3 : i;
      const c = i < stride ? i : i - stride, d = i + stride < p.length ? i + stride : i;
      const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
      const u = p[c] - p[d], v = p[c + 1] - p[d + 1], w = p[c + 2] - p[d + 2];
      const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
      const scale = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz + 1e-12);
      n[i] = nx * scale; n[i + 1] = ny * scale; n[i + 2] = nz * scale;
    }
  }

  /** Interpolate fixed ticks at the display rate, including 72 Hz in the headset. */
  draw(fraction = 1) {
    const { position, normal } = this.geometry.attributes;
    const points = position.array, normals = normal.array;
    for (let i = 0; i < this.p.length; i++) {
      points[i] = this.previous[i] + (this.p[i] - this.previous[i]) * fraction;
      normals[i] = this.lastNormals[i] + (this.n[i] - this.lastNormals[i]) * fraction;
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
}
