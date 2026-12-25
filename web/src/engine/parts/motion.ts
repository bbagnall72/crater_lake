import { Quaternion, Vector3, type Object3D } from 'three';
import type { Area } from '../area';
import type { Effect } from '../sound';

/** Nearer to the axis than this, going round it cannot be told from a tremble. */
const LEAST_RADIUS = 0.05;
/** Radians after which it is clear whether the hand twists or goes round. */
const DECIDED = 0.25;

/**
 * Measures how far a hand has turned about an axis, in radians, anticlockwise as seen by someone the axis points at.
 * Both ways of turning count: twisting the wrist, and moving the hand round the axis as with a long wrench.
 * With `anyWay` the wrist may also twist about the line the hand points along, wherever that points: nobody holds a
 * controller exactly in line with a screw.
 * `centre` is a function when the thing itself goes somewhere, as a steering wheel does.
 */
export class TurnTracker {
  total = 0;
  private twist = 0;
  private swing = 0;
  private use: 'twist' | 'swing' | null;
  private lastTurn: Quaternion;
  private lastArm: Vector3;

  constructor(private hand: Object3D, private centre: Vector3 | (() => Vector3), private axis: Vector3, only: 'twist' | 'swing' | null = null, private anyWay = false) {
    this.use = only;
    this.lastTurn = this.turn();
    this.lastArm = this.arm();
  }

  /** Call once a frame. Returns how much was added. */
  update(): number {
    const [turn, arm] = [this.turn(), this.arm()];
    const step = turn.clone().multiply(this.lastTurn.invert());
    const about = (axis: Vector3) => 2 * Math.atan2(new Vector3(step.x, step.y, step.z).dot(axis), step.w);
    const inHand = this.anyWay ? about(new Vector3(0, 0, 1).applyQuaternion(turn)) : 0;
    const round = Math.abs(inHand) > Math.abs(about(this.axis)) ? inHand : about(this.axis);
    this.twist += Math.atan2(Math.sin(round), Math.cos(round));
    if (arm.length() > LEAST_RADIUS && this.lastArm.length() > LEAST_RADIUS) {
      this.swing += Math.atan2(new Vector3().crossVectors(this.lastArm, arm).dot(this.axis), this.lastArm.dot(arm));
    }
    [this.lastTurn, this.lastArm] = [turn, arm];
    const larger = Math.abs(this.swing) > Math.abs(this.twist) ? 'swing' : 'twist';
    const now = this[this.use ?? larger];
    if (!this.use && Math.abs(now) > DECIDED) this.use = larger;
    const added = now - this.total;
    this.total = now;
    return added;
  }

  private turn() { return this.hand.getWorldQuaternion(new Quaternion()); }
  private arm() {
    const centre = this.centre instanceof Vector3 ? this.centre : this.centre();
    return this.hand.getWorldPosition(new Vector3()).sub(centre).projectOnPlane(this.axis);
  }
}

/** Sound and buzz that follow a movement: one squeak or tick for every so much of it. */
export class Feel {
  private since = 0;
  private count = 0;

  constructor(private area: Area, private object: Object3D, public effect: Effect, private every: number) {}

  moved(amount: number, hand: Object3D | null) {
    this.since += Math.abs(amount);
    if (this.since < this.every) return;
    this.since = 0;
    // A few pitches in turn, so that it does not sound like a machine.
    this.area.sound.play(this.effect, this.object, [1, 1.12, 0.94, 1.2, 1.05][this.count++ % 5]);
    this.area.game.player.pulse(hand, this.effect === 'tick' ? 0.2 : 0.55, this.effect === 'tick' ? 12 : 35);
  }
}
