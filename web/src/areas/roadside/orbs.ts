import { Color, Vector3, type BufferAttribute } from 'three';
import { haloes } from '../../engine/haloes';
import type { Area } from '../../engine/area';

/** The middle of the swarm of rings at a moment from 0 to 1, how wide the rings are there, and how bright everything is. */
export interface Swarm { at: Vector3; wide: number; bright: number }

const LIGHTS = 4;
/** How often each goes round the ring, and how often it dives through it, while the rings fly over. Never two alike. */
const ROUND = [1.35, -1.1, 1.6, -1.45];
const DIVES = [4, 5, 3, 4];

/**
 * Four bright lights that travel with the rings: each winds around the edge of the ring in a smooth coil, in at the middle and
 * out again. Where a light is follows from the time alone, so its path has no corners.
 */
export function addOrbs(area: Area, swarm: (part: number) => Swarm) {
  const at = (i: number, part: number, out: Vector3) => {
    const { at: middle, wide } = swarm(part);
    const round = Math.PI * 2 * (i / LIGHTS + ROUND[i] * part);
    const dive = Math.PI * 2 * (DIVES[i] * part + i * 0.31);
    const coil = wide * (0.26 + 0.05 * Math.sin(part * 9 + i * 2));
    const far = wide * 0.93 + coil * Math.cos(dive);
    return out.set(Math.cos(round) * far, coil * Math.sin(dive) * 0.8, Math.sin(round) * far).add(middle);
  };

  const heads = haloes(Array.from({ length: LIGHTS }, () => [0, -999, 0, 1]), new Color(0.95, 0.97, 1));
  const [spots, sizes] = [heads.geometry.attributes.position as BufferAttribute, heads.geometry.attributes.wide as BufferAttribute];
  heads.frustumCulled = false;
  heads.renderOrder = 12;
  area.scene.add(heads);

  const here = new Vector3();
  return {
    show(part: number) {
      const { bright, wide } = swarm(part);
      // The nearer the rings, the smaller they are: the lights shrink less, or they would vanish.
      const size = 0.5 + wide * 0.022;
      for (let i = 0; i < LIGHTS; i++) {
        at(i, part, here);
        spots.setXYZ(i, here.x, here.y, here.z);
        sizes.setX(i, size * 3.4 * bright);
      }
      spots.needsUpdate = sizes.needsUpdate = true;
    },
    remove() { heads.removeFromParent(); heads.geometry.dispose(); },
  };
}
