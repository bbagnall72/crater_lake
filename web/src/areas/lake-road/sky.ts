import { BackSide, BufferAttribute, Color, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import { HAZE } from './layout';
import { change } from '../../engine/shaders';
import { type Paints } from './paints';
import { MOON_DIRECTION } from '../../nature/moon';
import { PICTURES } from './pictures';

const FAR = 246;
/** Dusk, from the horizon up: where the sun has gone down, which is on the left, and on the other side. */
const HEIGHTS = [0, 0.05, 0.13, 0.26, 0.5, 1];
const SUNSET = [0xf6b46c, 0xf09a68, 0xc97c7c, 0x796f98, 0x46557f, 0x26345a].map((c) => new Color(c));
const EAST = [0x857f95, 0x7e7c98, 0x6a7096, 0x56648d, 0x3b4b76, 0x26345a].map((c) => new Color(c));

/** A bright overcast sky, which clears and turns to dusk. It goes along with the player, who drives further than it is wide. */
export function addSky(area: Area, paints: Paints) {
  const ball = new SphereGeometry(FAR, 32, 40);
  const { position } = ball.attributes;
  const [colors, late] = [new Float32Array(position.count * 3), new Float32Array(position.count * 3)];
  const [low, mid, high, c, d] = [new Color(HAZE), new Color(0xdfe5e6), new Color(0xc3ced8), new Color(), new Color()];
  for (let i = 0; i < position.count; i++) {
    const [x, z] = [position.getX(i) / FAR, position.getZ(i) / FAR];
    const up = Math.max(0, position.getY(i) / FAR);
    const cloud = 0.04 * Math.sin(position.getX(i) * 0.02) * Math.sin(position.getZ(i) * 0.027 + 1);
    c.copy(low).lerp(mid, Math.min(1, up / 0.2)).lerp(high, Math.max(0, up - 0.2) / 0.8).multiplyScalar(1 + cloud);
    colors.set([c.r, c.g, c.b], i * 3);
    let k = 0;
    while (k < HEIGHTS.length - 2 && up > HEIGHTS[k + 1]) k++;
    const t = (up - HEIGHTS[k]) / (HEIGHTS[k + 1] - HEIGHTS[k]);
    // The glow is widest near the horizon, north-west.
    const glow = Math.max(0, (-x * 0.86 - z * 0.5) / Math.max(0.1, Math.hypot(x, z)));
    c.copy(EAST[k]).lerp(EAST[k + 1], t).lerp(d.copy(SUNSET[k]).lerp(SUNSET[k + 1], t), glow ** 1.6);
    late.set([c.r, c.g, c.b], i * 3);
  }
  ball.setAttribute('color', new BufferAttribute(colors, 3));
  ball.setAttribute('late', new BufferAttribute(late, 3));
  const material = new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false, dithering: true });
  const [mx, my, mz] = new Vector3(...MOON_DIRECTION).normalize().toArray();
  change(material, 'lake road sky', { dusk: paints.dusk, night: paints.night, moon: { value: PICTURES.moon } }, {
    head: 'attribute vec3 late;',
    varying: 'varying vec3 vLate; varying vec3 vSky;',
    after: 'vLate = late; vSky = position; gl_Position.z = gl_Position.w * 0.99999;',
    paintHead: 'uniform float dusk; uniform float night; uniform sampler2D moon;',
    paint: `
      vec3 sky = normalize(vSky);
      vec3 way = vec3(${mx.toFixed(6)}, ${my.toFixed(6)}, ${mz.toFixed(6)});
      vec3 right = normalize(cross(way, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(right, way);
      vec2 p = vec2(dot(sky, right), dot(sky, up)) / 0.024;
      float dist = length(p);
      float same = smoothstep(0.96, 0.99, dot(sky, way));
      vec3 face = texture2D(moon, vec2(0.5 + 0.5 * p.x, 0.5 - 0.5 * p.y)).rgb * vec3(2.6, 2.16, 1.65);
      vec3 dark = mix(vec3(0.019, 0.026, 0.055), vec3(0.005, 0.01, 0.026), clamp(sky.y * 1.65, 0.0, 1.0));
      dark += (face * smoothstep(1.0, 0.96, dist) + vec3(0.15, 0.11, 0.065) * exp(-dist * 0.61)) * same;
      dark += vec3(0.024, 0.011, 0.009) * pow(max(0.0, -sky.x), 3.0) * exp(-max(0.0, sky.y) * 23.0);
      if (sky.y > 0.01 && night > 0.25) {
        vec2 grid = sky.xz * (143.0 / (1.0 + sky.y));
        vec2 cell = floor(grid);
        vec3 hash = fract(vec3(cell.xyx) * vec3(0.1031, 0.11369, 0.13787));
        hash += dot(hash, hash.yzx + cell.yxy + 19.19);
        vec3 star = fract((hash.xxy + hash.yzz) * hash.zyx);
        vec2 point = fract(grid) - (0.18 + 0.64 * star.xy);
        float pixel = max(length(fwidth(grid)), 0.018);
        float radius = 0.024 + 0.042 * star.z;
        float pin = 1.0 - smoothstep(0.16 * radius, radius + pixel * 0.35, length(point));
        float appear = smoothstep(0.29 + star.x * 0.42, 0.51 + star.x * 0.43, night);
        float bright = pin * appear * smoothstep(0.015, 0.26, sky.y) * smoothstep(0.977, 1.0, star.z);
        dark += vec3(0.42, 0.51, 0.61) * bright * min(1.0, radius / pixel);
      }
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, vLate, dusk), dark, 1.0 - pow(clamp(1.0 - night, 0.0, 1.0), 1.65));`,
  });
  const dome = new Mesh(ball, material);
  dome.userData.roadSky = true;
  dome.renderOrder = 10; // last and behind everything, so that only what shows is drawn
  dome.onBeforeRender = (_, __, camera) => {
    dome.position.setFromMatrixPosition(camera.matrixWorld);
    dome.updateMatrixWorld();
    dome.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, dome.matrixWorld);
  };
  dome.frustumCulled = false;
  area.scene.add(dome);
  return dome;
}
