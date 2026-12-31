import { DynamicDrawUsage, Mesh, MeshBasicMaterial, Quaternion, Vector3, type BufferAttribute, type Object3D } from 'three';
import type { Area } from '../engine/area';
import { Builder } from '../engine/build';
import { litPaint } from '../engine/paint';
import { CABIN_CONTENTS, CABIN_LOOKS } from '../objects/cabinContents';

/** Keep the small loose objects in one draw while their physics and handles remain independent. */
export function addCabinContents(area: Area, truck: Object3D) {
  if (area.progress.marked('truck.contents')) return;
  area.stockedTruck = true;
  const { progress } = area;
  const restored = new Set([...progress.truck.map((thing) => thing.made?.look.tag), ...progress.sack.map((item) => progress.looseIn(item)?.look.tag)]);
  const builder = new Builder();
  const paint = litPaint();
  const invisible = new MeshBasicMaterial({ visible: false });
  const things = CABIN_CONTENTS.filter(({ name }) => !restored.has(name)).map(({ name, at, turn, box, color }) => {
    const prop = area.prop({ name, tag: name, dress: name, at, turn, box, color });
    prop.taken = true;
    const mesh = prop.mesh as Mesh;
    const world = truck.localToWorld(new Vector3(...at));
    const way = truck.getWorldQuaternion(new Quaternion()).multiply(mesh.quaternion);
    area.physics.moveTo(prop, world, way);
    prop.home.copy(world);
    prop.homeTurn.copy(way);
    area.physics.fix(prop, 0.004);
    const start = builder.corners;
    const look = CABIN_LOOKS[name]();
    builder.join(look);
    return { mesh, look, start, position: new Vector3(), rotation: new Quaternion(), present: false };
  });
  if (!things.length) return;
  const batch = new Mesh(builder.build(), paint);
  batch.name = 'cabin_contents';
  batch.frustumCulled = false;
  area.scene.add(batch);
  const positions = (batch.geometry.getAttribute('position') as BufferAttribute).setUsage(DynamicDrawUsage);
  const normals = (batch.geometry.getAttribute('normal') as BufferAttribute).setUsage(DynamicDrawUsage);
  const point = new Vector3();
  const update = () => {
    for (const thing of things) {
      const { mesh, look, start, position, rotation } = thing;
      const present = mesh.parent === area.scene;
      if (present === thing.present && (!present || position.equals(mesh.position) && rotation.equals(mesh.quaternion))) continue;
      thing.present = present;
      position.copy(mesh.position);
      rotation.copy(mesh.quaternion);
      mesh.material = present ? invisible : paint;
      for (let i = 0; i < look.corners; i++) {
        if (present) point.fromArray(look.positions, 3 * i).applyQuaternion(rotation).add(position);
        else point.set(0, 0, 0);
        positions.setXYZ(start + i, point.x, point.y, point.z);
        point.fromArray(look.normals, 3 * i).applyQuaternion(rotation);
        normals.setXYZ(start + i, point.x, point.y, point.z);
      }
      positions.addUpdateRange(start * 3, look.corners * 3);
      normals.addUpdateRange(start * 3, look.corners * 3);
      positions.needsUpdate = normals.needsUpdate = true;
    }
  };
  update();
  area.onUpdate(update);
  area.onLeave(() => { for (const { mesh } of things) mesh.material = paint; });
}
