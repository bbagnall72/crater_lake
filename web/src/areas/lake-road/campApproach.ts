import RAPIER from '@dimforge/rapier3d-compat';
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Object3D, type BufferGeometry } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { addParking, firs } from '../campground/parking';
import { across } from './ground';
import { dice } from './layout';
import type { Paints } from './paints';
import { BEND_ONE_END, CAMP_GATE, CAMP_ORIGIN, CAMPGROUND_ENTRANCE, CAMPGROUND_TURN, REAR_BARRIER, STRAIGHT_END, roadPoint } from './shoreRoute';

function floor(area: Area, geometry: BufferGeometry) {
  area.physics.addFixed(new Object3D(), RAPIER.ColliderDesc.trimesh(
    geometry.attributes.position.array as Float32Array,
    Uint32Array.from(geometry.index!.array), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES,
  ));
}

export function addCampApproach(area: Area, paints: Paints) {
  const ground = paints.branchGround;
  ground.side = DoubleSide;
  const wood = paints.road({ vertexColors: true, side: DoubleSide });
  const emissive = new MeshBasicMaterial({ vertexColors: true });
  const roll = dice(711);
  const intervals = [CAMPGROUND_TURN, CAMPGROUND_TURN + 29, CAMPGROUND_TURN + 56, BEND_ONE_END,
    STRAIGHT_END, STRAIGHT_END + 24, CAMPGROUND_ENTRANCE];
  const sections = intervals.slice(1).map((end, i) => {
    const start = intervals[i];
    const mesh = new Group();
    mesh.visible = false;
    area.scene.add(mesh);
    const gravel = new Builder();
    const bank = new Builder();
    const trees: V3[] = [];
    const columns = [-13, -7, -5.4, -4.25, -2.9, -1.2, -0.85, 0, 0.85, 1.2, 2.9, 4.25, 5.4, 7, 13];
    gravel.surface(columns.length - 1, Math.ceil((end - start) / 1.5), (u, v) => {
      const col = u * (columns.length - 1);
      const j = Math.min(columns.length - 2, Math.max(0, Math.floor(col)));
      const side = columns[j] + (columns[j + 1] - columns[j]) * (col - j);
      const { x, y, z } = roadPoint(start + v * (end - start), side);
      const ditch = Math.max(0, 1 - Math.abs(Math.abs(side) - 5.4) / 1.3);
      const rut = Math.exp(-((Math.abs(side) - 0.85) ** 2) / 0.075);
      return [x, y - 0.022 - 0.45 * ditch - 0.017 * rut, z];
    }, {
      uvAt: (u, v) => [across(columns[Math.round(u * (columns.length - 1))]), (-517 - start - v * (end - start)) / 48],
      tintAt: (u) => 0.56 + 0.44 * Math.sin(u * Math.PI),
    });
    const surface = gravel.build();
    mesh.add(new Mesh(surface, ground));
    floor(area, surface);

    for (const side of [-1, 1]) {
      for (let at = start + 2.5; at < end; at += 4.5) {
        for (const reach of [8, 15]) {
          const p = roadPoint(at + roll() * 1.1, side * (reach + roll() * 2.6));
          trees.push([p.x, p.y - 0.16, p.z]);
        }
      }
      if ((i >= 1 && i <= 2) || i >= 4) {
        const high = i >= 4 ? 4.3 : 8.8;
        for (let at = start; at < end; at += 4) {
          const next = Math.min(end, at + 4);
          const lo = roadPoint(at, 5.8 * side), hi = roadPoint(next, 5.8 * side);
          bank.surface(1, 1, (u, v) => {
            const s = at + (next - at) * (side < 0 ? u : 1 - u);
            const p = roadPoint(s, side * (5.8 + 4.6 * v));
            return [p.x, p.y - 0.34 + (high + 1.2 * Math.sin(s * 0.84)) * v, p.z];
          }, { color: roll() < 0.45 ? 0x625b59 : 0x514e4f, tintAt: (u, v) => 0.68 + 0.23 * v + 0.10 * u });
          const solid = area.group([(lo.x + hi.x) / 2, lo.y + 2.8, (lo.z + hi.z) / 2], 0, mesh);
          solid.rotation.y = Math.atan2(hi.x - lo.x, hi.z - lo.z);
          area.makeSolid(solid, { box: [0.35, 6, Math.hypot(hi.x - lo.x, hi.z - lo.z) + 0.2] });
          bank.box([0.16, 0.67, 0.16], [lo.x, lo.y + 0.32, lo.z], { color: 0x84766a });
        }
      }
    }
    const firsByRoad = firs(trees);
    mesh.add(firsByRoad);
    const rocks = bank.corners ? new Mesh(bank.build(), wood) : undefined;
    if (rocks) mesh.add(rocks);
    return { mesh, start, end, firsByRoad, rocks };
  });

  const local = area.group(CAMP_ORIGIN.toArray());
  local.visible = false;
  addParking(area, local, paints.road, true);
  const station = (at: number, side = 0) => {
    const p = roadPoint(at, side);
    const group = area.group([p.x, p.y, p.z]);
    group.rotation.y = p.heading;
    return group;
  };
  const sign = (group: Group, words: string, width: number, y: number, depth: number) => {
    const face = area.sign({ parent: group, at: [0, y, depth], width, height: 0.72,
      paper: '#4a3527', ink: '#f4dca6', line: 0.28, centred: true }, words);
    if (group === notice) paints.reflector(face.material);
  };

  const notice = station(BEND_ONE_END + 62, 5);
  notice.visible = false;
  const post = new Builder();
  post.box([0.15, 2.3, 0.2], [0, 1.13, 0], { color: 0x665648 });
  post.box([1.66, 0.78, 0.2], [0, 1.82, 0], { color: 0x4b3a2c });
  notice.add(new Mesh(post.build(), wood));
  sign(notice, 'CAMP ENTRANCE\nAHEAD', 1.6, 1.82, 0.112);

  const gate = station(CAMP_GATE);
  gate.visible = false;
  const fixed = new Builder();
  for (const x of [-3.05, 3.05]) fixed.box([0.28, 3.95, 0.32], [x, 1.92, 0], { color: 0x705643 });
  fixed.box([6.65, 0.29, 0.38], [0, 3.56, 0], { color: 0x715640 });
  fixed.box([3.72, 0.82, 0.20], [0, 3.47, 0.08], { color: 0x5b4432 });
  gate.add(new Mesh(fixed.build(), wood));
  sign(gate, 'Meteor Campground', 3.58, 3.47, 0.19);
  const gateLight = new Builder();
  gateLight.box([1.75, 0.039, 0.12], [0, 3.91, 0.2], { color: 0xffca7e });
  gate.add(new Mesh(gateLight.build(), emissive));
  const arm = area.group([-2.94, 1.02, 0.17], 0, gate);
  const bar = new Builder();
  bar.box([5.85, 0.17, 0.14], [2.88, 0, 0], { color: 0xbaa181 });
  for (const x of [0.4, 1.65, 2.9, 4.15, 5.4]) bar.box([0.23, 0.14, 0.018], [x, 0, 0.079], { color: 0x9f5435 });
  arm.add(new Mesh(bar.build(), wood));
  const stopper = area.physics.addFixed(area.group([0, 0.84, 0], 0, gate), RAPIER.ColliderDesc.cuboid(3.05, 0.84, 0.12));
  let open = 0;

  const barrier = station(REAR_BARRIER);
  const rear = new Builder();
  const lantern = new Builder();
  for (const x of [-4.9, 4.9]) rear.box([0.25, 1.8, 0.29], [x, 0.85, 0], { color: 0x77634d });
  for (const h of [0.52, 1.13]) rear.box([10.3, 0.23, 0.18], [0, h, 0], { color: 0x877560 });
  rear.box([0.19, 2.9, 0.19], [-4.65, 1.42, 0.8], { color: 0x6a5845 });
  rear.box([0.52, 0.15, 0.48], [-4.65, 2.94, 0.8], { color: 0x544b3d });
  lantern.box([0.33, 0.22, 0.26], [-4.65, 2.81, 0.8], { color: 0xffc773 });
  barrier.add(new Mesh(rear.build(), wood), new Mesh(lantern.build(), emissive));
  barrier.visible = false;

  return {
    get open() { return open === 1; },
    closeRear() {
      barrier.visible = true;
      area.makeSolid(area.group([0, 1.05, 0], 0, barrier), { box: [11.75, 2.1, 0.27] });
    },
    update(dt: number, at: number, ready: boolean) {
      const straight = at >= BEND_ONE_END && at <= STRAIGHT_END;
      for (const { mesh, start, end, firsByRoad, rocks } of sections) {
        mesh.visible = at >= start - 33 && at <= end + 34 && !(straight && start > STRAIGHT_END);
        firsByRoad.visible = !straight || start >= BEND_ONE_END;
        if (rocks) rocks.visible = !straight || end <= BEND_ONE_END;
      }
      local.visible = at > STRAIGHT_END + 7;
      gate.visible = at > STRAIGHT_END + 3 && at < CAMP_GATE + 52;
      notice.visible = at >= BEND_ONE_END && at <= STRAIGHT_END - 5;
      if (open < 1 && ready && at > STRAIGHT_END + 9) {
        open = Math.min(1, open + dt / 2.7);
        arm.rotation.y = -open * Math.PI / 2;
        if (open === 1) area.physics.removeCollider(stopper);
      }
    },
  };
}
