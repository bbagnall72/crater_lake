import { Mesh, SRGBColorSpace, type IUniform, type Vector4 } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { change } from '../../engine/shaders';
import { dice, inland, LAYOUT, SHORE, WATER } from './layout';
import { tileSurface } from './batches';
import { PICTURES } from './pictures';

const [X0, Z0, WIDE, DEEP] = LAYOUT.near;
const RAISED = -0.012; // the engine's floor is at 0; the picture lies just under the feet
const FAR = 320;
/** Metres from the water at which the land begins to go down to it. */
const BANK = 2.5;

function heightAt(x: number, z: number) {
  const d = inland(x, z);
  if (d >= BANK) return RAISED;
  if (d > 0) { const t = 1 - d / BANK; return RAISED + (WATER - RAISED) * t * t * (1.6 - 0.6 * t); }
  return WATER + Math.max(-1.3, d * 0.24);
}

/** The land: the picture from above where people walk, and plain forest floor further away. */
export function addGround(area: Area, daylight: Daylight) {
  const near = new Builder((p) => [(p.x - X0) / WIDE, (p.z - Z0) / DEEP]);
  const patch = (x: number, z: number, size: number, cells: number) => near.surface(cells, cells, (u, v): V3 => {
    const [px, pz] = [x + u * size, z + (1 - v) * size];
    return [px, cells > 1 ? heightAt(px, pz) : RAISED, pz];
  });
  const SIZE = 4;
  for (let x = X0; x < X0 + WIDE; x += SIZE) {
    for (let z = Z0; z < Z0 + DEEP; z += SIZE) {
      const d = inland(x + SIZE / 2, z + SIZE / 2);
      if (d < -8) continue; // too deep to be seen
      patch(x, z, SIZE, d > BANK + SIZE * 0.75 ? 1 : 5);
    }
  }
  const material = daylight.paint({ map: PICTURES.ground });
  change(material, 'camp ground', { fine: { value: PICTURES.fine } }, {
    varying: 'varying vec2 vPlace;', after: 'vPlace = (modelMatrix * vec4(transformed, 1.0)).xz;', paintHead: 'uniform sampler2D fine;',
    // Grass where it is green, gravel where it is grey, needles or sand where it is brown.
    paint: `
      vec3 close = texture2D(fine, vPlace * 0.83).rgb;
      vec3 broad = texture2D(fine, vPlace.yx * 0.19 + 0.37).rgb;
      float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) + 0.001;
      float green = smoothstep(0.0, 0.14, (diffuseColor.g - diffuseColor.r) / most);
      float brown = smoothstep(0.34, 0.6, (diffuseColor.r - diffuseColor.b) / most) * (1.0 - green);
      float grain = mix(mix((close.r - 0.5) * 1.5, (close.b - 0.5) * 1.1, brown), (close.g - 0.5) * 1.25, green);
      diffuseColor.rgb *= 1.0 + grain + (mix(broad.b, broad.g, green) - 0.5) * 0.3;`,
  });
  const land = new Mesh(near.build(), material);
  land.renderOrder = 3;

  const rest = new Builder();
  const quad = (x0: number, z0: number, x1: number, z1: number, color = 0x3f3b28, y = -0.02) => rest.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], { color });
  quad(-FAR, -FAR, FAR, Z0);
  // On both sides the land goes on up to the water.
  for (const [i, [x1, z1]] of SHORE.entries()) {
    const [x0, z0] = SHORE[Math.min(SHORE.length - 1, i + 1)];
    for (const [from, to] of [[X0 + WIDE, FAR], [-FAR, X0]]) {
      const [west, east] = [Math.max(x0, from), Math.min(x1, to)];
      if (west >= east) continue;
      const at = (x: number) => z0 + ((z1 - z0) * (x - x0)) / (x1 - x0);
      rest.quad([[west, -0.02, at(west)], [east, -0.02, at(east)], [east, -0.02, Z0], [west, -0.02, Z0]], { color: 0x3f3b28 });
    }
  }
  quad(34.4, -84, 39, Z0, 0x8d8272, -0.012); // the road to town goes on
  const further = new Mesh(rest.build(), daylight.paint());
  further.renderOrder = 3;
  area.scene.add(land, further);
  tileSurface(area, land, 8);
  tileSurface(area, further, 16);
  // Rounded stones in the first metres of clear water.
  const stones = new Builder(), random = dice(382);
  for (let i = 0; i < 300; i++) {
    const x = random() * 65 - 36;
    const j = SHORE.findIndex(([east]) => east < x);
    const [x0, z0] = SHORE[j - 1], [x1, z1] = SHORE[j];
    const z = z0 + (x - x0) / (x1 - x0) * (z1 - z0) + random() * 2.7 - 0.2;
    const y = heightAt(x, z), size = 0.05 + random() ** 3 * 0.19;
    stones.surface(5, 1, (u, v) => {
      const r = size * (1 - v);
      return [x + r * Math.cos(6.283 * u), y + size * (0.78 * v - 0.14), z + r * 0.74 * Math.sin(-6.283 * u)];
    }, { color: random() > 0.5 ? 0x746353 : 0x434345, tintAt: (u, v) => 0.45 + v + 0.3 * Math.sin(u * 6.283) });
  }
  const gravel = new Mesh(stones.build(), daylight.paint());
  area.scene.add(gravel);
  tileSurface(area, gravel, 8);
}

/** Reads the colour of the ground from the picture: how light it is, and how green. */
export function groundReader() {
  const image = PICTURES.ground.image as CanvasImageSource;
  const [w, h] = [1024, 768];
  const canvas = document.createElement('canvas');
  Object.assign(canvas, { width: w, height: h });
  const g = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!;
  g.drawImage(image, 0, 0, w, h);
  const { data } = g.getImageData(0, 0, w, h);
  return (x: number, z: number) => {
    const [i, j] = [Math.floor(((x - X0) / WIDE) * w), Math.floor(((z - Z0) / DEEP) * h)];
    if (i < 0 || j < 0 || i >= w || j >= h) return { light: 0.55, green: 0 };
    const [r, gr, b] = data.subarray((j * w + i) * 4, (j * w + i) * 4 + 3);
    return { light: (r * 0.35 + gr * 0.5 + b * 0.15) / 122, green: (gr - r) / Math.max(1, gr) };
  };
}
export type GroundReader = ReturnType<typeof groundReader>;

/** The lake. Waves run up the shore all the time; far out it mirrors the sky. `gloss` is how many metres it is to the land. */
export function addLake(area: Area, daylight: Daylight, time: IUniform<number>, ring: IUniform<Vector4>, night: boolean) {
  const water = new Builder();
  const cell = (x: number, z: number, size: number, cells: number) => water.surface(cells, cells, (u, v): V3 => [x + u * size, WATER, z + (1 - v) * size]);
  for (let x = -96; x < 96; x += 4) for (let z = -20; z < 76; z += 4) {
    const d = inland(x + 2, z + 2);
    if (d < 3.4) cell(x, z, 4, d > -7 ? 4 : 1);
  }
  const fine = water.corners;
  const wide = (x0: number, z0: number, x1: number, z1: number) => water.quad([[x0, WATER, z1], [x1, WATER, z1], [x1, WATER, z0], [x0, WATER, z0]]);
  wide(-FAR, 76, FAR, FAR);
  wide(-FAR, -20, -96, 76);
  wide(96, 44, FAR, 76);
  for (let i = 0; i < water.corners; i++) water.gloss[i] = i >= fine ? 12 : Math.min(12, -inland(water.positions[i * 3], water.positions[i * 3 + 2])) + 0.001;
  const material = daylight.paint({ map: PICTURES.fine, vertexColors: false, transparent: true, fog: false });
  change(material, 'camp lake', { time, ring }, {
    head: 'attribute float gloss;', varying: 'varying vec3 vPlace; varying float vOut;',
    after: 'vPlace = (modelMatrix * vec4(transformed, 1.0)).xyz; vOut = gloss;', paintHead: 'uniform float time; uniform vec4 ring;',
    // `ring`: something under the water that gives light. Its middle, how wide it is, and how bright.
    last: `
      if (ring.w > 0.0) {
        float away = distance(vPlace.xz, ring.xy);
        float off = abs(away - ring.z);
        float below = exp(-off * off * 0.16) + 0.35 * smoothstep(ring.z + 1.0, 0.0, away);
        outgoingLight += vec3(0.25, 0.95, 0.75) * below * ring.w * (0.75 + 0.5 * texture2D(map, vPlace.xz * 0.05 + time * 0.02).b);
      }`,
    paint: `
      vec2 at = vPlace.xz;
      vec3 a = texture2D(map, at * vec2(0.052, 0.097) + vec2(time * 0.011, time * 0.017)).rgb;
      vec3 b = texture2D(map, at * vec2(0.021, 0.043) + vec2(-time * 0.007, time * 0.006)).rgb;
      vec3 c = texture2D(map, at.yx * vec2(0.19, 0.11) + vec2(time * 0.023, -time * 0.013)).rgb;
      float far = distance(cameraPosition, vPlace);
      float chop = (a.b + b.b + c.b - 1.5) * mix(1.0, 0.35, smoothstep(15.0, 110.0, far));
      vec3 toEye = (cameraPosition - vPlace) / far;
      vec3 facing = normalize(vec3((a.r + c.g - 1.0) * 0.32, 1.0, (a.g + b.r - 1.0) * 0.32));
      float slant = 1.0 - max(0.0, dot(toEye, facing));
      float mirrored = 0.04 + 0.9 * slant * slant * slant * slant;
      vec3 sky = mix(vec3(0.032, 0.135, 0.29), vec3(0.061, 0.17, 0.31), smoothstep(0.72, 1.0, slant));
      vec3 deep = mix(vec3(0.18, 0.135, 0.082), vec3(0.008, 0.048, 0.095), smoothstep(0.3, 7.0, vOut));
      vec3 seen = mix(deep, sky, clamp(mirrored + chop * 0.22, 0.0, 1.0)) * (1.0 + chop * 0.65);
      vec3 way = reflect(-toEye, facing);
      float glint = pow(max(0.0, dot(way, normalize(vec3(0.42, 0.72, 0.55)))), 60.0);
      seen += vec3(1.0, 0.95, 0.8) * glint * 0.8;
      // Short crests catch the light in a band below the skyline.
      float crest = smoothstep(0.509, 0.61, a.r * 0.6 + c.g * 0.4);
      float strip = smoothstep(9.0, 32.0, far) * (1.0 - smoothstep(55.0, 145.0, far));
      float moon = step(0.0, -toEye.z) * max(0.0, 1.0 - 5.0 * abs(dot(toEye.xz, vec2(0.795, -0.607))));
      seen += vec3(0.58, 0.75, 1.0) * crest * (strip * 0.45 + moon * moon * smoothstep(2.0, 9.0, far) * ${night ? '6.0' : '0.5'});
      ${night ? `
      // Project the four front piers onto each wave's line of sight.
      vec4 dx = vec4(-96., -80., -64., -48.) - cameraPosition.x;
      vec4 dz = vec4(164., 164., 165., 170.) - cameraPosition.z;
      vec4 miss = abs(dx * toEye.z - dz * toEye.x + (c.r - 0.5) * 15.0);
      float lamps = dot(max(vec4(0.), 1.0 - miss * 0.36), vec4(1.));
      seen += vec3(10., 4., 0.8) * lamps * crest * smoothstep(6., 29., far) * step(0., at.y - cameraPosition.z);` : ''}
      // Small waves: each one runs up, thins out and draws back.
      float swash = 0.32 + 0.26 * sin(time * 0.9 + at.x * 0.35 + at.y * 0.22) + 0.12 * sin(time * 1.7 + at.x * 0.9);
      float edge = vOut + swash + (a.g - 0.5) * 0.5;
      float foam = smoothstep(0.16, 0.05, abs(edge - 0.14)) * smoothstep(0.35, 0.62, c.r * 0.5 + b.g * 0.5 + 0.08);
      float second = smoothstep(0.12, 0.0, abs(fract(vOut * 0.42 - time * 0.11 + a.b * 0.25) - 0.5)) * smoothstep(3.6, 0.8, vOut) * step(0.2, vOut) * 0.16;
      seen = mix(seen, vec3(0.86, 0.89, 0.88), clamp(foam * 0.75 + second, 0.0, 1.0));
      diffuseColor.rgb = seen;
      diffuseColor.a = smoothstep(0.0, 0.1, edge) * clamp(0.39 + vOut * 0.19 + mirrored * 0.65 + foam, 0.0, 1.0);`,
  });
  const lake = new Mesh(water.build(), material);
  lake.renderOrder = 12;
  area.scene.add(lake);
  tileSurface(area, lake, 12);
  return lake;
}

// The canvas reads the picture as it is on the screen.
PICTURES.ground.colorSpace = SRGBColorSpace;
