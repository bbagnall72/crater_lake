import { Mesh, type BufferGeometry, type Fog, type Material, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import { FOREST, GORGE_ZONE, LAKE_ZONE, LOOP, PIECE } from './layout';

/** How far behind the player a piece is taken away and put down again in front. */
export const BEHIND = 162;
/** Where the pieces are made: a multiple of LOOP, away from the gorge. */
export const MADE = LOOP;

const plain = (z: number) => (z < GORGE_ZONE[1] || z > GORGE_ZONE[0]) && z > LAKE_ZONE[0] && z < FOREST;

/**
 * A plain road, which is as long as it has to be. A stretch of it is made once, in pieces: for the forest from MADE to
 * MADE + LOOP. A piece that lies well behind the player goes to the front, the whole stretch further on. `shown` says where
 * there is such a road.
 */
export class RoadLoop {
  private pieces: { copies: Mesh[]; middle: number; geometry: BufferGeometry; distant?: BufferGeometry }[] = [];

  private long: number;
  private parent: Object3D;
  private shown: (z: number) => boolean;

  constructor(private area: Area, { long = LOOP, shown = plain, parent = area.scene }: { long?: number; shown?: (z: number) => boolean; parent?: Object3D } = {}) {
    [this.long, this.shown, this.parent] = [long, shown, parent];
    area.onUpdate(() => this.update());
  }

  /** `key` counts the pieces from z = 0. */
  add(key: number, geometry: BufferGeometry, material: Material, order: number, distant?: BufferGeometry) {
    const copies = [new Mesh(geometry, material), new Mesh(geometry, material)];
    for (const mesh of copies) {
      mesh.renderOrder = order;
      this.parent.add(mesh);
    }
    this.pieces.push({ copies, middle: (key + 0.5) * PIECE, geometry, distant });
  }

  private update() {
    const { long, shown } = this;
    const { x, z } = this.area.game.player.head();
    const { far } = this.area.scene.fog as Fog;
    const ahead = Math.min(far, long - 72);
    for (const { copies, middle, geometry, distant } of this.pieces) {
      // The two ends of the window can use the same piece. They share buffers and material.
      const times = Math.floor((z + BEHIND + PIECE / 2 - middle) / long);
      for (let i = 0; i < copies.length; i++) {
        const object = copies[i];
        const offset = (times - i) * long;
        const at = middle + offset;
        object.visible = shown(at) && z - at < ahead + PIECE / 2;
        if (object.visible) {
          object.position.z = offset;
          if (distant) object.geometry = x * x + (z - at) ** 2 < 46 ** 2 ? geometry : distant;
        }
      }
    }
  }
}
