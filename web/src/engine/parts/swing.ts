import RAPIER, { type Shape } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { Hand } from '../hand';
import type { Effect } from '../sound';

export interface SwingBox {
  at: V3;
  box: V3;
}

export type SwingStop = SwingBox | { at: V3; cylinder: [radius: number, height: number] };

export interface SwingOptions extends SwingBox {
  /** Centre of mass relative to the pin. Inertia is per kilogram, in square metres. */
  massAt: V3;
  inertia: number;
  drag: number;
  /** Only a grip can move the leaf. Letting go starts its fall from rest. */
  push?: false;
  /** Radians per second, while driven by a hand or falling. */
  maxSpeed?: number;
  /** A large handle or rack that can be pushed as well as the leaf itself. */
  attachments?: SwingBox[];
  /** A tilted pin, in the door frame. Its sign still follows degrees. */
  pin?: V3;
  seal?: { degrees: number; pull: number };
}

const RAD = Math.PI / 180;
const SKIN = 0.0015;
const MAX_SPEED = 14;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const cuboid = ([x, y, z]: V3) => new RAPIER.Cuboid(x / 2, y / 2, z / 2);

/** Finds the first stop against known static geometry, using the same leaf box as the hand contacts. */
export function swingLimit(at: V3, yaw: number, degrees: number, leaf: SwingBox, stops: SwingStop[]) {
  const origin = new Vector3(...at);
  const base = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw * RAD);
  const axis = new Vector3(1, 0, 0);
  const shape = cuboid(leaf.box);
  const offset = new Vector3(...leaf.at);
  const center = new Vector3();
  const rotation = new Quaternion();
  const fixed = stops.map((stop) => ({
    at: new Vector3(...stop.at),
    shape: 'box' in stop ? cuboid(stop.box) : new RAPIER.Cylinder(stop.cylinder[1] / 2, stop.cylinder[0]),
  }));
  const hits = (angle: number) => {
    rotation.copy(base).multiply(new Quaternion().setFromAxisAngle(axis, Math.sign(degrees) * angle * RAD));
    center.copy(offset).applyQuaternion(rotation).add(origin);
    return fixed.some((stop) => (shape.contactShape(center, rotation, stop.shape, stop.at, identity, SKIN)?.distance ?? Infinity) <= 0);
  };
  for (let hi = 1; hi <= Math.abs(degrees); hi++) {
    if (!hits(hi)) continue;
    let lo = hi - 1;
    for (let i = 0; i < 8; i++) {
      const mid = (lo + hi) / 2;
      if (hits(mid)) hi = mid;
      else lo = mid;
    }
    return Math.sign(degrees) * lo;
  }
  return degrees;
}

const identity = new Quaternion();
function panel({ at, box }: SwingBox) {
  const half = new Vector3(...box).multiplyScalar(0.5);
  return { offset: new Vector3(...at), half, radius: half.length(), shape: cuboid(box) };
}
interface Pose { at: Vector3; turn: Quaternion }
interface Pusher {
  shape: Shape;
  radius: number;
  from: Pose;
  to: Pose;
  drive?: Vector3;
}
const ballShapes = new Map<number, RAPIER.Ball>();
const ball = (radius: number) => {
  if (!ballShapes.has(radius)) ballShapes.set(radius, new RAPIER.Ball(radius));
  return ballShapes.get(radius)!;
};
const samples = new WeakMap<Area, { time: number; poses: Map<Hand, Map<unknown, Pusher>> }>();

function pushers(area: Area) {
  const prev = samples.get(area);
  if (prev?.time === area.time) return prev.poses;
  const poses = new Map<Hand, Map<unknown, Pusher>>();
  for (const hand of area.game.player.hands) {
    if (!hand.source || !hand.hold.visible) continue;
    const palm = hand.hold.getWorldPosition(new Vector3());
    const turn = hand.hold.getWorldQuaternion(new Quaternion());
    const before = prev?.poses.get(hand);
    const tracks = new Map<unknown, Pusher>();
    poses.set(hand, tracks);
    const add = (key: unknown, shape: Shape, radius: number, at: Vector3, turn: Quaternion, drive?: Vector3) => {
      const to = { at, turn };
      const last = before?.get(key)?.to;
      const from = last && last.at.distanceToSquared(at) < 0.35 ** 2 ? last : to;
      tracks.set(key, { shape, radius, from, to, drive });
    };
    add('palm', ball(0.035), 0.035, palm, identity);
    const fingers = hand.look?.contactPoints() ?? [];
    if (!fingers.length) {
      const curled = (hand.source.gamepad?.buttons[1]?.value ?? 0) > 0.5;
      const at = new Vector3(0, curled ? -0.015 : 0, curled ? -0.027 : -0.073).applyQuaternion(turn).add(palm);
      add('fingers', ball(0.025), 0.025, at, identity);
    }
    fingers.forEach(({ at, radius }, i) => add(i, ball(radius), radius, at, identity));
    const carry = hand.carrying;
    if (!carry) continue;
    const { prop } = carry;
    const at = prop.mesh.getWorldPosition(new Vector3());
    const goal = carry.offset.clone().applyQuaternion(turn).add(palm);
    // A carried collider can rest against a kinematic door while its hand continues pushing.
    const lag = !prop.stuck && !prop.fitted ? goal.sub(at) : null;
    const drive = lag?.clone().multiplyScalar(22).clampLength(0, 5);
    if (lag) at.add(lag.clampLength(0, 0.018));
    const facing = prop.mesh.getWorldQuaternion(new Quaternion());
    for (const collider of [prop.collider, ...(prop.walls ?? []), prop.head]) {
      if (!collider || !collider.isEnabled() || collider.isSensor()) continue;
      const offset = new Vector3().copy(collider.translationWrtParent() as Vector3).applyQuaternion(facing).add(at);
      const rotation = facing.clone().multiply(new Quaternion().copy(collider.rotationWrtParent()!));
      const size = collider.halfExtents();
      // Large carried shapes are still narrowed by the exact shape query.
      const radius = size ? Math.hypot(size.x, size.y, size.z) : Math.max(0.12, (collider.radius() ?? 0) + (collider.halfHeight() ?? 0));
      add(collider, collider.shape, radius, offset, rotation, drive);
    }
  }
  samples.set(area, { time: area.time, poses });
  return poses;
}

/** One angular degree of freedom. Contact impulses use the lever arm at the actual contact. */
export class Swing {
  readonly axis: Vector3;
  readonly limit: number;
  velocity = 0;
  private blockers: Swing[] = [];
  private mass: Vector3;
  private panel: ReturnType<typeof panel>;
  private panels: ReturnType<typeof panel>[];
  private sweptRadius: number;
  private point = new Vector3();
  private origin = new Vector3();
  private axisWorld = new Vector3();
  private frame = new Quaternion();
  private rotation = new Quaternion();
  private leaf = new Vector3();
  private local = new Vector3();
  private pusher = new Vector3();
  private turn = new Quaternion();
  private arm = new Vector3();
  private moving = new Vector3();
  private correction = new Vector3();
  private inverse = new Quaternion();
  private nearby: Pusher[] = [];
  private lastAngle = NaN;

  constructor(private area: Area, private base: Object3D, private part: Object3D, axis: Vector3,
    degrees: number, private options: SwingOptions, private sounds: { open?: Effect; close?: Effect }) {
    this.axis = new Vector3(...(options.pin ?? axis.toArray())).normalize().multiplyScalar(Math.sign(degrees));
    this.limit = Math.abs(degrees) * RAD;
    this.mass = new Vector3(...options.massAt);
    this.panel = panel(options);
    this.panels = [this.panel, ...(options.attachments ?? []).map(panel)];
    this.sweptRadius = Math.max(...this.panels.map(({ offset, radius }) => offset.length() + radius));
  }

  blocks(other: Swing) { this.blockers.push(other); }

  private pose(angle: number) {
    if (angle === this.lastAngle) return;
    this.lastAngle = angle;
    this.rotation.setFromAxisAngle(this.axis, angle).premultiply(this.frame);
    this.inverse.copy(this.rotation).invert();
  }

  private blocked(angle: number) {
    this.pose(angle);
    const { offset, radius, shape } = this.panel;
    this.leaf.copy(offset).applyQuaternion(this.rotation).add(this.origin);
    return this.blockers.some((other) => {
      other.part.getWorldQuaternion(this.turn);
      other.part.localToWorld(this.pusher.copy(other.panel.offset));
      if (this.leaf.distanceToSquared(this.pusher) > (radius + other.panel.radius) ** 2) return false;
      return (shape.contactShape(this.leaf, this.rotation, other.panel.shape, this.pusher, this.turn, SKIN)?.distance ?? Infinity) < 0;
    });
  }

  step(angle: number, goal: number | null, dt: number, grip: Object3D | null) {
    if (dt <= 0 || (this.options.push === false && goal === null && angle === 0 && this.velocity === 0)) return angle;
    const maxSpeed = this.options.maxSpeed ?? MAX_SPEED;
    this.base.getWorldPosition(this.origin);
    this.base.getWorldQuaternion(this.frame);
    this.axisWorld.copy(this.axis).applyQuaternion(this.frame);
    this.lastAngle = NaN;
    const near = this.nearby;
    near.length = 0;
    let pusherTravel = 0;
    for (const [hand, shapes] of this.options.push === false ? [] : pushers(this.area)) {
      if (hand.hold === grip) continue;
      for (const shape of shapes.values()) {
        const moved = shape.from.at.distanceTo(shape.to.at);
        if (shape.to.at.distanceTo(this.origin) > this.sweptRadius + shape.radius + moved) continue;
        near.push(shape);
        pusherTravel = Math.max(pusherTravel, moved + shape.from.turn.angleTo(shape.to.turn) * shape.radius);
      }
    }
    const rotationTravel = (goal === null ? Math.abs(this.velocity) * dt : Math.min(maxSpeed * dt, Math.abs(goal - angle)));
    const travel = rotationTravel * this.sweptRadius + pusherTravel;
    const count = Math.max(1, Math.ceil(dt * 144), Math.min(48, Math.ceil(travel / 0.009)));
    const step = dt / count;
    for (let i = 1; i <= count; i++) {
      if (goal !== null) this.velocity = clamp((goal - angle) / step, -maxSpeed, maxSpeed);
      else {
        this.pose(angle);
        this.point.copy(this.mass).applyQuaternion(this.rotation).cross(this.axisWorld);
        const seal = this.options.seal;
        const pull = seal && angle < seal.degrees * RAD ? seal.pull * (1 - angle / (seal.degrees * RAD)) : 0;
        this.velocity += (9.81 * this.point.y / this.options.inertia - pull) * step;
        this.velocity *= Math.exp(-this.options.drag * step);
      }
      this.velocity = clamp(this.velocity, -maxSpeed, maxSpeed);
      const before = angle;
      const next = angle + this.velocity * step;
      angle = clamp(next, 0, this.limit);
      const hitStop = this.velocity < 0 && next <= 0 || this.velocity > 0 && next >= this.limit;
      const impact = hitStop ? this.velocity : 0;
      // Two passes let a palm and a finger constrain the same leaf without fighting the spring.
      for (let pass = 0; pass < 2 && near.length; pass++) {
        for (const shape of near) {
          for (const surface of this.panels) angle = this.contact(angle, surface, shape, i / count, dt);
        }
      }
      if (angle !== before && this.blockers.length && this.blocked(angle)) {
        let safe = before;
        let blocked = angle;
        for (let j = 0; j < 6; j++) {
          const mid = (safe + blocked) / 2;
          if (this.blocked(mid)) blocked = mid;
          else safe = mid;
        }
        angle = safe;
        this.velocity = 0;
      }
      if (impact && angle === (impact < 0 ? 0 : this.limit)) {
        const speed = Math.abs(impact);
        const effect = impact < 0 ? this.sounds.close : this.sounds.open;
        if (effect && before !== angle && speed > 0.20) {
          this.area.sound.play(effect, this.part, 0.86 + Math.min(0.3, speed * 0.035), clamp(speed * 0.22, 0.13, 1));
        }
        this.velocity = this.options.push !== false && goal === null && speed > 0.55 ? -impact * 0.11 : 0;
      }
    }
    return angle;
  }

  private contact(angle: number, { offset, half, shape: face }: ReturnType<typeof panel>,
    { shape, radius, from, to, drive }: Pusher, part: number, dt: number) {
    this.pose(angle);
    this.pusher.copy(from.at).lerp(to.at, part);
    const { x, y, z } = this.local.copy(this.pusher).sub(this.origin).applyQuaternion(this.inverse).sub(offset);
    const padding = radius + SKIN;
    if (Math.abs(x) > half.x + padding || Math.abs(y) > half.y + padding || Math.abs(z) > half.z + padding) return angle;
    this.leaf.copy(offset).applyQuaternion(this.rotation).add(this.origin);
    this.turn.copy(from.turn).slerp(to.turn, part);
    const hit = face.contactShape(this.leaf, this.rotation, shape, this.pusher, this.turn, SKIN);
    if (!hit || hit.distance >= SKIN) return angle;
    const normal = hit.normal1 as Vector3;
    this.arm.copy(hit.point1 as Vector3).sub(this.origin);
    const room = this.arm.crossVectors(this.axisWorld, this.arm).dot(normal);
    if (Math.abs(room) < 0.018) return angle;
    this.correction.copy(hit.point2 as Vector3).sub(this.pusher).applyQuaternion(this.turn.invert());
    this.moving.copy(this.correction).applyQuaternion(to.turn).add(to.at);
    this.moving.sub(this.correction.applyQuaternion(from.turn).add(from.at)).divideScalar(dt);
    const across = this.moving.dot(normal);
    const maxSpeed = this.options.maxSpeed ?? MAX_SPEED;
    const speed = clamp((drive ? Math.min(across, drive.dot(normal)) : across) / room, -maxSpeed, maxSpeed);
    if ((this.velocity - speed) * room > 0) this.velocity = speed;
    // Depenetrate the leaf from contact. This positional correction does not add to its release speed.
    return clamp(angle + clamp((hit.distance - SKIN) / room, -0.2, 0.2), 0, this.limit);
  }
}
