import { BackSide, BufferAttribute, Color, Mesh, MeshBasicMaterial, SphereGeometry } from 'three';
import type { Area } from '../../engine/area';
import { HAZE } from './layout';
import { change } from '../../engine/shaders';
import { type Paints } from './paints';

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
  change(material, 'sky', { dusk: paints.dusk }, { head: 'attribute vec3 late;', varying: 'varying vec3 vLate;', after: 'vLate = late; gl_Position.z = gl_Position.w * 0.99999;', paintHead: 'uniform float dusk;', paint: 'diffuseColor.rgb = mix(diffuseColor.rgb, vLate, dusk);' });
  const dome = new Mesh(ball, material);
  dome.renderOrder = 10; // last and behind everything, so that only what shows is drawn
  dome.onBeforeRender = (_, __, camera) => {
    dome.position.setFromMatrixPosition(camera.matrixWorld);
    dome.updateMatrixWorld();
    dome.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, dome.matrixWorld);
  };
  dome.frustumCulled = false;
  area.scene.add(dome);
}
