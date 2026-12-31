import { Box3, BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Vector3, type Material } from 'three';
import type { Area } from '../../engine/area';

interface Cell {
  bounds: Box3;
  enabled: () => boolean;
  visible: boolean;
}

interface Span {
  cell: Cell;
  from: number;
  to: number;
}

/** A single draw for the cells that can be seen by either eye. Offscreen cameras use the original geometry. */
function drawCells(area: Area, mesh: Mesh, cells: Cell[], spans: Span[], originals: Mesh[], outside: boolean) {
  const geometry = mesh.geometry;
  const source = geometry.index!;
  const indices = source.array.slice();
  const index = new BufferAttribute(indices, 1).setUsage(DynamicDrawUsage);
  const runs = spans.map(({ cell, from, to }) => ({ cell, indices: source.array.subarray(from, to) }));
  mesh.updateWorldMatrix(true, false);
  for (const cell of cells) cell.bounds.applyMatrix4(mesh.matrixWorld);
  const select = () => {
    if (!area.rooms.ready && !originals.length) return;
    for (const original of originals) original.userData.batchVisible = original.visible;
    geometry.setIndex(index);
    let changed = false;
    for (const cell of cells) {
      const visible = cell.enabled() && (outside ? area.rooms.seesOutside(cell.bounds) : area.rooms.inView(cell.bounds));
      changed ||= visible !== cell.visible;
      cell.visible = visible;
    }
    if (changed) {
      count = 0;
      for (const run of runs) {
        if (!run.cell.visible) continue;
        indices.set(run.indices, count);
        count += run.indices.length;
      }
      if (count) {
        index.clearUpdateRanges();
        index.addUpdateRange(0, count);
        index.needsUpdate = true;
      }
    }
    geometry.setDrawRange(0, count);
    for (const original of originals) area.rooms.suppress(original);
    if (!count) area.rooms.suppress(mesh);
  };
  let count = 0;
  const reset = () => {
    geometry.setIndex(source);
    geometry.setDrawRange(0, originals.length ? 0 : source.count);
  };
  mesh.frustumCulled = false;
  reset();
  area.rooms.onDraw(mesh, select, reset);
}

function* partition(geometry: BufferGeometry, size: number, from: number, to: number, enabled: () => boolean, spans: Span[]) {
  const cells = new Map<string, Cell>();
  const position = geometry.getAttribute('position');
  const indices = geometry.index!.array;
  const points = [new Vector3(), new Vector3(), new Vector3()];
  const [ab, ac] = [new Vector3(), new Vector3()];
  for (let i = from; i < to; i += 3) {
    if (i !== from && (i - from) % 768 === 0) yield;
    const [a, b, c] = points;
    a.fromBufferAttribute(position, indices[i]);
    b.fromBufferAttribute(position, indices[i + 1]);
    c.fromBufferAttribute(position, indices[i + 2]);
    if (ab.subVectors(b, a).cross(ac.subVectors(c, a)).lengthSq() === 0) continue;
    const key = `${Math.floor((a.x + b.x + c.x) / (3 * size))} ${Math.floor((a.y + b.y + c.y) / (3 * size))} ${Math.floor((a.z + b.z + c.z) / (3 * size))}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, cell = { bounds: new Box3(), enabled, visible: false });
    for (const point of points) cell.bounds.expandByPoint(point);
    const last = spans.at(-1);
    if (last?.cell === cell && last.to === i) last.to += 3;
    else spans.push({ cell, from: i, to: i + 3 });
  }
  return [...cells.values()];
}

/** Subdivide a static outdoor surface without introducing extra draw calls. */
export function tileSurface(area: Area, mesh: Mesh, size: number, outside = true) {
  for (const _ of tileSurfaceSteps(area, mesh, size, outside)) { void _; }
}

export function* tileSurfaceSteps(area: Area, mesh: Mesh, size: number, outside = true) {
  const spans: Span[] = [];
  const cells = yield* partition(mesh.geometry, size, 0, mesh.geometry.index!.count, () => true, spans);
  drawCells(area, mesh, cells, spans, [], outside);
}

/** Merge static cells of the same material, with finer visibility tests for geometry that spans cells. */
export function* batchCells(area: Area, material: Material, pieces: Mesh[], size: number, padding = 0, outside = true) {
  if (!pieces.length) return;
  const ranges = [];
  let vertices = 0;
  let indices = 0;
  let gloss = false;
  for (const mesh of pieces) {
    const { geometry } = mesh;
    const end = indices + geometry.index!.count;
    ranges.push({ mesh, offset: vertices, start: indices, end });
    vertices += geometry.attributes.position.count;
    indices = end;
    gloss ||= !!geometry.attributes.gloss;
  }
  const geometry = new BufferGeometry();
  const layout = { position: 3, normal: 3, uv: 2, color: 3, ...(gloss ? { gloss: 1 } : {}) };
  for (const [name, width] of Object.entries(layout)) {
    geometry.setAttribute(name, new BufferAttribute(new Float32Array(vertices * width), width));
    yield;
  }
  const Index = vertices > 65535 ? Uint32Array : Uint16Array;
  const joinedIndices = new Index(indices);
  geometry.setIndex(new BufferAttribute(joinedIndices, 1));
  yield;
  for (const { mesh, offset, start } of ranges) {
    const source = mesh.geometry;
    for (const [name, width] of Object.entries(layout)) {
      const attribute = source.attributes[name];
      if (!attribute) continue;
      const dest = geometry.attributes[name].array;
      const data = attribute.array;
      for (let from = 0; from < data.length; from += 6144) {
        dest.set(data.subarray(from, from + 6144), offset * width + from);
        yield;
      }
    }
    const index = source.index!.array;
    for (let from = 0; from < index.length; from += 3072) {
      for (let i = from; i < Math.min(from + 3072, index.length); i++) joinedIndices[start + i] = offset + index[i];
      yield;
    }
  }
  const spans: Span[] = [];
  const cells: Cell[] = [];
  for (const { mesh, start, end } of ranges) {
    const original = mesh.geometry;
    original.computeBoundingBox();
    if (!original.boundingSphere) original.computeBoundingSphere();
    for (const [name, attribute] of Object.entries(geometry.attributes)) original.setAttribute(name, attribute);
    original.setIndex(geometry.index);
    original.setDrawRange(start, end - start);
    for (const cell of yield* partition(geometry, size, start, end, () => mesh.userData.batchVisible, spans)) {
      cell.bounds.expandByScalar(padding);
      cells.push(cell);
    }
    yield;
  }
  const joined = new Mesh(geometry, material);
  joined.renderOrder = pieces[0].renderOrder;
  area.scene.add(joined);
  drawCells(area, joined, cells, spans, pieces, outside);
}
