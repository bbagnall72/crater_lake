import RAPIER, { type Collider, type ColliderDesc, type RigidBody } from '@dimforge/rapier3d-compat';
import { Quaternion, Vector3, type Mesh, type Object3D } from 'three';

/** One physics step per frame at the headset's 72 frames a second. Slower frames are split into several steps. */
const STEPS_PER_SECOND = 72;
/** A held object chases the hand no faster than this, so a tracking glitch cannot fire it across the room. */
const MAX_CARRY_SPEED = 12;
const MAX_CARRY_SPIN = 30;
/** Something held slips out when it is stuck this far behind the hand. */
const SLIP_DISTANCE = 0.6;
/** Hand tracking jitters, so a throw uses the recent average speed instead of the last frame's. */
const THROW_SMOOTHING = 0.35;
const OUT_OF_WORLD = -5;

export interface Material {
  /** Kilograms per cubic metre. */
  density: number;
  /** 0 does not bounce at all, 1 bounces back to where it fell from. */
  bounce: number;
  friction: number;
}

export interface Prop {
  mesh: Mesh;
  body: RigidBody;
  collider: Collider;
  home: Vector3;
  held: boolean;
}

/** What a hand is holding, and where the object sits relative to the hand. */
export interface Carry {
  prop: Prop;
  hand: Object3D;
  offset: Vector3;
  turn: Quaternion;
  velocity: Vector3;
  spin: Vector3;
}

/** Must finish before a Physics is made. */
export const loadPhysics = () => RAPIER.init();

export const box = (width: number, height: number, depth: number) => RAPIER.ColliderDesc.cuboid(width / 2, height / 2, depth / 2);
export const ball = (radius: number) => RAPIER.ColliderDesc.ball(radius);
export const cylinder = (radius: number, height: number) => RAPIER.ColliderDesc.cylinder(height / 2, radius);

export class Physics {
  props: Prop[] = [];
  private world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  private carries: Carry[] = [];

  /** Makes a mesh solid and unmovable, where it stands now. */
  addFixed(mesh: Mesh, shape: ColliderDesc) {
    const at = mesh.getWorldPosition(new Vector3());
    shape.setTranslation(at.x, at.y, at.z).setRotation(mesh.getWorldQuaternion(new Quaternion()));
    this.world.createCollider(shape.setFriction(0.8));
  }

  /** Makes a mesh fall, collide and be pickable. */
  addProp(mesh: Mesh, shape: ColliderDesc, material: Material): Prop {
    const { x, y, z } = mesh.position;
    // Continuous collision keeps small, fast objects from passing through thin ones.
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setCcdEnabled(true));
    // The bouncier of two touching things decides, so a rubber ball bounces on wood and on the ground.
    shape.setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max);
    shape.setDensity(material.density).setRestitution(material.bounce).setFriction(material.friction);
    const prop = { mesh, body, collider: this.world.createCollider(shape, body), home: mesh.position.clone(), held: false };
    this.props.push(prop);
    return prop;
  }

  removeProp(prop: Prop) {
    this.carries = this.carries.filter((c) => c.prop !== prop);
    this.props.splice(this.props.indexOf(prop), 1);
    this.world.removeRigidBody(prop.body);
  }

  sendHome(prop: Prop) {
    prop.body.setTranslation(prop.home, true);
    prop.body.setRotation(new Quaternion(), true);
    prop.body.setLinvel(new Vector3(), true);
    prop.body.setAngvel(new Vector3(), true);
  }

  /** The free prop whose surface is closest to a point, within reach. */
  nearest(at: Vector3, reach: number): Prop | null {
    let best: Prop | null = null;
    for (const prop of this.props) {
      if (prop.held) continue;
      const distance = at.distanceTo(prop.collider.projectPoint(at, true)!.point as Vector3);
      if (distance < reach) [best, reach] = [prop, distance];
    }
    return best;
  }

  /** Holds a prop as it lies in the hand now, or brings it to the middle of the hand from wherever it is. */
  carry(prop: Prop, hand: Object3D, centred = false): Carry {
    const at = hand.getWorldPosition(new Vector3());
    const undo = hand.getWorldQuaternion(new Quaternion()).invert();
    const carry: Carry = {
      prop,
      hand,
      offset: centred ? new Vector3() : prop.mesh.position.clone().sub(at).applyQuaternion(undo),
      turn: undo.multiply(prop.mesh.quaternion),
      velocity: new Vector3(),
      spin: new Vector3(),
    };
    prop.held = true;
    prop.body.setGravityScale(0, true);
    if (centred) prop.body.setTranslation(at, true);
    this.carries.push(carry);
    return carry;
  }

  /** Lets go. The prop keeps the speed and spin the hand gave it. */
  release(carry: Carry) {
    if (!this.carries.includes(carry)) return; // it already slipped out
    this.carries.splice(this.carries.indexOf(carry), 1);
    carry.prop.held = false;
    carry.prop.body.setGravityScale(1, true);
    carry.prop.body.setLinvel(carry.velocity, true);
    carry.prop.body.setAngvel(carry.spin, true);
  }

  /** Moves held props straight to their hands. Used after a snap turn, which would otherwise swing them like a bat. */
  jumpToHands() {
    for (const carry of this.carries) {
      const { at, turn } = this.target(carry);
      carry.prop.body.setTranslation(at, true);
      carry.prop.body.setRotation(turn, true);
    }
  }

  update(dt: number) {
    const steps = Math.max(1, Math.round(dt * STEPS_PER_SECOND));
    this.world.timestep = dt / steps;
    for (let left = steps; left > 0; left--) {
      for (const carry of [...this.carries]) this.pull(carry, left * this.world.timestep);
      this.world.step();
    }
    for (const { velocity, spin, prop } of this.carries) {
      velocity.lerp(prop.body.linvel() as Vector3, THROW_SMOOTHING);
      spin.lerp(prop.body.angvel() as Vector3, THROW_SMOOTHING);
    }
    for (const prop of this.props) {
      if (prop.body.translation().y < OUT_OF_WORLD) this.sendHome(prop);
      prop.mesh.position.copy(prop.body.translation());
      prop.mesh.quaternion.copy(prop.body.rotation());
    }
  }

  private target({ hand, offset, turn }: Carry) {
    const handTurn = hand.getWorldQuaternion(new Quaternion());
    return { at: offset.clone().applyQuaternion(handTurn).add(hand.getWorldPosition(new Vector3())), turn: handTurn.multiply(turn) };
  }

  /**
   * Steers a held prop so that it reaches the hand in the given time. It stays a normal solid object on the way,
   * so it pushes loose things aside and is stopped by the bench.
   */
  private pull(carry: Carry, seconds: number) {
    const { body } = carry.prop;
    const { at, turn } = this.target(carry);
    const gap = at.sub(body.translation() as Vector3);
    if (gap.length() > SLIP_DISTANCE) return this.release(carry);
    body.setLinvel(gap.divideScalar(seconds).clampLength(0, MAX_CARRY_SPEED), true);

    const rest = turn.multiply(new Quaternion().copy(body.rotation()).invert());
    if (rest.w < 0) rest.set(-rest.x, -rest.y, -rest.z, -rest.w); // the short way round
    const spin = new Vector3(rest.x, rest.y, rest.z);
    const sine = spin.length();
    if (sine > 1e-6) spin.multiplyScalar((2 * Math.atan2(sine, rest.w)) / sine / seconds);
    body.setAngvel(spin.clampLength(0, MAX_CARRY_SPIN), true);
  }
}
