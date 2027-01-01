import { Mesh, type MeshBasicMaterial, type Texture } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { edgeAt, LAYOUT, WHEAT_LEFT, WHEAT_RIGHT } from './layout';
import { PICTURES } from './pictures';

/** How high the wheat stands. Its top is one closed surface; plants.ts puts stalks along the edge. */
export const WHEAT = 0.68;
export const END = 256;
const RAISED = -0.012; // the engine's floor is at 0; the picture lies just under the feet

/** The land goes up gently a long way from the road, so that the fields are seen above each other. */
export function rise(x: number, z: number) {
  const right = Math.max(0, x - 30) / 170;
  const left = Math.max(0, -x - 40) / 190;
  const roll = 0.75 + 0.35 * Math.sin(z * 0.021 + x * 0.008) + 0.2 * Math.sin(z * 0.047 + 1.3);
  return (9.5 * right ** 1.35 + 7 * left ** 1.4) * roll;
}

/** Stones and straw over a picture of the ground from above: loose stones where it is grey, grit where it is brown, straw where it is golden. */
export function withDetail(material: MeshBasicMaterial, detail: Texture) {
  material.onBeforeCompile = (shader) => {
    // Only the near field meets the foundation and the porch.
    if (material.map === PICTURES.near) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', `
        vec2 edge = max(abs(vPlace - vec2(12.2, -6.45)) - vec2(3.6, 3.75), 0.0);
        reflectedLight.indirectDiffuse *= mix(0.26, 1.0, smoothstep(0.0, 0.58, dot(edge, edge)));`);
    }
    shader.uniforms.detail = { value: detail };
    shader.vertexShader = `varying vec2 vPlace;\n${shader.vertexShader}`
      .replace('#include <project_vertex>', '#include <project_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.0)).xz;');
    shader.fragmentShader = `uniform sampler2D detail; varying vec2 vPlace;\n${shader.fragmentShader}`
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 fine = texture2D(detail, vPlace * 0.52).rgb;
        float grit = texture2D(detail, vec2(vPlace.y - vPlace.x * 0.4, vPlace.x + vPlace.y * 0.4) * 1.37).r;
        vec3 broad = texture2D(detail, vPlace.yx * 0.147 + 0.37).rgb;
        float most = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        float least = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
        float strong = (most - least) / (most + 0.001);
        float bare = smoothstep(0.72, 0.6, strong);
        float loose = smoothstep(0.52, 0.38, strong); // between the wheel tracks
        float straw = (fine.g + broad.g - 1.0) * 1.1;
        float stones = (grit - 0.5) * 0.75 + (fine.r - 0.5) * mix(0.45, 2.1, loose);
        diffuseColor.rgb *= 1.0 + mix(straw, stones, bare) + (broad.b - 0.5) * 0.1;`);
  };
  material.customProgramCacheKey = () => material.map === PICTURES.near ? 'ground-near' : 'ground';
  return material;
}

export function addGround(area: Area, daylight: Daylight) {
  const add = (builder: Builder, map: Texture, order: number, name: string) => {
    const mesh = new Mesh(builder.build(), withDetail(daylight.paint({ map }), PICTURES.detail));
    mesh.name = name;
    mesh.renderOrder = order;
    area.scene.add(mesh);
  };
  const flat = (x0: number, z0: number, x1: number, z1: number, y = RAISED): [V3, V3, V3, V3] => [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]];
  const on = ([x0, z0, wide, deep]: number[]) => (at: { x: number; z: number }): [number, number] => [(at.x - x0) / wide, (at.z - z0) / deep];

  const [nx, nz, size] = LAYOUT.near;
  add(new Builder(on([nx, nz, size, size])).quad(flat(nx, nz, nx + size, nz + size)), PICTURES.near, 3, 'roadside_ground_near');

  const [sx, , wide, deep] = LAYOUT.strip;
  const strip = new Builder(on([sx, -END, wide, deep]));
  strip.quad(flat(sx, -END, sx + wide, nz), { cells: [1, 8] }).quad(flat(sx, nz + size, sx + wide, END), { cells: [1, 8] });
  add(strip, PICTURES.strip, 3, 'roadside_ground_strip');

  const [fx, fz, all] = LAYOUT.far;
  const far = new Builder(on([fx, fz, all, all]));
  far.quad(flat(sx + wide, nz + size, sx + wide + 14, END));
  // The top of the wheat, in strips that get wider away from the edge, and its side.
  const rows = [-END, -200, -150, -110, -80, -60, -45, -34, -28, -24, -21, -19, -17.5, -16.4, -15.6, -15, -14.4, -13.6, -12, -9, -5, 0, 6, 12, 20, 30, 45, 70, 110, 160, END];
  const steps = [0, 0.004, 0.012, 0.03, 0.07, 0.14, 0.25, 0.4, 0.6, 0.8, 1];
  for (const [line, side] of [[WHEAT_RIGHT, 1], [WHEAT_LEFT, -1]] as const) {
    const along = (t: number) => { const i = Math.min(rows.length - 2, Math.floor(t * (rows.length - 1))); return rows[i] + (rows[i + 1] - rows[i]) * (t * (rows.length - 1) - i); };
    const out = (t: number) => { const i = Math.min(steps.length - 2, Math.floor(t * (steps.length - 1))); return steps[i] + (steps[i + 1] - steps[i]) * (t * (steps.length - 1) - i); };
    const top = (u: number, v: number): V3 => {
      const z = along(side > 0 ? 1 - v : v);
      const from = edgeAt(line, z);
      const x = from + (side * END - from) * out(u);
      return [x, WHEAT + rise(x, z), z];
    };
    far.surface(steps.length - 1, rows.length - 1, top);
    far.surface(rows.length - 1, 1, (u, v) => {
      const z = along(side > 0 ? u : 1 - u);
      return [edgeAt(line, z), -0.05 + v * (WHEAT + 0.05), z];
    }, { tintAt: (_, v) => 0.3 + 0.5 * v });
  }
  add(far, PICTURES.far, 2, 'roadside_ground_far');

  // Nobody can walk or throw anything through the wheat. index.ts closes the road.
  for (const [line, side] of [[WHEAT_RIGHT, 1], [WHEAT_LEFT, -1]] as const) {
    const near = [-62, ...line.map((p) => p[1]).filter((z) => z > -62 && z < 42), 42];
    near.slice(1).forEach((z, i) => {
      const [a, b] = [near[i], z];
      if (b - a < 0.01) return;
      const [xa, xb] = [edgeAt(line, a), edgeAt(line, b)];
      const long = Math.hypot(xb - xa, b - a);
      area.edge({ box: [1, 8, long + 0.4], at: [(xa + xb) / 2 + side * 0.75, 4, (a + b) / 2], turn: [0, (Math.atan2(xb - xa, b - a) * 180) / Math.PI, 0] });
    });
  }
}
