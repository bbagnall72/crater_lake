import { CircleGeometry, ConeGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';
import type { Area } from '../../engine/area';

/** The valley floor, far below the ridge. */
const DEEP = -14;
const LAKE: [number, number] = [0, -70];

/** The lake north of the ridge, and the rings under it, which stay dark until `show` is called. */
export function buildLake(area: Area) {
  area.solid({ box: [300, 1, 300], at: [0, DEEP - 0.5, 0], color: 0x2e3a34 });
  const flat = (mesh: Mesh, y: number) => {
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(LAKE[0], y, LAKE[1]);
    return mesh;
  };
  area.scene.add(flat(new Mesh(new CircleGeometry(42, 48), new MeshBasicMaterial({ color: 0x1b2b3d })), DEEP + 0.05));

  const rings = new Group();
  const turning: { part: Group; speed: number }[] = [];
  [9, 18, 27].forEach((radius, i) => {
    const part = new Group();
    part.position.set(LAKE[0], DEEP + 0.15 + i * 0.01, LAKE[1]);
    const material = new MeshBasicMaterial({ color: 0x55ffd0, transparent: true, opacity: 0.75, side: DoubleSide, fog: false });
    // Broken into arcs, so that the eye sees them go round.
    for (let arc = 0; arc < 5; arc++) {
      const mesh = new Mesh(new RingGeometry(radius, radius + 1.6, 16, 1, (arc / 5) * Math.PI * 2, Math.PI * 0.3), material);
      mesh.rotation.x = -Math.PI / 2;
      part.add(mesh);
    }
    rings.add(part);
    turning.push({ part, speed: (i % 2 ? -1 : 1) * (0.35 - i * 0.08) });
  });
  rings.visible = false;
  area.scene.add(rings);
  area.register('rings', rings);
  area.onUpdate((dt) => { for (const { part, speed } of turning) part.rotation.y += speed * dt; });
  return { show: () => { rings.visible = true; } };
}

/** A see-through cone of light from the searchlight, pointing along the parent's -z and a little down. */
export function searchBeam(parent: Group) {
  const geometry = new ConeGeometry(4, 40, 20, 1, true).translate(0, -20, 0).rotateX(Math.PI / 2);
  const beam = new Mesh(geometry, new MeshBasicMaterial({ color: 0xfff1b0, transparent: true, opacity: 0.12, depthWrite: false, side: DoubleSide, fog: false }));
  beam.position.set(0, 0.1, -0.45);
  beam.rotation.x = -0.3;
  beam.visible = false;
  parent.add(beam);
  return beam;
}
