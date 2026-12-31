import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Matrix3, Matrix4, SphereGeometry,
  Vector2, Vector3, type ColorRepresentation,
} from 'three';
import { turnOf, type V3 } from './shapes';

/** Where a point of a shape is on the picture. `face` is the direction the surface looks in, before the shape was turned. */
export type Uv = (at: Vector3, face: Vector3) => [number, number];

export interface Piece {
  color?: ColorRepresentation;
  at?: V3;
  /** Degrees about x, y and z. */
  turn?: V3;
  scale?: V3;
  uv?: Uv;
  /** 0 to 1: how much it mirrors the sky. Only for materials that know about it. */
  gloss?: number;
}

const color = new Color();
const [P, N, Q, S] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
const NOWHERE: Uv = () => [0, 0];

/**
 * Puts many shapes together into one geometry, so that the headset draws them in one go. The colour, and the light that has
 * been worked out beforehand (`shade`), are stored in every corner.
 */
export class Builder {
  positions: number[] = [];
  normals: number[] = [];
  uvs: number[] = [];
  colors: number[] = [];
  gloss: number[] = [];
  indices: number[] = [];

  /** Used for pieces that do not have their own. */
  constructor(private uv: Uv = NOWHERE) {}

  get corners() { return this.positions.length / 3; }

  add(geometry: BufferGeometry, { color: tint = 0xffffff, at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1], uv = this.uv, gloss = 0 }: Piece = {}) {
    const place = new Matrix4().compose(new Vector3(...at), turnOf(turn), new Vector3(...scale));
    const turned = new Matrix3().getNormalMatrix(place);
    const { position, normal } = geometry.attributes;
    const first = this.corners;
    const size = new Vector3(...scale);
    color.set(tint);
    for (let i = 0; i < position.count; i++) {
      P.fromBufferAttribute(position, i);
      N.fromBufferAttribute(normal, i);
      this.uvs.push(...uv(Q.copy(P).multiply(size), N));
      P.applyMatrix4(place);
      N.applyMatrix3(turned).normalize();
      this.positions.push(P.x, P.y, P.z);
      this.normals.push(N.x, N.y, N.z);
      this.colors.push(color.r, color.g, color.b);
      this.gloss.push(gloss);
    }
    if (geometry.index) for (const i of geometry.index.array) this.indices.push(first + i);
    else for (let i = 0; i < position.count; i++) this.indices.push(first + i);
    geometry.dispose();
    return this;
  }

  /** Adds everything another builder has made. */
  join(other: Builder, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], mirrored = false, scale: V3 = [1, 1, 1]) {
    const way = turnOf(turn);
    const first = this.corners;
    const side = mirrored ? -1 : 1;
    const size = new Vector3(...scale), normalScale = new Vector3(1 / size.x, 1 / size.y, 1 / size.z);
    for (let i = 0; i < other.corners; i++) {
      P.fromArray(other.positions, i * 3).multiply(size).applyQuaternion(way);
      N.fromArray(other.normals, i * 3);
      if (size.x !== size.y || size.y !== size.z) N.multiply(normalScale).normalize();
      N.applyQuaternion(way);
      this.positions.push(P.x * side + at[0], P.y + at[1], P.z + at[2]);
      this.normals.push(N.x * side, N.y, N.z);
    }
    for (const key of ['uvs', 'colors', 'gloss'] as const) for (const n of other[key]) this[key].push(n);
    for (let i = 0; i < other.indices.length; i += 3) {
      const a = other.indices[i], b = other.indices[i + 1], c = other.indices[i + 2];
      this.indices.push(first + a, first + (mirrored ? c : b), first + (mirrored ? b : c));
    }
    return this;
  }

  box(size: V3, at: V3, piece: Piece = {}) { return this.add(new BoxGeometry(...size), { ...piece, at }); }
  rod(radius: number, height: number, at: V3, piece: Piece & { sides?: number; top?: number } = {}) {
    return this.add(new CylinderGeometry(piece.top ?? radius, radius, height, piece.sides ?? 12), { ...piece, at });
  }
  ball(radius: number, at: V3, piece: Piece & { sides?: number } = {}) {
    const sides = piece.sides ?? 10;
    return this.add(new SphereGeometry(radius, sides, Math.max(4, Math.round(sides * 0.7))), { ...piece, at });
  }
  /** Turned on a lathe: [distance from the middle, height] from bottom to top. */
  lathe(outline: [number, number][], at: V3, piece: Piece & { sides?: number } = {}) {
    return this.add(new LatheGeometry(outline.map((p) => new Vector2(...p)), piece.sides ?? 16), { ...piece, at });
  }

  /** A hose, wire or bent pipe through these points. */
  pipe(points: V3[], radius: number, { sides = 5, ...piece }: Piece & { sides?: number } = {}) {
    const p = points.map((q) => new Vector3(...q));
    // Each ring is turned as little as possible from the one before, so that the pipe is not wrung out where it bends.
    const rings: [Vector3, Vector3][] = [];
    p.forEach((_, i) => {
      const along = p[Math.min(i + 1, p.length - 1)].clone().sub(p[Math.max(i - 1, 0)]).normalize();
      const side = i ? rings[i - 1][0].clone() : new Vector3(0, 1, 0).cross(along);
      if (side.addScaledVector(along, -side.dot(along)).lengthSq() < 1e-4) side.set(1, 0, 0).addScaledVector(along, -along.x);
      side.normalize();
      rings.push([side, along.clone().cross(side)]);
    });
    const ring = (i: number, v: number) => {
      const [side, up] = rings[i];
      const a = v * Math.PI * 2;
      return p[i].clone().addScaledVector(side, Math.cos(a) * radius).addScaledVector(up, -Math.sin(a) * radius);
    };
    // Between the rings too, because the light needs the slope there.
    return this.surface(points.length - 1, sides, (u, v) => {
      const at = u * (points.length - 1);
      const i = Math.max(0, Math.min(points.length - 2, Math.floor(at + 1e-6)));
      return ring(i, v).lerp(ring(i + 1, v), at - i).toArray();
    }, piece);
  }

  /**
   * A curved sheet. `point` gives the place for u and v from 0 to 1; seen from outside, u goes right and v goes up. `uvAt`
   * gives the place on the picture from the same u and v, and `tint` can colour each corner.
   */
  surface(across: number, up: number, point: (u: number, v: number) => V3, { color: tint = 0xffffff, gloss = 0, uvAt, uv = this.uv, tintAt }: Pick<Piece, 'color' | 'gloss' | 'uv'> & {
    uvAt?: (u: number, v: number) => [number, number]; tintAt?: (u: number, v: number) => number;
  } = {}) {
    const first = this.corners;
    const E = 1e-3;
    color.set(tint);
    for (let j = 0; j <= up; j++) {
      for (let i = 0; i <= across; i++) {
        const [u, v] = [i / across, j / up];
        const at = new Vector3(...point(u, v));
        // Two differences toward the inside, so that a sheet can have sharp ends.
        const du = u < 0.5 ? E : -E;
        const dv = v < 0.5 ? E : -E;
        P.set(...point(u + du, v)).sub(at).multiplyScalar(Math.sign(du));
        Q.set(...point(u, v + dv)).sub(at).multiplyScalar(Math.sign(dv));
        // Where a whole edge comes together in one point, the slope just inside it counts.
        if (P.lengthSq() < 1e-16) P.set(...point(u + du, v + dv)).sub(S.set(...point(u, v + dv))).multiplyScalar(Math.sign(du));
        if (Q.lengthSq() < 1e-16) Q.set(...point(u + du, v + dv)).sub(S.set(...point(u + du, v))).multiplyScalar(Math.sign(dv));
        N.crossVectors(P, Q).normalize();
        this.positions.push(at.x, at.y, at.z);
        this.normals.push(N.x, N.y, N.z);
        this.uvs.push(...(uvAt?.(u, v) ?? uv(at, N)));
        const part = tintAt?.(u, v) ?? 1;
        this.colors.push(color.r * part, color.g * part, color.b * part);
        this.gloss.push(gloss);
      }
    }
    const row = across + 1;
    for (let j = 0; j < up; j++) {
      for (let i = 0; i < across; i++) {
        const a = first + j * row + i;
        this.indices.push(a, a + 1, a + row + 1, a, a + row + 1, a + row);
      }
    }
    return this;
  }

  /** A flat four-cornered piece: bottom left, bottom right, top right, top left, as seen from outside. */
  quad(corners: [V3, V3, V3, V3], piece: Pick<Piece, 'color' | 'gloss' | 'uv'> & { uvAt?: (u: number, v: number) => [number, number]; tintAt?: (u: number, v: number) => number; cells?: [number, number] } = {}) {
    const [a, b, c, d] = corners.map((p) => new Vector3(...p));
    return this.surface(piece.cells?.[0] ?? 1, piece.cells?.[1] ?? 1, (u, v) => a.clone().lerp(b, u).lerp(d.clone().lerp(c, u), v).toArray(), piece);
  }

  /** Lays a picture over everything from `from` on, by where each corner has ended up. For things drawn after a photograph. */
  project(place: Uv, from = 0) {
    for (let i = from; i < this.corners; i++) {
      [this.uvs[i * 2], this.uvs[i * 2 + 1]] = place(P.fromArray(this.positions, i * 3), N.fromArray(this.normals, i * 3));
    }
    return this;
  }

  /** Works the light out for every corner from `from` on, and mixes it into the colours. */
  shade(light: (at: Vector3, normal: Vector3) => Color | number, from = 0, to = this.corners) {
    for (let i = from; i < to; i++) {
      const l = light(P.fromArray(this.positions, i * 3), N.fromArray(this.normals, i * 3));
      const [r, g, b] = typeof l === 'number' ? [l, l, l] : [l.r, l.g, l.b];
      this.colors[i * 3] *= r;
      this.colors[i * 3 + 1] *= g;
      this.colors[i * 3 + 2] *= b;
    }
    return this;
  }

  build(): BufferGeometry { return drawingGeometry(this); }
}

export interface Drawing {
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  uvs: ArrayLike<number>;
  colors: ArrayLike<number>;
  gloss: number[] | Float64Array;
  indices: ArrayLike<number>;
}

export function drawingGeometry(drawing: Drawing) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(drawing.positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(drawing.normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(drawing.uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(drawing.colors, 3));
  if (drawing.gloss.some((g) => g)) geometry.setAttribute('gloss', new Float32BufferAttribute(drawing.gloss, 1));
  const Index = drawing.positions.length / 3 > 65535 ? Uint32Array : Uint16Array;
  geometry.setIndex(new BufferAttribute(new Index(drawing.indices), 1));
  return geometry;
}
