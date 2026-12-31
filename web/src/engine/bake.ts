import { Color, Matrix4, Vector3 } from 'three';
import { turnOf, type V3 } from './shapes';

/** Something that keeps light away: a box, turned any way. Half its size, and the twelve numbers that lead into it. */
interface Blocker {
  half: [number, number, number];
  m: number[];
}

/** Directions spread evenly over a sphere. */
const COUNT = 36;
const ALL = Array.from({ length: COUNT }, (_, i) => {
  const y = 1 - (2 * i + 1) / COUNT;
  const a = i * 2.39996;
  const r = Math.sqrt(1 - y * y);
  return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

export interface Weather { sun: Color; sky: Color; ground: Color }

/**
 * Works out light and shadow once, while an area is being built, for things that do not move. Costs nothing afterwards.
 * Light 1 is what a level surface in the open gets.
 */
export class Baker {
  private blockers: Blocker[] = [];
  private sun: Vector3;
  private readonly from = new Vector3();

  constructor(sun: V3, private look: Weather) {
    this.sun = new Vector3(...sun).normalize();
  }

  block(size: V3, at: V3, turn?: V3) {
    const e = new Matrix4().compose(new Vector3(...at), turnOf(turn), new Vector3(1, 1, 1)).invert().elements;
    this.blockers.push({ half: [size[0] / 2, size[1] / 2, size[2] / 2], m: [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]] });
    return this;
  }

  private blocked(from: Vector3, way: Vector3, reach: number) {
    for (const { half, m } of this.blockers) {
      let near = 1e-3;
      let far = reach;
      for (let i = 0; i < 3 && near < far; i++) {
        const j = i * 4;
        const w = m[j] * way.x + m[j + 1] * way.y + m[j + 2] * way.z || 1e-9;
        const p = m[j] * from.x + m[j + 1] * from.y + m[j + 2] * from.z + m[j + 3];
        const a = (-half[i] - p) / w;
        const b = (half[i] - p) / w;
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
      }
      if (near < far) return true;
    }
    return false;
  }

  /** 0 to 1: how much of the sky and the ground around can be seen from here. */
  open = (at: Vector3, normal: Vector3, reach = 2): number => {
    const from = this.from.copy(at).addScaledVector(normal, 0.012);
    let [seen, all] = [0, 0];
    for (const way of ALL) {
      const weight = way.dot(normal);
      if (weight <= 0.05) continue;
      all += weight;
      if (!this.blocked(from, way, reach)) seen += weight;
    }
    return seen / all;
  };

  /** The light on a surface here. */
  light = (at: Vector3, normal: Vector3): Color => {
    const from = this.from.copy(at).addScaledVector(normal, 0.012);
    const out = new Color(0, 0, 0);
    let all = 0;
    for (const way of ALL) {
      const weight = way.dot(normal);
      if (weight <= 0.05) continue;
      all += weight;
      if (this.blocked(from, way, 6)) continue;
      const { sky, ground } = this.look;
      const c = way.y > 0 ? sky : ground;
      out.r += c.r * weight;
      out.g += c.g * weight;
      out.b += c.b * weight;
    }
    out.multiplyScalar(1 / all);
    const facing = normal.dot(this.sun);
    if (facing > 0 && !this.blocked(from, this.sun, 60)) {
      out.r += this.look.sun.r * facing;
      out.g += this.look.sun.g * facing;
      out.b += this.look.sun.b * facing;
    }
    return out;
  };
}
