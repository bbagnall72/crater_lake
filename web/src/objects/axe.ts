import {
  BufferGeometry, DataTexture, EquirectangularReflectionMapping, LinearFilter, MeshStandardMaterial, Shape, SRGBColorSpace, Vector2, Vector3,
} from 'three';
import colors from '../art/axe.webp?url';
import bumps from '../art/axe_bumps.webp?url';
import surface from '../art/axe_surface.webp?url';
import { loadPictures } from '../engine/art';
import { Builder } from '../engine/build';
import { along, extrude } from './sheet';

/** tools/art/axe.py makes these. The handle is on the left, the two sides of the head are on the right. */
const LOOK = await loadPictures({ colors, bumps, surface }, ['bumps', 'surface']);
const HANDLE = 192 / 512;
/** The head, seen from the side: from the top to the edge, and from front to back. */
const [TOP, EDGE, FRONT, BACK] = [0.032, -0.122, -0.052, 0.058];
const AT = -0.302;

/** A felling axe of 68 cm. The head is at -z and its edge looks down (-y). */
export function drawAxe(): BufferGeometry {
  const b = new Builder();
  // The handle, oval, with a slight bend and a knob at the end.
  const bend = (t: number) => -0.012 * Math.sin(t * Math.PI) - 0.022 * t ** 6;
  const ring = (u: number, v: number, part = 1): [number, number, number] => {
    const a = -u * Math.PI * 2;
    const thick = (0.0125 + 0.004 * v ** 8 + 0.002 * (1 - v) ** 4) * part;
    return [Math.sin(a) * thick * 0.8, bend(v) + Math.cos(a) * thick * 1.45, -0.335 + v * 0.67];
  };
  b.surface(14, 20, (u, v) => ring(u, v), { uvAt: (u, v) => [(0.01 + u * 0.98) * HANDLE, v] });
  b.surface(14, 2, (u, v) => { const [x, y, z] = ring(u, 1, 1 - v); return [x, y, z + 0.004 * Math.sin((v * Math.PI) / 2)]; }, { uvAt: (u, v) => [(0.2 + 0.1 * v * Math.cos(u * 6.28)) * HANDLE, 0.96 + 0.03 * v] });
  // The head: seen from the side a wedge that gets wider toward the edge, and from above it is thin in front.
  const side = new Shape([[-0.028, 0.032], [0.03, 0.032], [0.027, 0.012], [0.026, -0.02], [0.034, -0.07], [0.052, -0.112], [0.02, -0.122], [-0.02, -0.122], [-0.046, -0.112], [-0.034, -0.07], [-0.027, -0.02], [-0.027, 0.012]].map((p) => new Vector2(...p)));
  const slim = (y: number) => (y > -0.02 ? 1 : Math.max(0.03, 1 - ((-0.02 - y) / 0.1) ** 0.8));
  const from = b.corners;
  b.add(along(extrude(side, 0.034, 0.003), new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(-1, 0, 0)), { at: [0, 0, AT] });
  for (let i = from; i < b.corners; i++) b.positions[i * 3] *= slim(b.positions[i * 3 + 1]);
  b.project((p, n) => {
    const v = Math.max(0.01, Math.min(0.99, (TOP - p.y) / (TOP - EDGE)));
    const u = Math.max(0.02, Math.min(0.98, (p.z - AT - FRONT) / (BACK - FRONT) + (Math.abs(n.x) < 0.5 ? p.x * 4 : 0)));
    return [HANDLE + u * (1 - HANDLE), (v + (n.x > 0 ? 0 : 1)) / 2];
  }, from);
  return b.build();
}

/** What bare metal mirrors: a hazy sky over dry fields, with the sun in it. Very small, because nothing is seen sharply in it. */
function haze() {
  const [w, h] = [64, 32];
  const data = new Uint8Array(w * h * 4);
  for (let j = 0; j < h; j++) {
    const up = ((j + 0.5) / h - 0.5) * 2;
    for (let i = 0; i < w; i++) {
      const sun = Math.exp(-(((i - 40) / 3) ** 2 + ((j - 24) / 2.5) ** 2));
      const [r, g, b] = up > 0 ? [230 - 90 * up, 224 - 66 * up, 214 - 32 * up] : [104 + 60 * up, 84 + 50 * up, 58 + 34 * up];
      data.set([r + (255 - r) * sun, g + (255 - g) * sun, b + (250 - b) * sun, 255], (j * w + i) * 4);
    }
  }
  const texture = new DataTexture(data, w, h);
  texture.colorSpace = SRGBColorSpace;
  texture.mapping = EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
const HAZE = haze();

/** Shiny where the metal is bare and dull where it is rusty, with a grain that can be seen in the light. */
export const axePaint = () => new MeshStandardMaterial({
  map: LOOK.colors, normalMap: LOOK.bumps, roughnessMap: LOOK.surface, metalnessMap: LOOK.surface, metalness: 1, roughness: 1, normalScale: new Vector2(1.2, 1.2),
  envMap: HAZE, vertexColors: false,
});
