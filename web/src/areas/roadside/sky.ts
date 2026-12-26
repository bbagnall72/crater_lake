import { BackSide, BufferAttribute, Color, IcosahedronGeometry, Mesh, SphereGeometry, type BufferGeometry, type MeshBasicMaterial } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { dice, HAZE, SUN } from './layout';

const FAR = 246;

/** What is so far away that it goes along with whoever drives. The trees are not: they stand in the fields. */
export interface Horizon { dome: Mesh<SphereGeometry, MeshBasicMaterial>; hills: Mesh<BufferGeometry, MeshBasicMaterial>; trees: Mesh }

/** A hazy afternoon: pale blue-grey above, cream at the horizon, brighter toward the sun. */
export function addSky(area: Area, daylight: Daylight) {
  const ball = new SphereGeometry(FAR, 40, 40);
  const colors = new Float32Array(ball.attributes.position.count * 3);
  const [low, mid, high, sun, c] = [new Color(HAZE), new Color(0xdbe2e9), new Color(0xb4c4d6), new Color(0xfff0d8), new Color()];
  for (let i = 0; i < ball.attributes.position.count; i++) {
    const [x, y, z] = [0, 1, 2].map((k) => ball.attributes.position.array[i * 3 + k] / FAR);
    const up = Math.max(0, y);
    c.copy(low).lerp(mid, Math.min(1, up / 0.22)).lerp(high, Math.min(1, Math.max(0, (up - 0.1) / 0.8)) ** 0.8);
    const toSun = Math.max(0, (x * SUN[0] + y * SUN[1] + z * SUN[2]) / Math.hypot(...SUN));
    c.lerp(sun, toSun ** 6 * 0.55);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  ball.setAttribute('color', new BufferAttribute(colors, 3));
  const dome = new Mesh(ball, daylight.paint({ side: BackSide, fog: false, depthWrite: false, dithering: true }));
  dome.renderOrder = 10; // last, so that only what shows is drawn
  const [far, near] = [hills(), trees()].map((builder) => new Mesh(builder.build(), daylight.paint({ fog: false })));
  area.scene.add(dome, far, near);
  area.register('horizon', { dome, hills: far, trees: near } satisfies Horizon);
}

/** Two rows of low hills in the haze, with dark patches of trees. */
function hills() {
  const builder = new Builder();
  const roll = dice(4);
  const waves = Array.from({ length: 9 }, (_, i) => [i + 2 + Math.floor(roll() * 3), roll() * 6.28, 1 / (1 + i * 0.55)] as const);
  const bumps = (a: number, shift: number) => waves.reduce((sum, [n, at, size]) => sum + Math.sin(a * n + at + shift * n) * size, 0) / 2.6;
  const haze = new Color(HAZE);
  const c = new Color();
  for (const [far, base, tall, shift, veil] of [[238, 7, 7, 2.1, 0.36], [224, 3.5, 5.5, 0, 0.25]]) {
    const first = builder.corners;
    const crest = (a: number) => {
      const north = Math.max(0, Math.cos(a + 0.35)) ** 2; // higher to the north-west, where the lake is
      return Math.max(1.5, base + tall * bumps(a, shift) + 8 * north);
    };
    builder.surface(300, 7, (u, v) => {
      const a = (1 - u) * Math.PI * 2;
      const r = far - 26 * (1 - v) ** 1.5;
      const trees = v > 0.95 ? Math.max(0, bumps(a * 9, 3)) * 0.8 : 0;
      return [-Math.sin(a) * r, -1 + (crest(a) + 1) * v ** 0.8 + trees, -Math.cos(a) * r];
    });
    for (let i = first; i < builder.corners; i++) {
      const [x, y, z] = builder.positions.slice(i * 3, i * 3 + 3);
      const a = Math.atan2(x, z);
      const wood = bumps(a * 7 + y * 0.12, 1) + bumps(a * 23, y * 0.05) * 0.6 + y * 0.045;
      c.set(far > 230 ? (wood > 0.3 ? 0x5f6b7c : 0x8c95a1) : wood > 0.8 ? 0x5d6552 : bumps(a * 5, y * 0.1) > 0 ? 0xb39f78 : 0xa3946f).lerp(haze, veil);
      builder.colors.splice(i * 3, 3, c.r, c.g, c.b);
    }
  }
  return builder;
}

/** Clumps of trees near the end of the road and along the far fields. */
function trees() {
  const builder = new Builder();
  const roll = dice(7);
  const [haze, c] = [new Color(HAZE), new Color()];
  for (let i = 0; i < 110; i++) {
    const group = Math.floor(roll() * 9);
    const a = [0.2, 0.27, 0.12, -0.5, -0.95, 1.1, 1.9, 2.8, -2.2][group] + (roll() - 0.5) * 0.12;
    const r = 170 + roll() * 40;
    const size = (0.6 + roll() ** 2 * 1.9) * (a > 0 ? 1 : 0.5);
    c.set(roll() > 0.5 ? 0x3d4632 : 0x4b523c).lerp(haze, 0.05 + r / 1100);
    const crown = new IcosahedronGeometry(size, 1);
    const p = crown.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const n = 1 + 0.28 * Math.sin(p.getX(k) * 5 + i) * Math.sin(p.getY(k) * 4 + i * 2) * Math.sin(p.getZ(k) * 5);
      p.setXYZ(k, p.getX(k) * n * 1.25, p.getY(k) * n * (0.9 + (i % 4) * 0.12), p.getZ(k) * n);
    }
    builder.add(crown, { at: [-Math.sin(a) * r, (a > 0 ? 0.6 : 4) + size * 0.7, -Math.cos(a) * r], color: c });
  }
  return builder;
}
