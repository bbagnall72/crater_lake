import { Mesh, Vector3, type MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Area, V3 } from '../../engine/area';
import { litPaint } from '../../engine/paint';
import { LAYOUT } from './layout';
import model from './art/dumpster.glb?url';

export const DUMPSTER_FLOOR = 0.207;
const [x, z, turn] = LAYOUT.dumpster;

const { scene } = await new GLTFLoader().loadAsync(model);
const body = scene.getObjectByName('body') as Mesh;
const leaves = ['left_lid', 'right_lid'].map((name) => scene.getObjectByName(name) as Mesh);
const slope = Math.atan2(0.20, 1.21);
const pin: V3 = [0, 1.574, -0.616];

export function addDumpster(area: Area) {
  const base = area.group([x, 0, z], turn);
  const paint = litPaint((body.material as MeshStandardMaterial).map!);
  paint.vertexColors = false;
  const shell = new Mesh(body.geometry, paint);
  shell.name = 'dumpster_body';
  base.add(shell);

  const block = (box: V3, at: V3, turn?: V3) => area.block({ parent: base, box, at, turn });
  block([1.90, 0.047, 1.21], [0, DUMPSTER_FLOOR - 0.0235, 0]);
  block([1.90, 1.15, 0.052], [0, 0.782, 0.589]);
  block([1.90, 1.35, 0.052], [0, 0.882, -0.589]);
  for (const side of [-1, 1]) {
    block([0.050, 1.02, 1.20], [side * 0.933, 0.711, 0]);
    block([0.050, 0.25, 1.21], [side * 0.933, 1.325, 0], [slope * 180 / Math.PI, 0, 0]);
    block([0.145, 0.20, 1.08], [side * 1.020, 1.09, 0]);
  }

  const geometry = mergeGeometries(leaves.map((leaf) => leaf.geometry));
  const covers = new Mesh(geometry, paint);
  covers.name = 'dumpster_lids';
  base.add(covers);
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  let first = 0;
  const lids = leaves.map((leaf, i) => {
    const x = i === 0 ? -0.481 : 0.481;
    const frame = area.group(pin, 0, base);
    frame.rotation.x = slope;
    const panel = { box: [0.944, 0.056, 1.25] as V3, at: [x, -0.002, 0.622] as V3 };
    const hinge = area.hinge({
      name: `dumpster_${leaf.name}`, parent: frame, at: [0, 0, 0], axis: 'x', degrees: -112,
      grips: [[x, 0, 1.25]], sounds: { open: 'lid', close: 'lid' },
      swing: { ...panel, massAt: [x, 0, 0.622], inertia: 0.50, drag: 3.2, push: false, maxSpeed: 1.6 },
    });
    area.block({ parent: hinge.part, ...panel });
    const start = first;
    first += leaf.geometry.getAttribute('position').count;
    return { hinge, start, leaf, angle: NaN };
  });

  // Both pivots share the same axis. Batch the leaves and upload only when a lid moves.
  const point = new Vector3();
  const origin = new Vector3(...pin);
  const update = () => {
    for (const lid of lids) {
      const { hinge, leaf, start } = lid;
      if (lid.angle === hinge.value) continue;
      lid.angle = hinge.value;
      const { quaternion } = hinge.part;
      const source = leaf.geometry.getAttribute('position');
      const facing = leaf.geometry.getAttribute('normal');
      for (let i = 0; i < source.count; i++) {
        point.fromBufferAttribute(source, i).applyQuaternion(quaternion).add(origin);
        positions.setXYZ(start + i, point.x, point.y, point.z);
        point.fromBufferAttribute(facing, i).applyQuaternion(quaternion);
        normals.setXYZ(start + i, point.x, point.y, point.z);
      }
      positions.needsUpdate = normals.needsUpdate = true;
    }
  };
  update();
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 1.25;
  area.onUpdate(update);
  return base;
}
