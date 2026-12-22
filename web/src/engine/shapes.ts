import {
  BoxGeometry, BufferGeometry, CylinderGeometry, Euler, MeshLambertMaterial, Quaternion, SphereGeometry, type ColorRepresentation,
} from 'three';
import { ball, box, cylinder } from './physics';

/** A position or size in metres, or degrees about x, y and z. y is up, north is -z, east is +x. */
export type V3 = [number, number, number];

/** Exactly one of box, cylinder and ball says which shape it is. */
export interface Shape {
  /** Width, height, depth. */
  box?: V3;
  /** Radius, height. */
  cylinder?: [number, number];
  /** Radius. */
  ball?: number;
}

export const turnOf = (turn: V3 = [0, 0, 0]) => new Quaternion().setFromEuler(new Euler(...(turn.map((d) => (d * Math.PI) / 180) as V3), 'YXZ'));

export function solidShape({ box: size, cylinder: tube, ball: radius }: Shape) {
  if (size) return box(...size);
  if (tube) return cylinder(...tube);
  if (radius) return ball(radius);
  throw new Error('A shape needs a box, a cylinder or a ball');
}

/** Shares equal shapes and colours between objects of one area, which saves the headset a lot of work. */
export class ShapeStore {
  private geometries = new Map<string, BufferGeometry>();
  private materials = new Map<string, MeshLambertMaterial>();

  geometry(shape: Shape): BufferGeometry {
    const { box: size, cylinder: tube, ball: radius } = shape;
    const key = JSON.stringify([size, tube, radius]);
    let geometry = this.geometries.get(key);
    if (!geometry) {
      if (size) geometry = new BoxGeometry(...size);
      else if (tube) geometry = new CylinderGeometry(tube[0], tube[0], tube[1], 16);
      else geometry = new SphereGeometry(radius, 20, 14);
      this.geometries.set(key, geometry);
    }
    return geometry;
  }

  material(color: ColorRepresentation, glow = 0): MeshLambertMaterial {
    const key = `${color} ${glow}`;
    let material = this.materials.get(key);
    if (!material) {
      material = new MeshLambertMaterial({ color, emissive: color, emissiveIntensity: glow });
      this.materials.set(key, material);
    }
    return material;
  }
}
