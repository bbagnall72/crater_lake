import { Box3, type BufferAttribute, type BufferGeometry, DoubleSide, type InterleavedBufferAttribute, type Material, Matrix4, type Mesh, Ray, Vector3 } from 'three';

const LEAF = 8;
type Places = BufferAttribute | InterleavedBufferAttribute;
interface Branch { box: Box3; first: number; end: number; left?: Branch; right?: Branch }
interface Chunks {
  places: Places;
  index: BufferAttribute | null;
  version: number;
  indexVersion: number | undefined;
  root: Branch | null;
  triangles: Uint32Array;
  restless: boolean;
}
const known = new WeakMap<BufferGeometry, Chunks>();

const [toOwn, ray, end, hit] = [new Matrix4(), new Ray(), new Vector3(), new Vector3()];
const corners = [new Vector3(), new Vector3(), new Vector3()];

function chunksOf(geometry: BufferGeometry): Chunks {
  const places = geometry.attributes.position as Places;
  const { index } = geometry;
  const version = 'data' in places ? places.data.version : places.version;
  const indexVersion = index?.version;
  const old = known.get(geometry);
  const sameInputs = old && old.places === places && old.index === index;
  if (sameInputs && (old.restless || (old.version === version && old.indexVersion === indexVersion))) return old;
  // Deforming drawings change too often to be worth indexing, as before.
  const count = sameInputs ? 0 : Math.floor((index ?? places).count / 3);
  const triangles = new Uint32Array(count);
  const made: Chunks = { places, index, version, indexVersion, root: null, triangles, restless: !!sameInputs };
  known.set(geometry, made);
  if (!count) return made;

  const bounds = new Float64Array(count * 6);
  for (let triangle = 0; triangle < count; triangle++) {
    triangles[triangle] = triangle;
    const first = triangle * 3;
    const a = index ? index.getX(first) : first;
    const b = index ? index.getX(first + 1) : first + 1;
    const c = index ? index.getX(first + 2) : first + 2;
    const ax = places.getX(a), ay = places.getY(a), az = places.getZ(a);
    const bx = places.getX(b), by = places.getY(b), bz = places.getZ(b);
    const cx = places.getX(c), cy = places.getY(c), cz = places.getZ(c);
    const at = triangle * 6;
    bounds[at] = Math.min(ax, bx, cx);
    bounds[at + 1] = Math.min(ay, by, cy);
    bounds[at + 2] = Math.min(az, bz, cz);
    bounds[at + 3] = Math.max(ax, bx, cx);
    bounds[at + 4] = Math.max(ay, by, cy);
    bounds[at + 5] = Math.max(az, bz, cz);
  }
  const build = (first: number, end: number): Branch => {
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = first; i < end; i++) {
      const at = triangles[i] * 6;
      minX = Math.min(minX, bounds[at]); maxX = Math.max(maxX, bounds[at + 3]);
      minY = Math.min(minY, bounds[at + 1]); maxY = Math.max(maxY, bounds[at + 4]);
      minZ = Math.min(minZ, bounds[at + 2]); maxZ = Math.max(maxZ, bounds[at + 5]);
    }
    const box = new Box3(new Vector3(minX, minY, minZ), new Vector3(maxX, maxY, maxZ));
    if (end - first <= LEAF) return { box, first, end };

    const x = maxX - minX, y = maxY - minY, z = maxZ - minZ;
    const axis = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
    const split = axis === 0 ? minX + maxX : axis === 1 ? minY + maxY : minZ + maxZ;
    let mid = first;
    for (let i = first; i < end; i++) {
      const at = triangles[i] * 6 + axis;
      if (bounds[at] + bounds[at + 3] >= split) continue;
      const moved = triangles[mid];
      triangles[mid++] = triangles[i];
      triangles[i] = moved;
    }
    // Keep the tree shallow even when most centroids lie on one side of the split.
    const quarter = (end - first) >>> 2;
    if (mid < first + quarter || mid > end - quarter) mid = (first + end) >>> 1;
    return { box, first, end, left: build(first, mid), right: build(mid, end) };
  };
  made.root = build(0, count);
  return made;
}

// Work from the ray segment's enclosing box first. This cheaply drops whole branches beyond the nearest hit.
const segment = new Box3();
function nearest(branch: Branch, chunks: Chunks, oneSided: boolean, best: number): number {
  if (!segment.intersectsBox(branch.box) || !ray.intersectsBox(branch.box)) return best;
  if (branch.left) {
    best = nearest(branch.left, chunks, oneSided, best);
    return nearest(branch.right!, chunks, oneSided, best);
  }
  const { places, index, triangles } = chunks;
  for (let i = branch.first; i < branch.end; i++) {
    const first = triangles[i] * 3;
    for (let k = 0; k < 3; k++) corners[k].fromBufferAttribute(places, index ? index.getX(first + k) : first + k);
    if (!ray.intersectTriangle(corners[0], corners[1], corners[2], oneSided, hit)) continue;
    const distance = hit.distanceTo(ray.origin);
    if (distance >= best) continue;
    best = distance;
    segment.makeEmpty().expandByPoint(ray.origin).expandByPoint(hit);
  }
  return best;
}

/** How far along the ray a drawing is hit first, or null. Bounds narrow the search to the original triangles. */
export function distanceTo(mesh: Mesh, from: Ray, most: number): number | null {
  if (most <= 0) return null;
  const chunks = chunksOf(mesh.geometry);
  if (!chunks.root) return null;
  toOwn.copy(mesh.matrixWorld).invert();
  ray.origin.copy(from.origin).applyMatrix4(toOwn);
  end.copy(from.direction).multiplyScalar(most).add(from.origin).applyMatrix4(toOwn);
  ray.direction.subVectors(end, ray.origin);
  const length = ray.direction.length();
  if (!length) return null;
  ray.direction.divideScalar(length);
  segment.makeEmpty().expandByPoint(ray.origin).expandByPoint(end);
  const best = nearest(chunks.root, chunks, (mesh.material as Material).side !== DoubleSide, length);
  return best < length ? best / length * most : null;
}
