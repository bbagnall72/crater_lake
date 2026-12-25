import { Mesh, Object3D } from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import { AT_LAKE, AT_TREE, GORGE, groundAt, lipAt, ROAD, START, TREE } from './layout';
import type { Paints } from './paints';

const [SOUTH, NORTH] = [START + 30, -121];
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
export function addGround(area: Area, paints: Paints) {
  const columns = [-13.8, -12.2, -10.6, -9, -7.4, -5.8, -4.7, -3.6, -ROAD, -1.2, -0.85, -0.5, 0, 0.5, 0.85, 1.2, ROAD, 3.4, 4.3];
  const last = columns.length - 1;
  // To the right of the last column the ground goes on until the edge of the cliff.
  const outer = [4.3, 5.8, 7.4, 9, 10.6, 12.2, 13.8, 17, 24];
  const pick = (list: number[], t: number) => { const i = Math.min(list.length - 2, Math.floor(t * (list.length - 1) + 1e-6)); return list[i] + (list[i + 1] - list[i]) * (t * (list.length - 1) - i); };
  const shade = (x: number) => { const out = Math.abs(x); return 1 - 0.3 * Math.max(0, Math.min(1, (out - 3) / 5)); };
  for (let z = SOUTH; z > NORTH; z -= 37) {
    const to = Math.max(NORTH, z - 37);
    const long = z - to;
    const builder = new Builder();
    const sheet = (list: number[], cells: number, right: boolean) => {
      const place = (u: number, v: number): [number, number] => {
        const at = z - v * long;
        const x = pick(list, u);
        return [right ? Math.min(x, lipAt(at) - 0.02 * (1 - u)) : x, at];
      };
      builder.surface(cells, Math.round(long / 1.85), (u, v) => { const [x, at] = place(u, v); return [x, groundAt(x, at), at]; }, {
        uvAt: (u, v) => { const [x, at] = place(u, v); return [across(x), at / LONG]; },
        tintAt: (u, v) => shade(place(u, v)[0]),
      });
    };
    sheet(columns, last, false);
    sheet(outer, outer.length - 1, true);
    const mesh = new Mesh(builder.build(), paints.ground);
    mesh.renderOrder = 3;
    area.scene.add(mesh);
  }
  // At the lake the road goes round to the left, along the shore.
  const bend = new Builder();
  const north = NORTH + 0.05;
  bend.quad([[-14, -0.005, AT_LAKE - 1], [14, -0.005, AT_LAKE - 1], [14, -0.005, north], [-14, -0.005, north]], {
    cells: [16, 4], uvAt: (u, v) => [0.07 + 0.13 * Math.abs(((u * 16) % 2) - 1), v * 0.125], color: 0xb8b8b0,
  });
  const round = 4;
  bend.surface(6, 14, (u, v) => {
    const a = v * 1.57;
    const r = round + (u - 0.5) * 5.2;
    return [-round + Math.cos(a) * r, 0.004, AT_LAKE + 1 - Math.sin(a) * r];
  }, { uvAt: (u, v) => [0.5 + (u - 0.5) * 0.42, (-v * 7) / LONG] });
  area.scene.add(new Mesh(bend.build(), paints.ground));

  // To stand on. The slab is as thick as the cliff is high, so that things bounce down its face.
  const slab = (from: number, to: number, right: number, thick: number) => area.block({ box: [right + 60, thick, from - to], at: [(right - 60) / 2, -thick / 2, (from + to) / 2] });
  slab(SOUTH + 40, GORGE[0] + 8, 60, 1);
  slab(GORGE[1] - 8, -140, 60, 1);
  for (let z = GORGE[0] + 8; z > GORGE[1] - 8; z -= 4) slab(z, z - 4, lipAt(z - 2), 14);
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
  edge(-5.9, TREE, 1, 50);
  edge(lipAt(TREE) - 0.35 + 0.5, TREE, 1, 50);
  edge(0, AT_TREE + 9, 14, 1);
  edge(0, TREE - 9, 14, 1);
}

/** Solid for the player's body, but not for loose things. The numbers are the groups in engine/physics.ts. */
export function onlyPeople(collider: { setCollisionGroups(groups: number): void }) { collider.setCollisionGroups((1 << 16) | 8); }
