import { Quaternion, Vector3, type Object3D } from 'three';
import type { Game } from '../engine/game';
import type { Hand } from '../engine/hand';
import type { Carry } from '../engine/physics';
import type { Cell } from './format';

export const metres = (value: number) => Math.round(value * 10000) / 10000;
export const turns = (value: number) => Math.round(value * 1000) / 1000;

type Point = { x: number; y: number; z: number };
type Rotation = Point & { w: number };
type Target = { position: Vector3; rotation: Quaternion };

export class Samples {
  private row!: Cell[];
  private column = 0;
  private position = new Vector3();
  private rotation = new Quaternion();
  private real = new Vector3();
  private scale = new Vector3();
  private scaleRotation = new Quaternion();
  private goals = new WeakMap<Carry, Target>();
  private spare = { position: new Vector3(), rotation: new Quaternion() };

  constructor(private game: Game, private name: (thing: object) => string) {}

  goal(carry: Carry, position: Vector3, rotation: Quaternion) {
    let goal = this.goals.get(carry);
    if (!goal) {
      goal = { position: new Vector3(), rotation: new Quaternion() };
      this.goals.set(carry, goal);
    }
    goal.position.copy(position);
    goal.rotation.copy(rotation);
  }

  private cell(value: Cell) { this.row[this.column++] = value; }

  private empty(count: number) {
    const end = this.column + count;
    while (this.column < end) this.cell(null);
  }

  private vector(point: Point, round = metres) {
    this.cell(round(point.x));
    this.cell(round(point.y));
    this.cell(round(point.z));
  }

  private pose(position: Point, rotation: Rotation) {
    this.vector(position);
    this.vector(rotation, turns);
    this.cell(turns(rotation.w));
  }

  private world(object: Object3D) {
    object.updateWorldMatrix(true, false);
    object.matrixWorld.decompose(this.position, this.rotation, this.scale);
    this.pose(this.position, this.rotation);
  }

  write(row: Cell[], time: number, gameTime: number, frameTime: number, frame: number, view?: XRRigidTransform | null) {
    this.row = row;
    this.column = 0;
    const { player, area } = this.game;
    const { rig, renderer } = player;
    this.cell(metres(time));
    this.cell(metres(gameTime));
    this.cell(metres(frameTime));
    this.cell(area.id);
    this.cell(frame);
    if (view) {
      rig.updateWorldMatrix(true, false);
      this.position.copy(view.position).applyMatrix4(rig.matrixWorld);
      const { x, y, z, w } = view.orientation;
      this.rotation.set(x, y, z, w).premultiply(this.scaleRotation.setFromRotationMatrix(rig.matrixWorld));
      this.pose(this.position, this.rotation);
    } else this.world(player.camera);
    rig.matrixWorld.decompose(this.position, this.rotation, this.scale);
    this.pose(this.position, this.rotation);
    const first = player.hands[1].left || player.hands[0].source?.handedness === 'right' ? 1 : 0;
    if (renderer.xr.isPresenting) {
      this.hand(player.hands[first], renderer.xr.getControllerGrip(first));
      this.hand(player.hands[1 - first], renderer.xr.getControllerGrip(1 - first));
    } else {
      this.empty(44);
      this.hand(player.flatHand);
    }
  }

  private hand(hand: Hand, controller?: Object3D) {
    if (controller?.visible) {
      this.world(controller);
      this.real.copy(this.position);
    } else {
      this.empty(7);
      hand.hold.getWorldPosition(this.real);
    }
    if (hand.hold.visible) this.world(hand.look ?? hand.hold);
    else this.empty(7);

    const pad = hand.source?.gamepad;
    this.cell(pad ? turns(pad.buttons[1]?.value ?? 0) : null);
    this.cell(pad ? turns(pad.buttons[0]?.value ?? 0) : null);
    this.cell(pad ? turns(pad.axes[2] ?? 0) : null);
    this.cell(pad ? turns(pad.axes[3] ?? 0) : null);
    let bits = 0;
    if (pad) for (let button = 0; button < pad.buttons.length; button++) if (pad.buttons[button].pressed) bits |= 1 << button;
    this.cell(pad ? bits : null);
    this.cell(hand.near ? this.name(hand.near) : null);
    this.cell(hand.target?.name ?? null);

    const carry = hand.carrying;
    if (carry && carry.prop.held && this.game.area.physics.hasCarry(carry)) this.held(carry);
    else this.empty(20);

    const part = hand.grip && hand.grippedPart;
    if (!part || !hand.grip) {
      this.empty(3);
      return;
    }
    this.cell(this.name(part));
    const value = hand.grip.recordValue?.() ?? part.value ?? null;
    this.cell(value === null ? null : turns(value));
    const { on, at, recordPoint } = hand.grip;
    const point = on && at ? on.localToWorld(this.position.copy(at)) : recordPoint?.() ?? part.position?.();
    this.cell(point ? metres(this.real.distanceTo(point)) : null);
  }

  private held(carry: Carry) {
    const { prop, hand } = carry;
    const at = prop.body.translation(), turn = prop.body.rotation();
    this.cell(this.name(prop));
    this.pose(at, turn);
    this.vector(prop.body.linvel());
    this.vector(prop.body.angvel(), (radians) => turns(radians / (2 * Math.PI)));
    let goal = this.goals.get(carry);
    if (!goal) {
      goal = this.spare;
      hand.getWorldQuaternion(goal.rotation);
      goal.position.copy(carry.offset).applyQuaternion(goal.rotation).add(hand.getWorldPosition(this.position));
      goal.rotation.multiply(carry.turn);
    }
    this.cell(metres(goal.position.distanceTo(at)));
    this.cell(turns(goal.rotation.angleTo(this.rotation.copy(turn)) / (2 * Math.PI)));
    this.position.subVectors(goal.position, carry.from);
    const strain = prop.stuck && !prop.lever && Number.isFinite(prop.stuck)
      ? Math.max(0, Math.min(1, (prop.pullWay ? this.position.dot(prop.pullWay) : this.position.length()) / prop.stuck)) : 0;
    this.cell(turns(strain));
    this.cell(prop.stuck === Infinity ? 'fixed' : metres(prop.stuck));
    this.cell(!!prop.fitted || (!!prop.stuck && this.game.area.sockets.some((socket) => socket.prop === prop)));
    this.cell(prop.lever ?? null);
  }
}
