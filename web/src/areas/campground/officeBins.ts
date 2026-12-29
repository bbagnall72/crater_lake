import { Matrix4, Mesh, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { swingLimit, type SwingBox, type SwingStop } from '../../engine/parts/swing';
import { CART_LID, drawCartLid, STORE } from '../../objects/store';
import { FLOOR, OFFICE_BINS, OFFICE_ROOM } from './models/office';

export function addOfficeBins(area: Area, office: Object3D, daylight: Daylight) {
  const covers = new Builder();
  // Test the actual porch rails and their uprights in office coordinates.
  const front = OFFICE_ROOM.outside;
  const rail: SwingStop[] = [
    { box: [0.09, 0.05, 1.60], at: [3.62, FLOOR + 0.9, front + 0.83] },
    { box: [0.06, 0.05, 1.60], at: [3.62, FLOOR + 0.14, front + 0.83] },
    { cylinder: [0.105, 2.18], at: [3.62, FLOOR + 1.09, 5.52] },
    { box: [7.60, 2.65, 0.20], at: [0, FLOOR + 1.325, front - 0.10] },
  ];
  for (let i = 0; i < 7; i++) {
    rail.push({ box: [0.047, 0.716, 0.047], at: [3.62, FLOOR + 0.518, front + 0.03 + 1.60 * (i + 0.5) / 7] });
  }
  const lids = OFFICE_BINS.map(({ kind, at, turn }) => {
    const base = area.group([...at], turn, office);
    const block = (box: V3, at: V3) => area.block({ parent: base, box, at });
    block([0.59, 0.13, 0.65], [0, 0.065, 0.017]);
    for (const side of [-1, 1]) {
      block([0.076, 0.83, 0.646], [side * 0.272, 0.535, 0.017]);
      block([0.544, 0.83, 0.083], [0, 0.535, 0.017 + 0.295 * side]);
    }
    const leaf: SwingBox = { box: [0.621, 0.068, 0.673], at: [0, 0.034, 0.339] };
    const back: SwingBox = { box: [0.544, 0.83, 0.083], at: [0, 0.535, -0.278] };
    base.updateMatrix();
    const pin = new Vector3(...CART_LID).applyMatrix4(base.matrix).toArray();
    const hang = swingLimit(CART_LID, 0, -270, leaf, [back]);
    const degrees = swingLimit(pin, turn, hang, leaf, rail);
    const hinge = area.hinge({
      name: `office_${kind}_lid`, parent: base, at: CART_LID, degrees, axis: 'x',
      grips: [[-0.265, 0.026, 0.657], [0.265, 0.026, 0.657]], sounds: { open: 'lid', close: 'lid' },
      swing: { ...leaf, massAt: [0, 0, 0.339], inertia: 0.145, drag: 3, push: false, maxSpeed: 2.35 },
    });
    area.block({ parent: hinge.part, ...leaf });
    const first = covers.corners;
    covers.join(drawCartLid(kind, true), [0, -CART_LID[1], -CART_LID[2]]);
    return { base, hinge, first, last: covers.corners, angle: NaN };
  });
  // The lids move independently while sharing one draw.
  const geometry = covers.build();
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const mesh = new Mesh(geometry, daylight.paint({ map: STORE, gloss: true }));
  const [matrix, point, normal, eyes] = [new Matrix4(), new Vector3(), new Vector3(), new Vector3()];
  office.add(mesh);
  const middle = office.localToWorld(new Vector3(...OFFICE_BINS[0].at));
  const update = () => {
    eyes.copy(area.game.player.head());
    mesh.visible = eyes.distanceToSquared(middle) < 26 ** 2;
    for (const lid of lids) {
      const { base, hinge, first, last } = lid;
      if (lid.angle === hinge.value) continue;
      lid.angle = hinge.value;
      base.updateMatrix();
      hinge.part.parent!.updateMatrix();
      hinge.part.updateMatrix();
      matrix.copy(base.matrix).multiply(hinge.part.parent!.matrix).multiply(hinge.part.matrix);
      for (let i = first; i < last; i++) {
        point.fromArray(covers.positions, i * 3).applyMatrix4(matrix);
        normal.fromArray(covers.normals, i * 3).transformDirection(matrix);
        positions.setXYZ(i, point.x, point.y, point.z);
        normals.setXYZ(i, normal.x, normal.y, normal.z);
      }
      positions.needsUpdate = normals.needsUpdate = true;
    }
  };
  update();
  geometry.computeBoundingSphere();
  geometry.boundingSphere!.radius += 0.8;
  area.onUpdate(update);
}
