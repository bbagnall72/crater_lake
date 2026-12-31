import { type BufferAttribute, type BufferGeometry, DoubleSide, type InterleavedBufferAttribute, type Material, Matrix4, type Mesh, Ray, Vector3 } from 'three';

/** Triangles that are looked at together. They are neighbours, because every drawing is put together piece by piece. */
const TOGETHER = 48;
type Places = BufferAttribute | InterleavedBufferAttribute;

/** The box around every few triangles, as six numbers. `restless` drawings change all the time and are not worth it. */
interface Boxes { places: Places; version: number; bounds: Float32Array; restless: boolean }
const known = new WeakMap<BufferGeometry, Boxes>();

const [toOwn, ray, end, hit] = [new Matrix4(), new Ray(), new Vector3(), new Vector3()];
const corners = [new Vector3(), new Vector3(), new Vector3()];

function boxesOf(geometry: BufferGeometry): Boxes {
  const places = geometry.attributes.position as Places;
  const version = (places as BufferAttribute).version ?? 0;
  const old = known.get(geometry);
  if (old && old.places === places && (old.restless || old.version === version)) return old;
  const count = (geometry.index ?? places).count;
  const bounds = new Float32Array(Math.ceil(count / 3 / TOGETHER) * 6);
  const index = geometry.index;
  const stride = TOGETHER * 3;
  for (let first = 0, at = 0; first < count; first += stride, at += 6) {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    const end = Math.min(first + stride, count);
    for (let i = first; i < end; i++) {
      const v = index ? index.getX(i) : i;
      const x = places.getX(v), y = places.getY(v), z = places.getZ(v);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
    }
    bounds[at] = minX; bounds[at + 1] = minY; bounds[at + 2] = minZ;
    bounds[at + 3] = maxX; bounds[at + 4] = maxY; bounds[at + 5] = maxZ;
  }
  const made = { places, version, bounds, restless: !!old && old.places === places };
  known.set(geometry, made);
  return made;
}

/**
 * How far along the ray a drawing is hit first, or null. three.js can tell that too, but it tries every triangle of a drawing,
 * and one look through a furnished room took a tenth of all the work of a frame.
 */
export function distanceTo(mesh: Mesh, from: Ray, most: number): number | null {
  const { geometry } = mesh;
  const { places, bounds, restless } = boxesOf(geometry);
  if (restless) return null;
  toOwn.copy(mesh.matrixWorld).invert();
  ray.origin.copy(from.origin).applyMatrix4(toOwn);
  end.copy(from.direction).multiplyScalar(most).add(from.origin).applyMatrix4(toOwn);
  const { origin: o } = ray;
  const [dx, dy, dz] = [end.x - o.x, end.y - o.y, end.z - o.z]; // the whole way, so 1 is `most`
  ray.direction.set(dx, dy, dz);
  const length = ray.direction.length();
  ray.direction.divideScalar(length);
  const oneSided = (mesh.material as Material).side !== DoubleSide;
  const count = (geometry.index ?? places).count;
  let best = 1;
  for (let at = 0; at < bounds.length; at += 6) {
    const [ax, bx] = [(bounds[at] - o.x) / dx, (bounds[at + 3] - o.x) / dx];
    const [ay, by] = [(bounds[at + 1] - o.y) / dy, (bounds[at + 4] - o.y) / dy];
    const [az, bz] = [(bounds[at + 2] - o.z) / dz, (bounds[at + 5] - o.z) / dz];
    const enter = Math.max(0, Math.min(ax, bx), Math.min(ay, by), Math.min(az, bz));
    const leave = Math.min(best, Math.max(ax, bx), Math.max(ay, by), Math.max(az, bz));
    if (enter > leave) continue;
    const first = (at / 6) * TOGETHER * 3;
    for (let i = first; i < Math.min(count, first + TOGETHER * 3); i += 3) {
      for (let k = 0; k < 3; k++) corners[k].fromBufferAttribute(places, geometry.index ? geometry.index.getX(i + k) : i + k);
      if (!ray.intersectTriangle(corners[0], corners[1], corners[2], oneSided, hit)) continue;
      best = Math.min(best, hit.distanceTo(o) / length);
    }
  }
  return best < 1 ? best * most : null;
}
