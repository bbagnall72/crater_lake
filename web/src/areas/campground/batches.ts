import { Box3, BufferAttribute, DynamicDrawUsage, Mesh, Vector3, type BufferGeometry, type Material } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';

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

function partition(geometry: BufferGeometry, size: number, from: number, to: number, enabled: () => boolean, spans: Span[]) {
  const cells = new Map<string, Cell>();
  const position = geometry.getAttribute('position');
  const indices = geometry.index!.array;
  const points = [new Vector3(), new Vector3(), new Vector3()];
  const [ab, ac] = [new Vector3(), new Vector3()];
  for (let i = from; i < to; i += 3) {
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
  const spans: Span[] = [];
  const cells = partition(mesh.geometry, size, 0, mesh.geometry.index!.count, () => true, spans);
  drawCells(area, mesh, cells, spans, [], outside);
}

/** Merge static cells of the same material, with finer visibility tests for geometry that spans cells. */
export function batchCells(area: Area, material: Material, pieces: { mesh: Mesh; drawing: Builder }[], size: number, padding = 0, outside = true) {
  if (!pieces.length) return;
  const all = new Builder();
  const ranges = pieces.map(({ mesh, drawing }) => {
    const start = all.indices.length;
    const offset = all.corners;
    for (const list of ['positions', 'normals', 'uvs', 'colors', 'gloss'] as const) {
      for (const value of drawing[list]) all[list].push(value);
    }
    for (const index of drawing.indices) all.indices.push(offset + index);
    return { mesh, start, end: all.indices.length };
  });
  const geometry = all.build();
  const spans: Span[] = [];
  const cells = ranges.flatMap(({ mesh, start, end }) => {
    const original = mesh.geometry;
    original.computeBoundingBox();
    original.computeBoundingSphere();
    for (const [name, attribute] of Object.entries(geometry.attributes)) original.setAttribute(name, attribute);
    original.setIndex(geometry.index);
    original.setDrawRange(start, end - start);
    return partition(geometry, size, start, end, () => mesh.userData.batchVisible, spans).map((cell) => {
      cell.bounds.expandByScalar(padding);
      return cell;
    });
  });
  const originals = ranges.map(({ mesh }) => mesh);
  const joined = new Mesh(geometry, material);
  joined.renderOrder = originals[0].renderOrder;
  area.scene.add(joined);
  drawCells(area, joined, cells, spans, originals, outside);
}
