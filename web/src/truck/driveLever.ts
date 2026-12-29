import { Hinge } from '../engine/parts';

export const FORWARD_DETENT = 0.12;
export const REVERSE_DETENT = -0.10;
const BACK = -0.42;

/** The central detent is zero, with the original gas throw on its forward side. */
export class DriveLever extends Hinge {
  protected override lowStop = BACK;

  reverse() {
    if (!this.refuse()) this.moveTo(this.value < REVERSE_DETENT ? 0 : BACK);
  }

  override click() {
    if (!this.refuse()) this.moveTo(Math.abs(this.value) > FORWARD_DETENT ? 0 : 1);
  }

  protected override letGo() {
    if (this.value < REVERSE_DETENT) this.moveTo(BACK);
    else if (this.value <= FORWARD_DETENT) this.moveTo(0);
  }
}
