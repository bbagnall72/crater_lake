import { Group, Quaternion, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { Grip, Handle } from '../hands';
import type { Mover } from '../physics';
import type { Effect } from '../sound';
import { Feel } from './motion';

const SPEED = 1.6; // full movements a second when it moves by itself
const FOLLOW = 5; // and at most when a hand pulls it
const OPEN_AT = 0.9;
const CLOSED_AT = 0.1;
/** Further than this and it is no longer shut. */
const AJAR = 0.03;
const HANDLE_REACH = 0.05;
/** A hand this far behind a handle is on the other side of the door. */
const BEHIND = 0.08;

export interface MechanismOptions {
  name: string;
  /** The hinge line, or where a slider starts. */
  at: V3;
  parent?: Object3D;
  /** Degrees about the vertical axis. */
  turn?: number;
  /** Where it starts: 0 is closed, 1 is open. */
  start?: number;
  locked?: boolean;
  /** 0 to 1: how heavy it feels. A heavy lever moves slowly, squeaks and buzzes in the hand. */
  heavy?: number;
  /** Goes back to closed when let go, like a spring. */
  returns?: boolean;
  onOpen?(): void;
  onClose?(): void;
  /** Someone tried it while it was locked. */
  onLocked?(): void;
  /** While it is shut only this place on `part` can be taken hold of. */
  handle?: V3;
  /** The way out from `part`. Then only a hand on that side reaches `handle`, and not one behind the door. */
  outward?: V3;
  /** Its own sounds instead of the usual ones: when it leaves its place, is all the way open, and is shut again. */
  sounds?: { start?: Effect; open?: Effect; close?: Effect; move?: Effect };
  /** The player walks through it: `open` when it is not shut, as with a car door that swings toward them. */
  ghost?: 'open' | 'always';
}

/**
 * A door, lid, drawer or lever. Add its visible, solid parts to `part`:
 *   const door = area.hinge({...}); area.solid({ parent: door.part, ... });
 */
export abstract class Mechanism implements Handle {
  part = new Group();
  meshes = [this.part];
  locked: boolean;
  /** 0 is closed, 1 is open. */
  value: number;
  held = false;
  protected speed = SPEED;
  protected wish: number | null = null;
  private wasOpen: boolean;
  private ajar: boolean;
  protected base = new Group();
  private mover: Mover;
  private feel: Feel | null;

  constructor(protected area: Area, protected options: MechanismOptions) {
    this.base.position.set(...options.at);
    this.base.rotation.y = ((options.turn ?? 0) * Math.PI) / 180;
    (options.parent ?? area.scene).add(this.base);
    this.base.add(this.part);
    this.locked = options.locked ?? false;
    this.value = options.start ?? 0;
    this.wasOpen = this.value > 0.5;
    this.ajar = this.value > AJAR;
    this.mover = area.mover(this.part);
    const { sounds } = options;
    this.feel = sounds && !sounds.move ? null : new Feel(area, this.part, sounds?.move ?? (options.heavy ? 'squeak' : 'tick'), options.heavy ? 0.12 : 0.25);
    if (options.ghost) void area.until(() => true).then(() => area.physics.setGhost(this.mover, options.ghost === 'always' || this.ajar));
    area.handles.push(this);
    area.register(options.name, this);
    area.onUpdate((dt) => this.update(dt));
  }

  get open() { return this.wasOpen; }

  /** Moves by itself to 0 (closed), 1 (open) or anything in between, locked or not. */
  moveTo(value: number) {
    this.wish = value;
  }

  distance(at: Vector3) {
    const { handle, outward } = this.options;
    if (handle && !this.ajar) {
      const place = new Vector3(...handle);
      if (outward && this.part.worldToLocal(at.clone()).sub(place).dot(new Vector3(...outward)) < -BEHIND) return Infinity;
      return Math.max(0, at.distanceTo(this.part.localToWorld(place)) - HANDLE_REACH);
    }
    return Math.min(Infinity, ...this.mover.colliders.map((c) => at.distanceTo(c.projectPoint(at, true)!.point as Vector3)));
  }

  click() {
    if (this.refuse()) return;
    this.moveTo(this.value > 0.5 ? 0 : 1);
    if (this.options.returns) void this.area.wait(0.9).then(() => this.moveTo(0));
  }

  grab(hand: Object3D): Grip {
    if (this.refuse()) return { update() {}, release() {} };
    this.held = true;
    this.wish = null;
    const from = this.value - this.measure(hand);
    return {
      on: this.part,
      at: this.gripPoint(hand),
      update: (dt) => {
        const most = FOLLOW * (1 - 0.85 * (this.options.heavy ?? 0)) * dt;
        const step = Math.max(-most, Math.min(most, this.wrap(from + this.measure(hand) - this.value)));
        const before = this.value;
        this.value = Math.max(0, Math.min(1, before + step));
        this.feel?.moved(this.value - before, hand);
      },
      release: () => {
        this.held = false;
        if (this.options.returns || (this.options.handle && this.value < CLOSED_AT)) this.moveTo(0);
      },
    };
  }

  protected gripPoint(hand: Object3D) {
    const { handle } = this.options;
    if (handle && !this.ajar) return new Vector3(...handle);
    const at = hand.getWorldPosition(new Vector3());
    let nearest = at;
    let distance = Infinity;
    for (const collider of this.mover.colliders) {
      const point = new Vector3().copy(collider.projectPoint(at, true)!.point as Vector3);
      const gap = point.distanceToSquared(at);
      if (gap < distance) [nearest, distance] = [point, gap];
    }
    return this.part.worldToLocal(nearest);
  }

  /** How far along the movement a hand is. */
  protected abstract measure(hand: Object3D): number;
  protected abstract show(value: number): void;
  protected wrap(difference: number) { return difference; }

  protected refuse() {
    if (!this.locked) return false;
    this.area.sound.play('thud', this.part);
    this.options.onLocked?.();
    return true;
  }

  private update(dt: number) {
    if (this.wish !== null) {
      const left = this.wish - this.value;
      this.value += Math.max(-this.speed * dt, Math.min(this.speed * dt, left));
      if (Math.abs(left) < 1e-4) this.wish = null;
    }
    this.show(this.value);
    const { sounds, ghost } = this.options;
    if (this.ajar !== this.value > (this.ajar ? AJAR / 3 : AJAR)) {
      this.ajar = !this.ajar;
      const effect = this.ajar ? sounds?.start : sounds?.close;
      if (effect) this.area.sound.play(effect, this.part);
      if (ghost === 'open') this.area.physics.setGhost(this.mover, this.ajar);
    }
    if (!this.wasOpen && this.value > OPEN_AT) {
      this.wasOpen = true;
      if (!sounds || sounds.open) this.area.sound.play(sounds?.open ?? 'creak', this.part);
      this.options.onOpen?.();
    } else if (this.wasOpen && this.value < CLOSED_AT) {
      this.wasOpen = false;
      if (!sounds) this.area.sound.play('thud', this.part);
      this.options.onClose?.();
    }
  }
}

export interface HingeOptions extends MechanismOptions {
  /** The line it turns about. A door uses y, a lid or lever x or z. */
  axis: 'x' | 'y' | 'z';
  /** Degrees from closed to open. Negative turns the other way. */
  degrees: number;
  /** For a short lever that is pulled: the way and the distance the hand has to go, however it goes round. */
  pull?: V3;
}

export class Hinge extends Mechanism {
  constructor(area: Area, private hinge: HingeOptions) {
    super(area, hinge);
    this.show(this.value);
  }

  protected measure(hand: Object3D) {
    const at = this.base.worldToLocal(hand.getWorldPosition(new Vector3()));
    const { x, y, z } = at;
    if (this.hinge.pull) {
      const way = new Vector3(...this.hinge.pull);
      return at.dot(way) / way.lengthSq();
    }
    const angle = { x: Math.atan2(z, y), y: Math.atan2(x, z), z: Math.atan2(y, x) }[this.hinge.axis];
    return (angle * 180) / Math.PI / this.hinge.degrees;
  }

  protected show(value: number) {
    this.part.rotation[this.hinge.axis] = (value * this.hinge.degrees * Math.PI) / 180;
  }

  protected wrap(difference: number) {
    const circle = Math.abs(360 / this.hinge.degrees);
    return difference - Math.round(difference / circle) * circle;
  }
}

export interface SliderOptions extends MechanismOptions {
  /** Direction and distance from closed to open, in metres. */
  slide: V3;
}

/** A drawer, a sliding door or a platform. */
export class Slider extends Mechanism {
  private way: Vector3;
  constructor(area: Area, options: SliderOptions) {
    super(area, options);
    this.way = new Vector3(...options.slide);
    this.show(this.value);
  }

  protected measure(hand: Object3D) {
    const turn = this.base.getWorldQuaternion(new Quaternion());
    const at = hand.getWorldPosition(new Vector3()).sub(this.base.getWorldPosition(new Vector3())).applyQuaternion(turn.invert());
    return at.dot(this.way) / this.way.lengthSq();
  }

  protected show(value: number) {
    this.part.position.copy(this.way).multiplyScalar(value);
  }
}
