import { Mesh, Object3D } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import { AT_LAKE, BEHIND_STUMP, dropAt, GORGE, GORGE_ZONE, groundAt, LAKE_ZONE, lipAt, LOOP, PIECE, ROAD, START, TREE, TREE_APPROACH } from './layout';
import { MADE, type RoadLoop } from './loop';
import type { Paints } from './paints';

const [SOUTH, NORTH] = [START + 30, AT_LAKE - 6];
/** The picture is 12 m wide and 48 m long, with the road in its middle. */
const [WIDE, LONG] = [12, 48];

/** Beyond its edge the picture goes back and forth between the forest floor and its edge. */
function across(x: number) {
  const out = Math.abs(x);
  if (out <= 5.8) return x / WIDE + 0.5;
  const back = Math.abs(((out - 5.8) % 3.2) - 1.6) + 4.2;
  return (Math.sign(x) * back) / WIDE + 0.5;
}

/** The dirt road, the ground under the trees, and what the player stands on. */
export function addGround(area: Area, paints: Paints, loop: RoadLoop) {
  area.ground('dirt');
  area.ground('gravel', { at: [0, -1, (SOUTH + NORTH) / 2], box: [2 * ROAD, 8, SOUTH - NORTH] });
  const rim: [number, number][] = [];
  for (let z = GORGE[0]; z >= GORGE[1]; z -= 0.5) rim.push([lipAt(z), z]);
  area.ground('stone', [...rim.map(([x, z]) => [Math.max(ROAD, x - 0.65), z] as const), ...rim.reverse()]);
  const columns = [-13.8, -12.2, -10.6, -9, -7.4, -5.8, -4.7, -3.6, -ROAD, -1.2, -0.85, -0.5, 0, 0.5, 0.85, 1.2, ROAD, 3.4, 4.3];
  const last = columns.length - 1;
  // To the right of the last column the ground goes on until the edge of the cliff.
  const outer = [4.3, 5.8, 7.4, 9, 10.6, 12.2, 13.8, 17, 24];
  const pick = (list: number[], t: number) => { const i = Math.min(list.length - 2, Math.floor(t * (list.length - 1) + 1e-6)); return list[i] + (list[i + 1] - list[i]) * (t * (list.length - 1) - i); };
  const shade = (x: number) => { const out = Math.abs(x); return 1 - 0.3 * Math.max(0, Math.min(1, (out - 3) / 5)); };
  const draw = (z: number, to: number) => {
    const long = z - to;
    const builder = new Builder();
    const notch = z > TREE && to < TREE;
    const sheet = (list: number[], cells: number) => {
      const place = (u: number, v: number): [number, number] => {
        // The last 24 rows match the rim at 1/3 metre intervals.
        const at = notch ? z - Math.min(v, 0.5) * 80 - Math.max(0, v - 0.5) * 16 : z - v * long;
        const x = pick(list, u);
        return [Math.min(x, lipAt(at)), at];
      };
      builder.surface(cells, notch ? 48 : Math.round(long / 1.85), (u, v) => { const [x, at] = place(u, v); return [x, groundAt(x, at), at]; }, {
        uvAt: (u, v) => { const [x, at] = place(u, v); return [across(x), at / LONG]; },
        tintAt: (u, v) => shade(place(u, v)[0]),
      });
    };
    sheet(columns, last);
    sheet(outer, outer.length - 1);
    return builder.build();
  };
  for (let key = MADE / PIECE; key < (MADE + LOOP) / PIECE; key++) loop.add(key, draw((key + 1) * PIECE, key * PIECE), paints.ground, 3);
  for (const [from, end] of [GORGE_ZONE, [LAKE_ZONE[0], NORTH]]) {
    for (let z: number = from; z > end; z -= PIECE * 2) {
      const mesh = new Mesh(draw(z, Math.max(end, z - PIECE * 2)), paints.ground);
      mesh.renderOrder = 3;
      area.scene.add(mesh);
    }
  }
  // At the lake the road goes round to the left, along the shore.
  const bend = new Builder();
  const north = NORTH + 0.05;
  bend.surface(16, 4, (u, v) => { const z = AT_LAKE - 1 + (north - AT_LAKE + 1) * v; return [(u - 0.5) * 28, dropAt(z) - 0.005, z]; }, {
    uvAt: (u, v) => [0.07 + 0.13 * Math.abs(((u * 16) % 2) - 1), v * 0.125], color: 0xb8b8b0,
  });
  const round = 4;
  bend.surface(6, 14, (u, v) => {
    const a = v * 1.57;
    const r = round + (u - 0.5) * 5.2;
    const z = AT_LAKE + 1 - Math.sin(a) * r;
    return [-round + Math.cos(a) * r, dropAt(z) + 0.004, z];
  }, { uvAt: (u, v) => [0.5 + (u - 0.5) * 0.42, (-v * 7) / LONG] });
  area.scene.add(new Mesh(bend.build(), paints.ground));

  // To stand on. The slab is as thick as the cliff is high, so that things bounce down its face.
  const slab = (from: number, to: number, right: number, thick: number) => area.block({ box: [right + 60, thick, from - to], at: [(right - 60) / 2, -thick / 2, (from + to) / 2] });
  slab(SOUTH + 40, GORGE[0] + 8, 60, 1);
  slab(GORGE[1] - 8, AT_LAKE - 25, 60, 1);
  for (let z = GORGE[0] + 8; z > GORGE[1] - 8; z -= 4) {
    const steps = Math.abs(z - 2 - TREE) < 4 ? 8 : 1;
    for (let i = 0; i < steps; i++) {
      const at = z - i * 4 / steps;
      slab(at, at - 4 / steps, lipAt(at - 2 / steps), 14);
    }
  }
  addEdges(area);
}

/** Until the road is clear the player stays by the truck and the tree. Only people stop here; things fly on. */
function addEdges(area: Area) {
  const edge = (x: number, z: number, wide: number, deep: number) => {
    const place = new Object3D();
    place.position.set(x, 2, z);
    const collider = area.makeSolid(place, { box: [wide, 6, deep] });
    onlyPeople(collider);
    area.physics.markEdge(collider);
  };
  const south = TREE_APPROACH + 1;
  const north = TREE - 25;
  // Behind the stump there is room to stand, with the whole tree in front.
  const [near, far] = [TREE + 2.6, TREE - 0.5];
  edge(-5.9, (south + near) / 2, 1, south - near);
  edge(-5.9, (far + north) / 2, 1, far - north);
  edge(BEHIND_STUMP - 0.5, (near + far) / 2, 1, near - far + 2);
  for (const z of [near + 0.5, far - 0.5]) edge(BEHIND_STUMP / 2 - 2.7, z, 1 - BEHIND_STUMP - 5.4, 1);
  const wide = 0.3;
  for (let x = -5; x > BEHIND_STUMP - 0.6; x -= wide) {
    for (let z = far - 0.5; z < near + 0.5; z += 0.6) {
      const top = groundAt(x, z + 0.3);
      if (top > 0.02) area.block({ box: [wide, top, 0.6], at: [x, top / 2, z + 0.3] });
    }
  }
  edge(8.65, (south + TREE + 3) / 2, 8, south - TREE - 3);
  edge(8.65, (north + TREE - 3) / 2, 8, TREE - 3 - north);
  // Along the washed-out piece the limit follows the broken edge.
  for (let z = TREE - 3; z < TREE + 3; z += 0.5) {
    const limit = Math.min(lipAt(z), lipAt(z + 0.25), lipAt(z + 0.5));
    edge(limit + 3.9, z + 0.25, 8, 0.5);
  }
  edge(0, south, 14, 1);
  edge(0, TREE - 9, 14, 1);
}

/** Solid for the player's body, but not for loose things. The numbers are the groups in engine/physics.ts. */
export function onlyPeople(collider: { setCollisionGroups(groups: number): void }) { collider.setCollisionGroups((1 << 16) | 8); }
