import type { Object3D } from 'three';
import { Quaternion, Vector3 } from 'three';
import type { Area } from '../area';
import type { Grip } from '../hands';
import { Mechanism, type MechanismOptions } from './mechanism';
import { Feel, TurnTracker } from './motion';

const ROUND = Math.PI * 2;
/** Radians a second that a hand can turn a light and a very heavy crank. */
const [LIGHT, HEAVY] = [16, 3];

export interface CrankOptions extends MechanismOptions {
  /** The line it turns about: z for a wheel on a wall that faces south, y for one that lies flat. */
  axis: 'x' | 'y' | 'z';
  /** Whole turns from 0 to 1. Negative for clockwise. */
  turns: number;
  /** Called while it turns, with the value from 0 to 1. For lifting a gate or filling a bucket along with it. */
  onTurn?(value: number): void;
  /** Let go, it springs to the nearest of these. A key: off at 0, on at 0.5, and 1 only for as long as it is held there. */
  stops?: number[];
}

/** A winch, valve, well handle or dial. Take hold and go round, or twist the wrist. Let go and take hold again at any time. */
export class Crank extends Mechanism {
  private rub: Feel;
  private shown = NaN;

  constructor(area: Area, private crank: CrankOptions) {
    super(area, crank);
    this.speed = 1.2 / Math.abs(crank.turns);
    this.rub = new Feel(area, this.part, crank.heavy ? 'squeak' : 'tick', 0.5);
    this.shown = this.value; // the area may not be ready for `onTurn` yet
    this.part.rotation[crank.axis] = this.value * crank.turns * ROUND;
  }

  get turns() { return this.crank.turns; }

  /** The line it turns about, in the world. */
  line() {
    const { axis } = this.crank;
    return new Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0).applyQuaternion(this.base.getWorldQuaternion(new Quaternion()));
  }

  grab(hand: Object3D): Grip {
    if (this.refuse()) return { update() {}, release() {} };
    this.held = true;
    this.wish = null;
    const { turns, heavy = 0 } = this.crank;
    const tracker = new TurnTracker(hand, () => this.base.getWorldPosition(new Vector3()), this.line());
    return {
      on: this.part,
      at: this.gripPoint(hand),
      update: (dt) => {
        const most = (LIGHT + (HEAVY - LIGHT) * heavy) * dt;
        const before = this.value;
        const step = Math.max(-most, Math.min(most, tracker.update()));
        this.value = Math.max(0, Math.min(1, before + step / ROUND / turns));
        this.rub.moved((this.value - before) * turns * ROUND, hand);
      },
      release: () => {
        this.held = false;
        if (this.options.returns) this.moveTo(0);
        this.settle();
      },
    };
  }

  click() {
    const { stops } = this.crank;
    if (!stops) return super.click();
    if (this.refuse()) return;
    // From where it rests all the way round, and back to the first stop from anywhere else.
    if (this.value > stops[0] + 0.1) return this.moveTo(stops[0]);
    this.moveTo(1);
    void this.area.wait(1).then(() => this.settle());
  }

  private settle() {
    const { stops } = this.crank;
    if (stops) this.moveTo(stops.reduce((best, stop) => (Math.abs(stop - this.value) < Math.abs(best - this.value) ? stop : best)));
  }

  protected measure() { return 0; }

  protected show(value: number) {
    if (value === this.shown) return;
    this.shown = value;
    this.part.rotation[this.crank.axis] = value * this.crank.turns * ROUND;
    this.crank.onTurn?.(value);
  }
}
