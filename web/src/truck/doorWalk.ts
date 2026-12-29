import { Vector3, type Object3D } from 'three';
import type { Player } from '../engine/player';

/** A front door has to clear the opening before the player can walk through it. */
export const DOOR_OPEN = 0.5;

/** Detects one deliberate forward push through the driver's side opening. */
export class DriverDoorWalk {
  private ready = false;
  private held = 0;
  private direction = 0;
  private side = new Vector3();

  constructor(private player: Player, private truck: Object3D) {}

  beside() {
    const at = this.truck.worldToLocal(this.player.feet());
    return at.x < -0.7 && at.x > -1.55 && at.z > -0.95 && at.z < 0.35 && Math.abs(at.y) < 0.4;
  }

  reset() {
    this.ready = false;
    this.held = 0;
  }

  /** Positive is into the cab, negative is out, and zero means the opening is unavailable. */
  update(dt: number, direction: -1 | 0 | 1) {
    const { player, truck } = this;
    const { push } = player;
    if (push.lengthSq() === 0) this.ready = true;
    if (direction !== this.direction) this.held = 0;
    this.direction = direction;
    if (!(this.ready && direction && !player.locked && push.lengthSq() > 0.36)) {
      this.held = 0;
      return false;
    }
    const forward = -player.fromHead(player.head().add(push)).z;
    const across = this.side.setFromMatrixColumn(truck.matrixWorld, 0).normalize().dot(push);
    this.held = forward > 0.6 && across * direction > 0.6 ? this.held + dt : 0;
    if (this.held < (direction > 0 ? 0.22 : 0.45)) return false;
    this.reset();
    return true;
  }
}
