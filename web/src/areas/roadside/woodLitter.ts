import { Vector3 } from 'three';
import type { Area } from '../../engine/area';
import type { Prop } from '../../engine/physics';
import { Splinters } from '../../engine/splinters';

const LIMIT = 24;
const SMALL = 0.004;

class WoodLitter {
  private pieces = new Map<Prop, number>();
  private splinters: Splinters;
  private forward = new Vector3();
  private offset = new Vector3();

  constructor(private area: Area) { this.splinters = new Splinters(area); }

  add(piece: Prop, volume: number) {
    this.pieces.set(piece, volume);
    this.area.whenGone(piece, () => this.pieces.delete(piece));
  }

  makeRoom() {
    if (this.pieces.size < LIMIT) return true;
    const { player } = this.area.game;
    const head = player.head();
    player.camera.getWorldDirection(this.forward);
    let oldest: Prop | undefined;
    for (const [piece, volume] of this.pieces) {
      this.offset.subVectors(piece.mesh.position, head);
      // Wider than the central view, with room for the length of a board near the player.
      if (!piece.mesh.parent || piece.held || this.offset.lengthSq() < 0.64 || this.offset.dot(this.forward) > 0.55 * this.offset.length()) continue;
      oldest ??= piece;
      if (volume <= SMALL) { oldest = piece; break; }
    }
    if (!oldest) return false;
    this.area.remove(oldest);
    return true;
  }

  fly(at: Vector3, count: number, direction: Vector3, floor: number, seconds: number) {
    this.splinters.fly(at, count, direction, Math.max(0, floor), seconds);
  }
}

const litter = new WeakMap<Area, WoodLitter>();
export function woodLitter(area: Area) {
  let wood = litter.get(area);
  if (!wood) litter.set(area, wood = new WoodLitter(area));
  return wood;
}
