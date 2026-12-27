import { Mesh, type BufferGeometry, type Fog, type Material, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import { FOREST, GORGE_ZONE, LAKE_ZONE, LOOP, PIECE } from './layout';

/** How far behind the player a piece is taken away and put down again in front. */
export const BEHIND = 96;
/** Where the pieces are made: a multiple of LOOP, away from the gorge. */
export const MADE = LOOP;

const plain = (z: number) => (z < GORGE_ZONE[1] || z > GORGE_ZONE[0]) && z > LAKE_ZONE[0] && z < FOREST;

/**
 * A plain road, which is as long as it has to be. A stretch of it is made once, in pieces: for the forest from MADE to
 * MADE + LOOP. A piece that lies well behind the player goes to the front, the whole stretch further on. `shown` says where
 * there is such a road.
 */
export class RoadLoop {
  private pieces: { object: Object3D; middle: number }[] = [];

  private long: number;
  private shown: (z: number) => boolean;

  constructor(private area: Area, { long = LOOP, shown = plain }: { long?: number; shown?: (z: number) => boolean } = {}) {
    [this.long, this.shown] = [long, shown];
    area.onUpdate(() => this.update());
  }

  /** `key` counts the pieces from z = 0. */
  add(key: number, geometry: BufferGeometry, material: Material, order: number) {
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    this.area.scene.add(mesh);
    this.pieces.push({ object: mesh, middle: (key + 0.5) * PIECE });
    return mesh;
  }

  private update() {
    const { long, shown } = this;
    const { z } = this.area.game.player.head();
    const { far } = this.area.scene.fog as Fog;
    for (const { object, middle } of this.pieces) {
      // The furthest south that it can lie without being too far behind.
      const times = Math.floor((z + BEHIND - middle) / long);
      const at = middle + times * long;
      object.position.z = times * long;
      object.visible = shown(at) && z - at < Math.min(far, long - BEHIND) + PIECE;
    }
  }
}
