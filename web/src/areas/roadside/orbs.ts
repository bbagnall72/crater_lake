import { BufferAttribute, BufferGeometry, Color, DoubleSide, Mesh, ShaderMaterial, Vector3 } from 'three';
import { haloes } from '../../engine/haloes';
import type { Area } from '../../engine/area';

/** The middle of the swarm of rings at a moment from 0 to 1, how wide the rings are there, and how bright everything is. */
export interface Swarm { at: Vector3; wide: number; bright: number }

const LIGHTS = 4;
/** How often each goes round the ring, and how often it dives through it, while the rings fly over. Never two alike. */
const ROUND = [1.35, -1.1, 1.6, -1.45];
const DIVES = [4, 5, 3, 4];
/** Its tail: so many pieces, over this part of the flight. */
const [PIECES, TAIL] = [48, 0.1];
const COLORS = [0x4fc3ff, 0xffb03a, 0x4dffb8, 0xff7a5c].map((c) => new Color(c));

/**
 * Four bright lights that travel with the rings: each winds around the edge of the ring in a smooth coil, in at the middle and
 * out again. Where a light is follows from the time alone, so its path has no corners and its tail lies exactly on it.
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

  const corners = LIGHTS * (PIECES + 1) * 2;
  const [place, color] = [new BufferAttribute(new Float32Array(corners * 3), 3), new BufferAttribute(new Float32Array(corners * 4), 4)];
  const side = new Float32Array(corners);
  const index: number[] = [];
  for (let i = 0; i < LIGHTS; i++) for (let k = 0; k <= PIECES; k++) {
    const c = (i * (PIECES + 1) + k) * 2;
    side.set([-1, 1], c);
    if (k < PIECES) index.push(c, c + 1, c + 2, c + 1, c + 3, c + 2);
  }
  const ribbon = new BufferGeometry().setIndex(index).setAttribute('position', place).setAttribute('color', color).setAttribute('side', new BufferAttribute(side, 1));
  const tails = new Mesh(ribbon, new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: `attribute vec4 color; attribute float side; varying vec4 vColor; varying float vSide;
      void main() { vColor = color; vSide = side; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec4 vColor; varying float vSide;
      void main() { float soft = 1.0 - vSide * vSide; gl_FragColor = vec4(mix(vColor.rgb, vec3(1.0), soft * vColor.a * 0.6), soft * vColor.a);
        #include <colorspace_fragment>
      }`,
  }));
  const heads = haloes(Array.from({ length: LIGHTS }, () => [0, -999, 0, 1]), new Color(0.95, 0.97, 1));
  const [spots, sizes] = [heads.geometry.attributes.position as BufferAttribute, heads.geometry.attributes.wide as BufferAttribute];
  for (const thing of [tails, heads]) { thing.frustumCulled = false; thing.renderOrder = 12; area.scene.add(thing); }

  const [here, next, way, toEye, across] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  return {
    show(part: number) {
      const eyes = area.game.player.head();
      const { bright, wide } = swarm(part);
      // The nearer the rings, the smaller they are: the lights shrink less, or they would vanish.
      const size = 0.5 + wide * 0.022;
      for (let i = 0; i < LIGHTS; i++) {
        at(i, part, here);
        spots.setXYZ(i, here.x, here.y, here.z);
        sizes.setX(i, size * 3.4 * bright);
        for (let k = 0; k <= PIECES; k++) {
          const age = k / PIECES;
          const then = part - age * TAIL;
          at(i, then, here);
          way.copy(at(i, then - 0.0015, next)).sub(here);
          across.crossVectors(way, toEye.copy(eyes).sub(here)).setLength(size * 0.75 * (1 - age) ** 0.7);
          const c = (i * (PIECES + 1) + k) * 2;
          place.setXYZ(c, here.x - across.x, here.y - across.y, here.z - across.z);
          place.setXYZ(c + 1, here.x + across.x, here.y + across.y, here.z + across.z);
          const seen = bright * (1 - age) ** 1.4;
          for (const n of [c, c + 1]) color.setXYZW(n, COLORS[i].r, COLORS[i].g, COLORS[i].b, seen);
        }
      }
      for (const list of [place, color, spots, sizes]) list.needsUpdate = true;
    },
    remove() { for (const thing of [tails, heads]) { thing.removeFromParent(); thing.geometry.dispose(); } },
  };
}
