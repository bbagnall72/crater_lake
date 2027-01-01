import {
  AdditiveBlending, BackSide, BufferAttribute, CanvasTexture, CircleGeometry, Color, CylinderGeometry, IcosahedronGeometry, Mesh, MeshBasicMaterial, RepeatWrapping, SphereGeometry, SRGBColorSpace, type BufferGeometry,
} from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { dice, HAZE, SUN } from './layout';
import type { Wind } from '../../nature/wind';

const FAR = 246;

/** What is so far away that it goes along with whoever drives. The trees are not: they stand in the fields. */
export interface Horizon { dome: Mesh<SphereGeometry, MeshBasicMaterial>; hills: Mesh<BufferGeometry, MeshBasicMaterial>; trees: Mesh; sun: Mesh<BufferGeometry, MeshBasicMaterial>; mist: Mesh<BufferGeometry, MeshBasicMaterial> }

/** A hazy afternoon: pale blue-grey above, cream at the horizon, brighter toward the sun. */
export function addSky(area: Area, daylight: Daylight, wind: Wind) {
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
  const [disc, mist] = [sunDisc(), addMist(area, wind)];
  dome.name = 'roadside_sky';
  far.name = near.name = 'roadside_hills';
  disc.name = mist.name = 'roadside_browser_air';
  area.scene.add(dome, far, near, disc, mist);
  area.register('horizon', { dome, hills: far, trees: near, sun: disc, mist } satisfies Horizon);
}

/** How wide the sun and the glow of the haze round it are, in degrees from its middle. The real one is a quarter of a degree. */
const [SUN_WIDE, GLOW] = [1.9, 20];

/** The sun: a bright disc with a soft edge, for the haze, and light that spreads round it. It is added to the sky. */
function sunDisc() {
  const far = FAR - 3;
  const geometry = new CircleGeometry(1, 48);
  const rings = [0, 0.7, 0.9, 1.1, 1.5, 2.3, 5.5, 7, 9, 12, 16, GLOW];
  const [places, colors, index]: number[][] = [[], [], []];
  const [white, warm, c] = [new Color(0xfffaf0), new Color(0xffe2b0), new Color()];
  rings.forEach((ring, r) => {
    const degrees = ring <= 2.3 ? ring * SUN_WIDE : Math.max(ring, 2.3 * SUN_WIDE);
    const light = ring <= 0.9 ? 1 : ring <= 1.1 ? 0.62 : 0.3 * (1 - (degrees - 1.1 * SUN_WIDE) / (GLOW - 1.1 * SUN_WIDE)) ** 2.6;
    c.copy(white).lerp(warm, Math.min(1, Math.max(0, ring - 0.9) / 2)).multiplyScalar(light ** 2.2); // what is added is added on the screen
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const out = Math.tan((degrees * Math.PI) / 180) * far;
      places.push(Math.cos(a) * out, Math.sin(a) * out, 0);
      colors.push(c.r, c.g, c.b);
      if (r) { const [p, q] = [(r - 1) * 48, r * 48]; const j = (i + 1) % 48; index.push(p + i, q + i, q + j, p + i, q + j, p + j); }
    }
  });
  geometry.setIndex(index);
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  // It is where it is in its own shape, so that whoever moves the sky along can move the sun with it.
  const aim = new Mesh();
  aim.position.set(...SUN).setLength(far);
  aim.lookAt(0, 0, 0);
  aim.updateMatrix();
  geometry.applyMatrix4(aim.matrix);
  geometry.computeBoundingSphere();
  const sun = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, dithering: true }));
  sun.renderOrder = -2; // before all other see-through things, such as the windows of the truck
  return sun;
}

/** Where the mist hangs: in front of the hills and behind the trees. Height, and how many times the picture goes round. */
const MIST = { far: 211, low: -2, high: 17, times: 5 };
/** How much of the picture goes by in a second when it is calm, and how much more in the strongest gust. */
const [DRIFT, BLOWN] = [0.0011, 0.007];

/** Banks of mist in front of the hills. They go sideways with the wind, faster when it blows harder. */
function addMist(area: Area, wind: Wind): Mesh<BufferGeometry, MeshBasicMaterial> {
  const { far, low, high, times } = MIST;
  const map = new CanvasTexture(mistPicture());
  map.colorSpace = SRGBColorSpace;
  map.wrapS = RepeatWrapping;
  map.repeat.x = times;
  const geometry = new CylinderGeometry(far, far, high - low, 64, 1, true).translate(0, (high + low) / 2, 0);
  const mist = new Mesh<BufferGeometry, MeshBasicMaterial>(geometry, new MeshBasicMaterial({ map, side: BackSide, transparent: true, depthWrite: false, fog: false }));
  mist.renderOrder = -1;
  let speed = DRIFT;
  area.onUpdate((dt) => {
    // Something so large takes its time to follow the wind.
    speed += (DRIFT + BLOWN * Math.max(0, wind.force - 0.16) - speed) * Math.min(1, dt * 0.35);
    map.offset.x = (map.offset.x + speed * dt) % 1;
  });
  return mist;
}

/** Soft banks, thick at the foot of the hills, that join up with themselves at the sides. */
function mistPicture() {
  const canvas = document.createElement('canvas');
  const [wide, tall] = [canvas.width, canvas.height] = [512, 64];
  const g = canvas.getContext('2d')!;
  const picture = g.createImageData(wide, tall);
  const roll = dice(23);
  // Waves that fit in the picture a whole number of times, more of them and weaker each time.
  const waves = Array.from({ length: 26 }, (_, i) => ({ across: 1 + Math.floor(roll() * (2 + i * 0.7)), up: (roll() - 0.3) * (1 + i * 0.25), at: roll() * 6.28, size: 1 / (1 + i * 0.22) }));
  const haze = new Color(HAZE).lerp(new Color(0xffffff), 0.35);
  const [r, green, b] = [haze.r, haze.g, haze.b].map((n) => Math.round(255 * n ** (1 / 2.2)));
  for (let y = 0; y < tall; y++) {
    for (let x = 0; x < wide; x++) {
      const up = 1 - y / (tall - 1);
      const n = waves.reduce((sum, w) => sum + Math.sin((x / wide) * Math.PI * 2 * w.across + up * w.up * 5 + w.at) * w.size, 0) / 3.4;
      // The banks have a flat foot and a ragged top, higher in some places than in others.
      const top = 0.5 + 0.36 * n;
      const body = Math.min(1, Math.max(0, (top - up) / 0.3)) * Math.min(1, up / 0.06);
      const alpha = body * (0.5 + 0.42 * Math.min(1, Math.max(-0.7, n)));
      picture.data.set([r, green, b, Math.max(0, Math.min(1, alpha)) * 235], (y * wide + x) * 4);
    }
  }
  g.putImageData(picture, 0, 0);
  return canvas;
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
