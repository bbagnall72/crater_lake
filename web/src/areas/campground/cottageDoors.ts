import { BoxGeometry, Color, DynamicDrawUsage, InstancedMesh, Mesh, MeshBasicMaterial } from 'three';
import type { Area } from '../../engine/area';
import type { Daylight } from '../../engine/paint';
import { THINGS } from './layout';
import { COTTAGE_DOORS, COTTAGE_KNOBS, COTTAGE_LEAF, cottageLeaf } from './models/buildings';
import { SHEETS } from './pictures';
import type { Placed } from './place';

/** The cottage leaves share one draw. Each hinge has a simple box for the desktop ray and for collision. */
export function* addCottageDoors(area: Area, places: Placed['places'], daylight: Daylight) {
  const names = Object.keys(THINGS).filter((name) => name.startsWith('cottage_'));
  const { at, wide, high, deep } = COTTAGE_LEAF;
  const leaves = new InstancedMesh(cottageLeaf().shade(() => 0.71).build(),
    daylight.paint({ map: SHEETS.buildings, alphaTest: 0.4 }), names.length);
  leaves.instanceMatrix.setUsage(DynamicDrawUsage);
  const pickShape = new BoxGeometry(wide, high, deep).translate(wide / 2, high / 2, 0);
  const pickPaint = new MeshBasicMaterial({ visible: false });
  area.scene.add(leaves);
  area.surface = 'wood';
  const doors: { hinge: ReturnType<Area['hinge']>; angle: number }[] = [];
  for (const [index, name] of names.entries()) {
    yield;
    const parent = places[`${name} 0`];
    const hinge = area.hinge({
      name: `${name}_door`, parent, at, axis: 'y', degrees: 100, knobs: COTTAGE_KNOBS,
      ghost: 'open', sounds: { start: 'latch', close: 'door_shut', move: 'squeak' },
    });
    hinge.part.add(new Mesh(pickShape, pickPaint));
    area.block({ parent: hinge.part, box: [wide, high, deep], at: [wide / 2, high / 2, 0] });
    area.shelter({ parent, at: [0, 1.5, -0.75], box: [4.1, 2.27, 3.55], closed: () => 1 - 0.45 * hinge.value });
    hinge.part.updateWorldMatrix(true, false);
    leaves.setMatrixAt(index, hinge.part.matrixWorld);
    leaves.setColorAt(index, new Color(COTTAGE_DOORS[name] ?? 0xf2efe6));
    doors.push({ hinge, angle: 0 });
  }
  area.surface = 'earth';
  // Allow the leaves to swing beyond their closed bounds.
  leaves.computeBoundingSphere();
  leaves.boundingSphere!.radius += wide;
  area.onUpdate(() => {
    for (const [i, leaf] of doors.entries()) {
      if (leaf.angle === leaf.hinge.value) continue;
      leaf.angle = leaf.hinge.value;
      const { part } = leaf.hinge;
      part.updateWorldMatrix(true, false);
      leaves.setMatrixAt(i, part.matrixWorld);
      leaves.instanceMatrix.needsUpdate = true;
    }
  });
}
