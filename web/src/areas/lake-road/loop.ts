import { Mesh, type BufferGeometry, type Fog, type Material, type Object3D } from 'three';
import type { Area } from '../../engine/area';
import { GORGE_ZONE, LAKE_ZONE, LOOP, PIECE } from './layout';

/** How far behind the player a piece is taken away and put down again in front. */
const BEHIND = 96;
/** Where the pieces are made: a multiple of LOOP, away from the gorge. */
export const MADE = LOOP;

const plain = (z: number) => (z < GORGE_ZONE[1] || z > GORGE_ZONE[0]) && z > LAKE_ZONE[0];

/**
 * The plain road, which is as long as it has to be. It is made once, from MADE to MADE + LOOP, in pieces. A piece that lies
 * well behind the player goes to the front, a whole LOOP further on.
 */
export class RoadLoop {
  private pieces: { object: Object3D; middle: number }[] = [];

  constructor(private area: Area) { area.onUpdate(() => this.update()); }

  /** `key` counts the pieces from z = 0. */
  add(key: number, geometry: BufferGeometry, material: Material, order: number) {
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    this.area.scene.add(mesh);
    this.pieces.push({ object: mesh, middle: (key + 0.5) * PIECE });
  }

  private update() {
    const { z } = this.area.game.player.head();
    const { far } = this.area.scene.fog as Fog;
    for (const { object, middle } of this.pieces) {
      // The furthest south that it can lie without being too far behind.
      const times = Math.floor((z + BEHIND - middle) / LOOP);
      const at = middle + times * LOOP;
      object.position.z = times * LOOP;
      object.visible = plain(at) && z - at < Math.min(far, LOOP - BEHIND) + PIECE;
    }
  }
}
