import { Group, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { Grip, Handle } from '../hands';
import type { Effect } from '../sound';
import { turnOf } from '../shapes';

/** Half the thickness of a fingertip. */
const FINGER = 0.007;
/** A finger that is this far beside the button still catches it. */
const BESIDE = 0.01;
/** Deeper behind the button than this, the finger has not pressed it but come from somewhere else. */
const THROUGH = 0.06;
const SPRING = 45;

export interface ButtonOptions {
  name: string;
  at: V3;
  /** Degrees about x, y and z. The button is pressed against its own z axis. */
  turn?: V3;
  parent?: Object3D;
  /** Width and height. */
  size: [number, number];
  /** Metres it goes in. */
  travel?: number;
  on?: boolean;
  /** Only a fingertip presses it, and a hand that closes there means something else: for a button on a thing that is carried. */
  fingerOnly?: boolean;
  sounds?: { in?: Effect; out?: Effect };
  onChange(on: boolean): void;
}

/**
 * A push button that stays in when it is pressed, and comes out again when it is pressed once more. A fingertip pushes it, and
 * it goes along with the finger. Closing the hand on it works too. Hang its looks in `cap`.
 */
export class Button implements Handle {
  meshes: Object3D[];
  cap = new Group();
  on: boolean;
  private place: Group;
  private travel: number;
  private ready = true;
  private controlPoint = new Vector3();

  constructor(private area: Area, readonly options: ButtonOptions) {
    this.on = options.on ?? false;
    this.travel = options.travel ?? 0.008;
    this.place = area.group(options.at, 0, options.parent);
    this.place.quaternion.copy(turnOf(options.turn));
    this.place.add(this.cap);
    this.cap.position.z = this.rest;
    this.meshes = [this.cap];
    area.handles.push(this);
    area.fingerControls.push((tip, reach) => this.place.worldToLocal(this.controlPoint.copy(tip)).lengthSq() < reach * reach);
    area.register(options.name, this);
    area.onUpdate((dt) => this.update(dt));
  }

  /** How far out it stays when nobody touches it. */
  private get rest() { return this.on ? this.travel * 0.4 : this.travel; }

  position() { return this.place.getWorldPosition(new Vector3()); }
  distance(at: Vector3, measureUnavailable = false) { return this.options.fingerOnly && !measureUnavailable ? Infinity : Math.max(0, at.distanceTo(this.position()) - 0.02); }

  /** A hand that closes on it has pressed it. */
  grab(hand: Object3D): Grip {
    this.press(hand);
    return { recordValue: () => Number(this.on), update: () => { this.cap.position.z = 0; }, release() {} };
  }

  click() {
    this.cap.position.z = 0;
    this.press(null);
  }

  private press(hand: Object3D | null) {
    this.on = !this.on;
    const { sounds } = this.options;
    this.area.sound.play((this.on ? sounds?.in : sounds?.out) ?? 'click', this.place);
    this.area.game.player.pulse(hand, 0.8, 35);
    this.options.onChange(this.on);
  }

  private update(dt: number) {
    const { size: [wide, high] } = this.options;
    let pushed = this.rest;
    for (const hand of this.area.game.player.hands) {
      const tip = hand.grip || hand.carrying ? null : hand.fingertip();
      if (!tip) continue;
      const { x, y, z } = this.place.worldToLocal(tip);
      if (Math.abs(x) > wide / 2 + BESIDE || Math.abs(y) > high / 2 + BESIDE || z < -THROUGH || z - FINGER > this.travel) continue;
      pushed = Math.min(pushed, Math.max(0, z - FINGER));
      if (pushed > 0 || !this.ready) continue;
      this.ready = false;
      this.press(hand.hold);
    }
    // The finger has to come back before it counts again.
    if (pushed >= this.travel * 0.4 - 1e-6) this.ready = true;
    const now = this.cap.position.z;
    this.cap.position.z = pushed < now ? pushed : now + (pushed - now) * Math.min(1, SPRING * dt);
  }
}
