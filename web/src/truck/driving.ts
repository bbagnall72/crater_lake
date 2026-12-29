import { FRONT_WHEEL, REAR_WHEEL } from './shape';

export interface Pose { x: number; z: number; heading: number }
export type FitsRoad = (pose: Pose) => boolean;
export const CAB_SCALE = 1.15;
export const WHEELBASE = (REAR_WHEEL - FRONT_WHEEL) * CAB_SCALE;
export const TURN_RADIUS = 6;
export const TOP_SPEED = 10;
export const REVERSE_SPEED = 1.65;
const REAR = REAR_WHEEL * CAB_SCALE;
const TRAIL = 4;
const SAMPLE = 0.14;
const YAW_RATE = 0.43;

export const angle = (heading: number) => Math.atan2(Math.sin(heading), Math.cos(heading));
const ease = (value: number, goal: number, step: number) => value + Math.max(-step, Math.min(step, goal - value));

/** Roll the rear axle through an arc. The cab is measured from a point ahead of that axle. */
export function roll(pose: Pose, metres: number, steer: number): Pose {
  const turn = metres * steer / TURN_RADIUS;
  const mid = pose.heading + turn / 2;
  const heading = angle(pose.heading + turn);
  const chord = Math.abs(turn) < 1e-5 ? metres : metres * Math.sin(turn / 2) / (turn / 2);
  return {
    x: pose.x + REAR * (Math.sin(pose.heading) - Math.sin(heading)) - chord * Math.sin(mid),
    z: pose.z + REAR * (Math.cos(pose.heading) - Math.cos(heading)) - chord * Math.cos(mid),
    heading,
  };
}

interface Track { from: Pose; to: Pose; length: number; steer?: number }
export interface Manoeuvre { metres: number; steer: number }

export class Driving {
  speed = 0;
  steer = 0;
  distance = 0;
  jammed = 0;
  slip = false;
  private tracks: Track[] = [];
  private trail = 0;
  private backing = false;
  private escape = 0;

  constructor(public pose: Pose, private fits: FitsRoad) {}

  sync(pose: Pose) {
    if (pose.x === this.pose.x && pose.z === this.pose.z && pose.heading === this.pose.heading) return;
    this.pose = pose;
    this.trail = this.jammed = this.escape = 0;
    this.tracks.length = 0;
    this.backing = this.slip = false;
  }

  private remember(to: Pose, length: number, steer?: number) {
    this.tracks.push({ from: this.pose, to, length, steer });
    this.trail += Math.abs(length);
    while (this.trail > TRAIL && this.tracks.length > 1) this.trail -= Math.abs(this.tracks.shift()!.length);
    this.pose = to;
    this.distance += length;
  }

  /** The original lane follower supplies its pose here, so its trail also works in reverse. */
  follow(next: Pose, metres: number) {
    if (!this.fits(next)) {
      this.jam(1);
      return false;
    }
    if (metres) this.remember(next, metres);
    return true;
  }

  private jam(direction: number) {
    this.jammed = direction;
    this.speed = 0;
    this.escape = 0;
    this.slip = true;
  }

  private retrace(metres: number) {
    while (metres > 1e-5 && this.tracks.length) {
      const last = this.tracks[this.tracks.length - 1];
      const undo = Math.min(metres, Math.abs(last.length));
      const step = -Math.sign(last.length) * undo;
      const remaining = last.length + step;
      if (Math.abs(remaining) < 1e-5) {
        this.pose = last.from;
        this.tracks.pop();
      } else if (last.steer !== undefined) {
        last.to = this.pose = roll(last.from, remaining, last.steer);
      } else {
        const t = remaining / last.length;
        last.to = this.pose = {
          x: last.from.x + t * (last.to.x - last.from.x),
          z: last.from.z + t * (last.to.z - last.from.z),
          heading: angle(last.from.heading + t * angle(last.to.heading - last.from.heading)),
        };
      }
      last.length = remaining;
      this.distance += step;
      this.trail -= undo;
      this.escape += undo;
      metres -= undo;
    }
  }

  step(dt: number, wish: number, wheel: number, limit = Infinity, exact = false) {
    const direction = Math.sign(wish);
    this.slip = this.jammed !== 0 && direction === this.jammed;
    if (this.jammed && direction === -this.jammed && this.tracks.length) this.backing = true;
    if (this.backing && direction === this.jammed) wish = 0;
    if (this.jammed && !this.backing && (this.slip || !direction)) wish = 0;
    const steer = Math.max(-1, Math.min(1, wheel));
    this.steer = exact ? steer : ease(this.steer, steer, 1.9 * dt);
    const goal = wish * this.speed < 0 ? 0 : wish;
    this.speed = ease(this.speed, goal, (Math.abs(goal) > Math.abs(this.speed) ? 2 : 3) * dt);
    let travel = Math.min(Math.abs(this.speed) * dt, limit);
    if (this.backing) {
      this.retrace(travel);
      if (this.slip && this.speed === 0) this.backing = false;
      if (this.escape >= 1.25 || !this.tracks.length) {
        this.jammed = 0;
        this.backing = false;
      }
      return;
    }
    const motion = Math.sign(this.speed);
    const turning = Math.min(1, YAW_RATE * TURN_RADIUS / Math.max(0.01, Math.abs(this.speed)));
    for (; travel > 1e-6; travel -= SAMPLE) {
      const step = motion * Math.min(travel, SAMPLE);
      const steering = this.steer * turning;
      const next = roll(this.pose, step, steering);
      if (!this.fits(next)) {
        this.jam(motion);
        break;
      }
      this.remember(next, step, steering);
      this.jammed = 0;
    }
  }
}
