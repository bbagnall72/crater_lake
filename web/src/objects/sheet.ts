import { ExtrudeGeometry, Matrix4, Path, Shape, Vector2, type BufferGeometry, type MeshLambertMaterial, type Vector3 } from 'three';
import objects from '../art/objects.json';
import sheet from '../art/objects.webp?url';
import { loadPictures } from '../engine/art';
import { Builder, type Uv } from '../engine/build';
import { litPaint } from '../engine/paint';
import type { V3 } from '../engine/shapes';

/** The reference pictures of all small objects on one sheet. tools/art/objects.py makes it. */
export const { sheet: OBJECTS } = await loadPictures({ sheet });

export type View = keyof typeof objects.cuts;
const cuts = objects.cuts as unknown as Record<View, [number, number, number, number]>;
const inside = (n: number) => Math.max(0.006, Math.min(0.994, n));

/** A place on one of the pictures: u goes right and v goes down, both from 0 to 1. */
export const spot = (view: View, u: number, v: number): [number, number] => {
  const [x, y, w, h] = cuts[view];
  return [x + w * inside(u), y + h * inside(v)];
};

/** Lays a picture on like a slide projector: `u` and `v` say where on the picture a point of the object is. */
export const slide = (view: View, u: (p: Vector3) => number, v: (p: Vector3) => number): Uv => (p) => spot(view, u(p), v(p));

/** Picks one of three pictures by the way a surface looks: to the side (x), up or down (y), or to the front or back (z). */
export const threeWays = (x: Uv, y: Uv, z: Uv): Uv => (p, n) => {
  const [a, b, c] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  return (a >= b && a >= c ? x : b >= c ? y : z)(p, n);
};

/** A part of a picture: left, top, right and bottom, from 0 to 1. */
export type Part = [view: View, left: number, top: number, right: number, bottom: number];
/** Lays parts of pictures on the sides of a box: `x` is both ends, `y` top and bottom, `z` front and back. */
export const faces = ([w, h, d]: V3, { x, y, z }: { x: Part; y: Part; z: Part }): Uv => (p, n) => {
  const [a, b, c] = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
  const [[view, left, top, right, bottom], u, v] = a >= b && a >= c ? [x, 0.5 - (p.z / d) * Math.sign(n.x), 0.5 - p.y / h] as const : b >= c ? [y, 0.5 + p.x / w, 0.5 + p.z / d] as const : [z, 0.5 + (p.x / w) * Math.sign(n.z), 0.5 - p.y / h] as const;
  return spot(view, left + (right - left) * u, top + (bottom - top) * v);
};

const fold = (a: number) => Math.abs((((a % 2) + 2) % 2) - 1);
/** Only the colour shows. */
export const PLAIN: Uv = () => spot('plain', 0.5, 0.5);
/** Cast or painted metal, 12 cm for the whole patch. */
export const ROUGH: Uv = (p, n) => (Math.abs(n.y) > 0.6 ? spot('rough', fold(p.x / 0.12), fold(p.z / 0.12)) : spot('rough', fold((p.x + p.z) / 0.12), fold(p.y / 0.12)));
/** Wood, with the grain along x, y or z. */
export const grain = (axis: 'x' | 'y' | 'z'): Uv => (p) => spot('grain', fold(p[axis] / 0.3), fold((p.x + p.y + p.z - p[axis]) / 0.08));

/** A drawing whose pieces are plain metal until told otherwise. */
export const draw = () => new Builder(ROUGH);
/** For everything on the sheet that lamps and the flashlight have to reach. */
export const objectPaint = (gloss = 0.7): MeshLambertMaterial => litPaint(OBJECTS, gloss);

/**
 * A plate with the edge that was traced from a picture. `long` and `high` are the size of the whole picture in metres and
 * `middle` the place on the picture that comes to lie at 0. x goes right on the picture, y up, and z comes out of it.
 */
export function plate(view: keyof typeof objects.outlines, [long, high]: [number, number], [mu, mv]: [number, number], thick: number, bevel: number, holes: [number, number, number][] = []): BufferGeometry {
  const at = (u: number, v: number) => new Vector2((u - mu) * long, (mv - v) * high);
  const shape = new Shape(objects.outlines[view].map(([u, v]) => at(u, v)));
  for (const [u, v, radius] of holes) {
    const { x, y } = at(u, v);
    shape.holes.push(new Path().absarc(x, y, radius, 0, Math.PI * 2, true));
  }
  return extrude(shape, thick, bevel);
}

export function extrude(shape: Shape, thick: number, bevel: number): BufferGeometry {
  const depth = thick - bevel * 2;
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -depth / 2);
}

/** Turns a drawing so that its x, y and z come to lie along these directions. */
export const along = (geometry: BufferGeometry, x: Vector3, y: Vector3, z: Vector3) => geometry.applyMatrix4(new Matrix4().makeBasis(x, y, z));
