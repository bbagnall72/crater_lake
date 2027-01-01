import { BufferGeometry, Euler, Group, Line, LineBasicMaterial, Matrix4, Quaternion, Vector3, type Object3D } from 'three';
import { HandLook, PINCH } from './handLook';
import { leverGrip, type Grip, type Handle, type Selectable } from './hands';
import type { Carry, Prop } from './physics';
import { pinchOf } from './pinch';
import { Panel } from './text';

/** Metres from a loose thing, and from a tool that sits on something, at which the hand is still drawn on it. */
const [NEAR, SEATED] = [0.25, 0.6];

/** One of the player's hands: what it holds, how its fingers bend, and what it could take. */
export class Hand {
  /** Where the hand is, with -z the way it points. Held things follow this. */
  hold = new Group();
  carrying: Carry | null = null;
  grip: Grip | null = null;
  grippedPart: Handle | null = null;
  gripping = false;
  buttons: boolean[] = [];
  source: XRInputSource | null = null;
  target: Selectable | null = null;
  pointPress: Selectable | null = null;
  pointSince = 0;
  triggerDown = false;
  triggerClicked = false;
  nearControl = false;
  strain = 0;
  /** Letting go now puts what it holds in the backpack. */
  stows = false;
  /** What it would take hold of now. The hand lights up when there is something. */
  near: Prop | Handle | null = null;
  look: HandLook | null = null;
  /** The door, drawer or lever that it is drawn on, and how it lies there. */
  private kept: { on: Object3D; pose: Matrix4; elapsed: number } | null = null;
  private onBar: Vector3 | null = null;
  /** How the controller lies in the hand, measured in the `hold`. */
  rest = new Quaternion().setFromEuler(new Euler(Math.PI / 4, 0, 0));
  label = new Panel({ width: 0.3, height: 0.05, paper: '#16242b', centred: true, onTop: true, line: 0.03 });
  pointer = new Line(new BufferGeometry().setFromPoints([new Vector3(), new Vector3(0, 0, -1)]), new LineBasicMaterial({ color: 0xffd27a }));

  constructor(side?: 'left' | 'right') {
    if (side) this.wear(side);
    this.label.visible = this.pointer.visible = false;
    this.pointer.frustumCulled = false;
    this.hold.add(this.label, this.pointer);
  }

  /** Gives it the looks of a left or a right hand. */
  wear(side: 'left' | 'right') {
    if (this.look?.side === side) return;
    this.look?.removeFromParent();
    this.look = new HandLook(side);
    this.hold.add(this.look);
  }

  /** Bends the fingers as far as the buttons are pressed, or around what it holds. */
  bend(dt: number) {
    const { look, carrying } = this;
    if (!look) return;
    const pad = this.source?.gamepad;
    const value = (i: number) => pad?.buttons[i]?.value ?? 0;
    const touched = (i: number) => !!(pad?.buttons[i] as GamepadButton | undefined)?.touched;
    if (carrying?.prop.made?.look.pinch) {
      look.wrap(null, this.rest);
      return look.update(dt, PINCH);
    }
    const bar = carrying?.prop.lever && carrying.prop;
    const thing = carrying ? thingIn(this.hold, carrying.prop, look.side) : null;
    if (bar && thing) {
      const real = this.hold.getWorldPosition(new Vector3());
      const target = leverGrip(bar, real);
      const from = this.onBar && leverGrip(bar, this.onBar);
      if (from && this.onBar) {
        const step = Math.sqrt(Math.max(0, (2.13 * dt) ** 2 - from.distanceToSquared(this.onBar)));
        target.sub(from).clampLength(0, step).add(from);
      }
      this.onBar = target.clone();
      thing.at.copy(this.hold.worldToLocal(target));
    } else this.onBar = null;
    look.wrap(thing, this.rest, !!bar);
    if (carrying) {
      this.kept = null;
      const closed = thing ? Math.min(0.95, thing.closed + (bar ? 0.1 : 0)) : 0.45;
      // The trigger finger stays free when the thing has something to press.
      return look.update(dt, { thumb: closed, fingers: closed, index: carrying.prop.use ? 0.15 + 0.6 * value(0) : closed }, !!bar);
    }
    const onButtons = [3, 4, 5].some((i) => touched(i) || value(i));
    const pose = this.grip?.fist ? { index: 0.93, fingers: 0.95, thumb: 0.9 } : {
      index: touched(0) || value(0) ? 0.22 + 0.7 * value(0) : 0.04,
      fingers: 0.12 + 0.88 * value(1), thumb: onButtons ? 0.6 : 0.15 + 0.75 * value(1),
    };
    look.update(dt, pose);
    this.stayOn(look, dt);
  }

  /** A hand that moves a door or a lever stays where it took hold, as a real one does. Its own way may be a little different. */
  private stayOn(look: HandLook, dt: number) {
    const on = this.grip?.on;
    if (!on) { this.kept = null; return; }
    on.updateWorldMatrix(true, false);
    look.updateWorldMatrix(true, false);
    if (this.kept?.on !== on) this.kept = { on, pose: on.matrixWorld.clone().invert().multiply(look.matrixWorld), elapsed: 0 };
    this.kept.elapsed += dt;
    const pose = this.kept.pose.clone();
    const at = this.grip?.at;
    if (at) pose.setPosition(new Vector3().setFromMatrixPosition(pose).lerp(at, Math.min(1, this.kept.elapsed / 0.2)));
    this.hold.matrixWorld.clone().invert().multiply(on.matrixWorld).multiply(pose).decompose(look.position, look.quaternion, new Vector3());
  }

  /** How a thing is held that is taken between thumb and finger. */
  pinched(prop: Prop): Prop['hold'] {
    const look = prop.made?.look;
    if (!look?.pinch || !this.look) return undefined;
    const { side } = this.look;
    const { at, turn } = pinchOf(look.pinch, look, side);
    return { offset: HandLook.pinchPoint(side, this.rest).sub(at.clone().applyQuaternion(turn)), turn };
  }

  /** Where the end of the index finger is, for pressing buttons. Null while no hand is seen. */
  fingertip(): Vector3 | null {
    if (!this.source) return null;
    return this.look?.fingertip() ?? this.hold.localToWorld(new Vector3(0, 0, -0.1));
  }

  /** Shows, and lets the hand feel, that there is something to take hold of. */
  notice(near: Prop | Handle | null) {
    if (near && near !== this.near) this.pulse(0.12, 12);
    this.near = near;
    this.look?.skin.emissive.setHex(near ? 0x5a3800 : 0);
  }

  get left() { return this.source?.handedness === 'left'; }
  pulse(strength = 0.5, ms = 40) { (this.source?.gamepad as any)?.hapticActuators?.[0]?.pulse?.(strength, ms); }
}

/** The line through a long thing, or the edge of a flat one, and how far fingers close around it. Null for things without a handle. */
function thingIn(hold: Object3D, { mesh, made, fitted, lever }: Prop, side: 'left' | 'right'): { at: Vector3; along: Vector3; closed: number } | null {
  const { box, cylinder } = made?.look ?? {};
  const size = box ?? (cylinder && [cylinder[0] * 2, cylinder[1], cylinder[0] * 2]);
  if (!size) return null;
  const longest = size.indexOf(Math.max(...size));
  const thick = Math.max(...size.filter((_, i) => i !== longest));
  const thin = Math.min(...size);
  const flat = thin < 0.03 && thick > 0.08;
  if (!flat && (size[longest] < thick * 1.8 || thick > 0.12)) return null;
  const at = hold.worldToLocal(mesh.getWorldPosition(new Vector3()));
  const turn = hold.getWorldQuaternion(new Quaternion()).invert().multiply(mesh.getWorldQuaternion(new Quaternion()));
  if (flat && size[2] === thin) {
    // Paper and pictures are held at the side, so that the hand does not cover them.
    const across = new Vector3(side === 'left' ? -1 : 1, 0, 0).applyQuaternion(turn);
    at.addScaledVector(across, size[0] / 2 + 0.005);
    return at.length() > 0.4 ? null : { at, along: new Vector3(0, 1, 0).applyQuaternion(turn), closed: 0.75 };
  }
  const along = new Vector3().setComponent(longest, 1).applyQuaternion(turn);
  const half = Math.max(0, size[longest] / 2 - 0.03);
  at.addScaledVector(along, Math.max(-half, Math.min(half, -at.dot(along))));
  return !lever && at.length() > (fitted ? SEATED : NEAR) ? null : { at, along, closed: Math.max(0.45, Math.min(0.95, 1 - (thick / 2 - 0.006) * 14)) };
}
