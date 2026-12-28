import type { Object3D } from 'three';
import type { Area } from '../area';
import type { Grip } from '../hands';
import { Hinge, type HingeOptions } from './mechanism';

export interface LatchOptions extends HingeOptions {
  /** What it keeps shut. */
  door: Hinge;
  /** Some inside handles release a central lock as they are pulled. */
  unlock?(): void;
}
/** So far it has to be pulled before the door comes free. */
const FREE = 0.85;

/**
 * The handle on the inside of a door. Pulled, it lets the door go, and the same hand can then push the door open. Let go,
 * it springs back. While the door is locked the handle moves and clicks, but the door stays shut.
 */
export class Latch extends Hinge {
  private door: Hinge;
  private unlock?: () => void;

  constructor(area: Area, options: LatchOptions) {
    super(area, { sounds: { move: 'squeak', open: 'latch' }, returns: true, ...options });
    this.door = options.door;
    this.unlock = options.unlock;
    // It hangs on the door, and a hand that could take either means the handle.
    area.handles.splice(area.handles.indexOf(this), 1);
    area.handles.unshift(this);
  }

  override grab(hand: Object3D): Grip {
    const { door } = this;
    if (door.value > 0.05) {
      if (door.locked) this.unlock?.();
      return door.grab(hand);
    }
    const pull = super.grab(hand);
    let push: Grip | null = null;
    return {
      get on() { return (push ?? pull).on; },
      get at() { return (push ?? pull).at; },
      update: (dt) => {
        if (push) { push.update(dt); return; }
        pull.update(dt);
        if (this.value > FREE) {
          if (door.locked) this.unlock?.();
          if (!door.locked) push = door.grab(hand);
        }
      },
      release: () => { push?.release(); pull.release(); },
    };
  }

  /** The whole movement: pull, let the door swing, and let go. An open door is pulled shut. */
  override click() {
    const { door, area } = this;
    if (door.locked) this.unlock?.();
    if (door.value > 0.5) { door.click(); return; }
    this.moveTo(1);
    void area.wait(0.7).then(() => {
      if (!door.locked) door.moveTo(1);
      return area.wait(0.4);
    }).then(() => this.moveTo(0));
  }
}
