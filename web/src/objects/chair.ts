import type { Area, V3 } from '../engine/area';
import { box, WOOD } from '../engine/physics';
import { turnOf } from '../engine/shapes';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Mesh } from 'three';
import { Builder } from '../engine/build';
import { timber, furniturePaint } from './furniturePaint';

function draw() {
  const b = new Builder(timber);
  const wood = { color: 0xa7b39c, gloss: 0.12 };
  const seat = new RoundedBoxGeometry(0.41, 0.08, 0.4, 2, 0.036);
  b.add(seat, { ...wood, at: [0, 0.425, 0], scale: [1, 0.55, 1], color: 0xe0e0d5, uv: (p) => [0.25 + p.x * 1.17, 0.25 + p.z * 1.2] });
  const crest = new RoundedBoxGeometry(0.44, 0.09, 0.086, 2, 0.042);
  const p = crest.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    p.setXYZ(i, x, Math.max(-0.036, y), p.getZ(i) * 0.55 + x * x * 0.52 - y * 0.22);
  }
  crest.computeVertexNormals();
  b.add(crest, { ...wood, at: [0, 0.815, -0.238], uv: (p) => [0.75 + p.x * 1.08, 0.1 - p.y * 1.82] });
  b.box([0.054, 0.36, 0.022], [0, 0.613, -0.19], { ...wood, turn: [-13, 0, 0] });
  for (const s of [-1, 1]) {
    b.pipe(
      [
        [s * 0.142, 0.44, -0.15],
        [s * 0.18, 0.81, -0.233],
      ],
      0.015,
      { ...wood, sides: 9 },
    );
    for (const t of [-1, 1])
      b.lathe(
        [
          [0, 0],
          [0.016, 0],
          [0.018, 0.014],
          [0.02, 0.326],
          [0.021, 0.422],
        ],
        [s * 0.2, 0.004, t * 0.196],
        { ...wood, sides: 10, turn: [-t * 9.4, 0, s * 4.5] },
      );
    b.pipe(
      [
        [s * 0.19, 0.128, -0.176],
        [s * 0.19, 0.128, 0.176],
      ],
      0.01,
      wood,
    );
    b.pipe(
      [
        [-0.19, 0.128, s * 0.176],
        [0.19, 0.128, s * 0.176],
      ],
      0.01,
      wood,
    );
  }
  for (const x of [-0.097, -0.013, 0.11]) b.box([0.001, 0.001, 0.352], [x, 0.447, 0], { color: 0x92664a });
  for (let i = 0; i < b.corners; i++) {
    const [x, y, z] = b.positions.slice(i * 3, i * 3 + 3);
    if (y < 0.019 || y > 0.85 || (y > 0.432 && y < 0.443 && Math.max(Math.abs(x), Math.abs(z)) > 0.19))
      for (let k = 0; k < 3; k++) b.colors[3 * i + k] *= 1.3 + 0.9 * Math.sin(79 * x + 55 * z) ** 2;
  }
  return b.build();
}
let shape: ReturnType<typeof draw>;
export function chair() {
  return new Mesh((shape ??= draw()), furniturePaint());
}

/** The seat is the origin. Four separate feet leave the space under the chair open. */
export function addChair(area: Area, [x, y, z]: V3, turn: number) {
  const prop = area.prop({
    name: 'chair',
    tag: 'chair',
    at: [x, y + 0.426, z],
    turn: [0, turn, 0],
    box: [0.41, 0.044, 0.4],
    color: 0x4e2f26,
    material: WOOD,
    knocks: 'chair',
  }, undefined, (prop) => {
    prop.collider.setMass(2.2);
    function part(size: V3, at: V3, angles: V3, mass: number) {
      const shape = box(...size)
        .setTranslation(...at)
        .setRotation(turnOf(angles));
      const collider = area.physics.addPart(prop, shape, WOOD);
      collider.setMass(mass);
      area.physics.setSurface(collider, 'wood');
    }
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) part([0.035, 0.408, 0.035], [s * 0.184, -0.222, t * 0.162], [-t * 9.4, 0, s * 4.5], 0.4);
      part([0.032, 0.35, 0.032], [s * 0.161, 0.185, -0.19], [-13, 0, -s * 6], 0.15);
    }
    part([0.055, 0.35, 0.022], [0, 0.185, -0.19], [-13, 0, 0], 0.3);
    part([0.44, 0.079, 0.044], [0, 0.389, -0.227], [-12, 0, 0], 0.6);
  });
  const seat = prop.mesh as Mesh,
    model = chair();
  model.position.y = -0.425;
  seat.material = Object.assign(furniturePaint(), { visible: false });
  seat.add(model);
  return model;
}
