import { DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3, type Material, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { TIN, type Material as Stuff, type Prop } from '../../engine/physics';
import type { Knocks } from '../../engine/knock';
import type { LookName } from '../../looks';
import { CEREAL, OATS, WHISKEY, WINE } from '../../objects/store';
import { THINGS } from './layout';
import { onShelf } from './models/office';
import type { Night } from './night';
import { atCampReveal } from './parking';

const BOX: Stuff = { density: 110, bounce: 0.1, friction: 0.7 };
const GLASS: Stuff = { density: 900, bounce: 0.1, friction: 0.5 };
const FULL_TIN: Stuff = { ...TIN, density: 900 };

type Kind = 'cereal' | 'oats' | 'wine' | 'whiskey' | 'corn' | 'beans' | 'tuna' | 'ham';
const KINDS: Record<Kind, { box?: V3; cylinder?: [number, number]; high: number; material: Stuff; knocks: Knocks }> = {
  cereal: { box: CEREAL, high: CEREAL[1], material: BOX, knocks: 'paper' },
  oats: { cylinder: [OATS.r, OATS.high], high: OATS.high, material: FULL_TIN, knocks: 'tin' },
  wine: { cylinder: [WINE.r, WINE.high], high: WINE.high, material: GLASS, knocks: 'bottle' },
  whiskey: { box: WHISKEY, high: WHISKEY[1], material: GLASS, knocks: 'bottle' },
  corn: { cylinder: [0.038, 0.112], high: 0.112, material: FULL_TIN, knocks: 'tin' },
  beans: { cylinder: [0.038, 0.112], high: 0.112, material: FULL_TIN, knocks: 'tin' },
  tuna: { cylinder: [0.0445, 0.054], high: 0.054, material: FULL_TIN, knocks: 'tin' },
  ham: { box: [0.12, 0.17, 0.06], high: 0.17, material: FULL_TIN, knocks: 'tin' },
};
/** A row on a board: shelf 0 is behind the counter, 1 in the lobby. Metres from the left end, between two, and out from the wall. */
interface Row { kind: Kind; shelf: number; board: number; from: number; step: number; count: number; out: number }
const ROWS: Row[] = [
  { kind: 'wine', shelf: 0, board: 1, from: 0.44, step: 0, count: 1, out: 0.19 },
  { kind: 'whiskey', shelf: 0, board: 2, from: 0.96, step: 0, count: 1, out: 0.19 },
  { kind: 'whiskey', shelf: 0, board: 0, from: 0.65, step: 0, count: 1, out: 0.19 },
  { kind: 'wine', shelf: 0, board: 3, from: 1.12, step: 0, count: 1, out: 0.19 },
  { kind: 'cereal', shelf: 1, board: 0, from: 0.22, step: 0.53, count: 3, out: 0.25 },
  { kind: 'ham', shelf: 1, board: 1, from: 0.12, step: 0.20, count: 2, out: 0.26 },
  { kind: 'tuna', shelf: 1, board: 1, from: 0.47, step: 0.123, count: 5, out: 0.20 },
  { kind: 'corn', shelf: 1, board: 1, from: 1.09, step: 0.105, count: 4, out: 0.26 },
  { kind: 'oats', shelf: 1, board: 2, from: 0.18, step: 0.42, count: 2, out: 0.2 },
  { kind: 'beans', shelf: 1, board: 2, from: 0.83, step: 0.107, count: 6, out: 0.22 },
];
const SEEN = 26;
/** Keeps the shape for the hands, and draws nothing. */
const UNSEEN = new MeshBasicMaterial({ visible: false });

/**
 * The goods on the shelves of the office. Each one is a loose thing, but as long as it stands where it was put, all of
 * them are drawn together, in one go for each paint.
 */
export function addGoods(area: Area, office: Object3D, night?: Night) {
  office.updateWorldMatrix(true, false);
  const [[, , turn]] = THINGS.office;
  const stock = new Map<Kind, Prop[]>();
  const numbers = new Map<Kind, number>();
  ROWS.forEach(({ kind, shelf, board, from, step, count, out }, r) => {
    const { box, cylinder, material, knocks, high: tall } = KINDS[kind];
    if (!stock.has(kind)) stock.set(kind, []);
    for (let i = 0; i < count; i++) {
      const { at, turn: way } = onShelf(shelf, board, from + i * step, out + 0.008 * Math.sin(i * 7 + r * 3));
      const n = (numbers.get(kind) ?? 0) + 1;
      numbers.set(kind, n);
      const place = office.localToWorld(new Vector3(...at));
      place.y += tall / 2 + 0.0005;
      stock.get(kind)!.push(area.prop({
        name: `store_${kind}_${n}`, tag: kind, dress: kind as LookName, box, cylinder, at: place.toArray(), color: 0xffffff, material, knocks,
        turn: [0, turn + way + 5 * Math.sin(i * 5 + r), 0],
      }));
    }
  });
  const group = new Group();
  area.scene.add(group);
  const middle = new Vector3().setFromMatrixPosition(office.matrixWorld);
  for (const [kind, props] of stock) {
    const first = props[0].mesh as Mesh;
    const paint = first.material as Material;
    for (const prop of props) {
      const mesh = prop.mesh as Mesh;
      if (mesh.material instanceof MeshLambertMaterial) night?.lightOffice(mesh.material);
    }
    const shelf = new InstancedMesh(first.geometry, paint, props.length);
    shelf.name = `stock_${kind}`;
    shelf.instanceMatrix.setUsage(DynamicDrawUsage);
    group.add(shelf);
    const resting = props.map((prop, i) => {
      const mesh = prop.mesh as Mesh;
      mesh.updateMatrix();
      shelf.setMatrixAt(i, mesh.matrix);
      const individual = mesh.material;
      mesh.material = UNSEEN;
      return { prop, mesh, individual, pose: mesh.matrix.clone() };
    });
    shelf.computeBoundingSphere();
    const release = (i: number) => {
      if (i < 0) return;
      const { mesh, individual } = resting[i];
      mesh.material = individual;
      const last = resting.pop()!;
      if (i < resting.length) {
        resting[i] = last;
        shelf.setMatrixAt(i, last.pose);
        shelf.instanceMatrix.needsUpdate = true;
      }
      shelf.count = resting.length;
    };
    for (const one of resting) area.whenGone(one.prop, () => release(resting.indexOf(one)));
    area.onUpdate(() => {
      for (let i = resting.length - 1; i >= 0; i--) {
        const { prop, mesh } = resting[i];
        if (prop.held || !prop.body.isEnabled() || mesh.position.distanceToSquared(prop.home) >= 0.004 ** 2
          || mesh.quaternion.angleTo(prop.homeTurn) >= 0.02) release(i);
      }
    });
  }
  area.onPreview(() => {
    const eyes = area.eyes();
    group.visible = !atCampReveal(eyes) && eyes.distanceToSquared(middle) < SEEN ** 2;
  });
}
