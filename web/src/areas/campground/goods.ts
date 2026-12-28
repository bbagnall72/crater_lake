import { BufferAttribute, BufferGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, Vector3, type Material, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import { TIN, type Material as Stuff, type Prop } from '../../engine/physics';
import type { Knocks } from '../../engine/knock';
import type { LookName } from '../../looks';
import { CEREAL, OATS, WHISKEY, WINE } from '../../objects/store';
import { THINGS } from './layout';
import { onShelf } from './models/office';
import type { Night } from './night';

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
interface Row { kind: Kind; shelf: number; board: number; from: number; step: number; count: number; out: number; /** So many on top of each other. */ high?: number }
const ROWS: Row[] = [
  { kind: 'cereal', shelf: 0, board: 0, from: 0.14, step: 0.215, count: 3, out: 0.2 },
  { kind: 'oats', shelf: 0, board: 0, from: 0.79, step: 0.125, count: 5, out: 0.2 },
  { kind: 'corn', shelf: 0, board: 1, from: 0.09, step: 0.092, count: 5, out: 0.2, high: 2 },
  { kind: 'beans', shelf: 0, board: 1, from: 0.6, step: 0.092, count: 4, out: 0.2, high: 2 },
  { kind: 'ham', shelf: 0, board: 1, from: 1.01, step: 0.14, count: 3, out: 0.2 },
  { kind: 'wine', shelf: 0, board: 2, from: 0.09, step: 0.105, count: 6, out: 0.2 },
  { kind: 'whiskey', shelf: 0, board: 2, from: 0.78, step: 0.13, count: 5, out: 0.2 },
  { kind: 'cereal', shelf: 1, board: 0, from: 0.16, step: 0.23, count: 6, out: 0.25 },
  { kind: 'ham', shelf: 1, board: 1, from: 0.12, step: 0.15, count: 4, out: 0.26 },
  { kind: 'tuna', shelf: 1, board: 1, from: 0.72, step: 0.105, count: 3, out: 0.26, high: 3 },
  { kind: 'corn', shelf: 1, board: 1, from: 1.05, step: 0.1, count: 4, out: 0.26, high: 2 },
  { kind: 'oats', shelf: 1, board: 2, from: 0.12, step: 0.13, count: 5, out: 0.2 },
  { kind: 'whiskey', shelf: 1, board: 2, from: 0.83, step: 0.14, count: 2, out: 0.2 },
  { kind: 'wine', shelf: 1, board: 2, from: 1.12, step: 0.11, count: 3, out: 0.2 },
];
/** Metres that something has to move to be drawn on its own. */
const MOVED = 0.004;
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
  const stock = new Stock(area, night);
  const numbers = new Map<Kind, number>();
  ROWS.forEach(({ kind, shelf, board, from, step, count, out, high = 1 }, r) => {
    const { box, cylinder, material, knocks, high: tall } = KINDS[kind];
    for (let i = 0; i < count; i++) for (let k = 0; k < high; k++) {
      const { at, turn: way } = onShelf(shelf, board, from + i * step, out + 0.008 * Math.sin(i * 7 + r * 3));
      const n = (numbers.get(kind) ?? 0) + 1;
      numbers.set(kind, n);
      const place = office.localToWorld(new Vector3(...at));
      place.y += tall / 2 + 0.0005 + k * (tall + 0.0005);
      stock.add(area.prop({
        name: `store_${kind}_${n}`, tag: kind, dress: kind as LookName, box, cylinder, at: place.toArray(), color: 0xffffff, material, knocks,
        turn: [0, turn + way + 5 * Math.sin(i * 5 + r + k * 2), 0],
      }));
    }
  });
  stock.build(new Vector3().setFromMatrixPosition(office.matrixWorld));
}

/** Many loose things drawn as one, until they are touched. */
class Stock {
  private all: { prop: Prop; paint: Material; first: number; count: number; at: Vector3 }[] = [];
  private sheets = new Map<string, { paint: Material; geometry: BufferGeometry[]; count: number; mesh?: Mesh }>();
  private group = new Group();

  constructor(private area: Area, private night?: Night) { area.scene.add(this.group); }

  add(prop: Prop) {
    const mesh = prop.mesh as Mesh;
    const paint = mesh.material as Material & { map?: { uuid: string } };
    if (paint instanceof MeshLambertMaterial) this.night?.lightOffice(paint);
    const key = paint.map?.uuid ?? '';
    let sheet = this.sheets.get(key);
    if (!sheet) this.sheets.set(key, sheet = { paint, geometry: [], count: 0 });
    mesh.updateMatrix();
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrix);
    this.all.push({ prop, paint, first: sheet.count, count: geometry.attributes.position.count, at: mesh.position.clone() });
    sheet.geometry.push(geometry);
    sheet.count += geometry.attributes.position.count;
    mesh.material = UNSEEN;
  }

  build(middle: Vector3) {
    for (const sheet of this.sheets.values()) sheet.mesh = this.join(sheet);
    this.area.onUpdate(() => {
      this.group.visible = this.area.game.player.head().distanceTo(middle) < SEEN;
      if (!this.group.visible) return;
      this.all = this.all.filter((one) => {
        if (!one.prop.held && one.prop.mesh.position.distanceTo(one.at) < MOVED) return true;
        this.release(one);
        return false;
      });
    });
  }

  /** From now on it is drawn on its own. */
  private release({ prop, paint, first, count }: (typeof this.all)[number]) {
    (prop.mesh as Mesh).material = paint;
    const { mesh } = [...this.sheets.values()].find((s) => s.paint === paint || (s.paint as { map?: unknown }).map === (paint as { map?: unknown }).map)!;
    const position = mesh!.geometry.attributes.position as BufferAttribute;
    position.array.fill(0, first * 3, (first + count) * 3); // all in one point: nothing to draw
    position.needsUpdate = true;
  }

  private join({ geometry, paint, count }: { geometry: BufferGeometry[]; paint: Material; count: number }): Mesh {
    const all = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['gloss', 1]] as const) {
      const joined = new Float32Array(count * size);
      let at = 0;
      for (const g of geometry) {
        const part = g.attributes[name];
        if (part) joined.set(part.array, at);
        at += g.attributes.position.count * size;
      }
      all.setAttribute(name, new BufferAttribute(joined, size));
    }
    const indices: number[] = [];
    let first = 0;
    for (const g of geometry) {
      for (const i of g.index!.array) indices.push(first + i);
      first += g.attributes.position.count;
      g.dispose();
    }
    all.setIndex(indices);
    const mesh = new Mesh(all, paint);
    this.group.add(mesh);
    return mesh;
  }
}
