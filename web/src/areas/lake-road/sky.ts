import { BackSide, BufferAttribute, Color, Mesh, SphereGeometry } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { HAZE } from './layout';

const FAR = 246;

/** A bright overcast sky. It goes along with the player, who drives further than it is wide. */
export function addSky(area: Area, daylight: Daylight) {
  const ball = new SphereGeometry(FAR, 24, 24);
  const { position } = ball.attributes;
  const colors = new Float32Array(position.count * 3);
  const [low, mid, high, c] = [new Color(HAZE), new Color(0xdfe5e6), new Color(0xc3ced8), new Color()];
  for (let i = 0; i < position.count; i++) {
    const up = Math.max(0, position.getY(i) / FAR);
    const cloud = 0.04 * Math.sin(position.getX(i) * 0.02) * Math.sin(position.getZ(i) * 0.027 + 1);
    c.copy(low).lerp(mid, Math.min(1, up / 0.2)).lerp(high, Math.max(0, up - 0.2) / 0.8).multiplyScalar(1 + cloud);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  ball.setAttribute('color', new BufferAttribute(colors, 3));
  const dome = new Mesh(ball, daylight.paint({ side: BackSide, fog: false, depthWrite: false, dithering: true }));
  dome.renderOrder = 10; // last, so that only what shows is drawn
  dome.onBeforeRender = (_, __, camera) => {
    dome.position.setFromMatrixPosition(camera.matrixWorld);
    dome.updateMatrixWorld();
    dome.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, dome.matrixWorld);
  };
  dome.frustumCulled = false;
  area.scene.add(dome);
}
