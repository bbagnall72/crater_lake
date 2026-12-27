import {
  Group, Line, BufferGeometry, Euler, LineBasicMaterial, Mesh, PerspectiveCamera, Quaternion, Raycaster, Vector2, Vector3,
  Box3, type Intersection, type Object3D, type WebGLRenderer,
} from 'three';
import type { Game } from './game';
import { HandLook, PINCH } from './handLook';
import type { Grip, Handle, Selectable } from './hands';
import { pinchOf } from './pinch';
import type { Carry, Prop } from './physics';
import { Panel } from './text';

const WALK_SPEED = 2;
const SNAP_TURN = Math.PI / 6;
const DEAD_ZONE = 0.15;
/** From the middle of the hand to the object's surface. */
const GRAB_REACH = 0.15;
/** Metres that can be seen, unless an area asks for more. */
const SIGHT = 260;
/** How far a click reaches on a normal screen. */
const CLICK_REACH = 2.6;
const STANDING = 1.65;
const CROUCH = 0.95;
const GRAVITY = 9.8;
/** Lower steps than this are walked down; higher ones are fallen off. */
const STEP_DOWN = 0.4;
const STEP_SPEED = 2.5;
const LOWEST = -40;
const UP = new Vector3(0, 1, 0);

export class Hand {
  /** Where the hand is, with -z the way it points. Held things follow this. */
  hold = new Group();
  carrying: Carry | null = null;
  grip: Grip | null = null;
  gripping = false;
  buttons: boolean[] = [];
  source: XRInputSource | null = null;
  target: Selectable | null = null;
  strain = 0;
  /** Letting go now puts what it holds in the backpack. */
  stows = false;
  /** What it would take hold of now. The hand lights up when there is something. */
  near: Prop | Handle | null = null;
  look: HandLook | null = null;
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
    const thing = carrying ? thingIn(this.hold, carrying.prop, look.side) : null;
    look.wrap(thing, this.rest);
    if (carrying) {
      const closed = thing?.closed ?? 0.45;
      // The trigger finger stays free when the thing has something to press.
      return look.update(dt, { thumb: closed, fingers: closed, index: carrying.prop.use ? 0.15 + 0.6 * value(0) : closed });
    }
    const onButtons = [3, 4, 5].some((i) => touched(i) || value(i));
    look.update(dt, { index: touched(0) || value(0) ? 0.22 + 0.7 * value(0) : 0.04, fingers: 0.12 + 0.88 * value(1), thumb: onButtons ? 0.6 : 0.15 + 0.75 * value(1) });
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
function thingIn(hold: Object3D, { mesh, made }: Prop, side: 'left' | 'right'): { at: Vector3; along: Vector3; closed: number } | null {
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
  return at.length() > 0.25 ? null : { at, along, closed: Math.max(0.45, Math.min(0.95, 1 - (thick / 2 - 0.006) * 14)) };
}

/** The player's body and hands: walking, climbing, holding, pointing. In the headset, or with mouse and keyboard. */
export class Player {
  rig = new Group();
  camera = new PerspectiveCamera(70, 1, 0.05, SIGHT);
  hands = [new Hand(), new Hand()];
  /** True while playing on a normal screen. */
  flat = false;
  /** No walking, during cutscenes and rides. */
  locked = false;
  /** Where the thumbstick or the keys want to go, in the world, also while something keeps the player from going there. */
  readonly push = new Vector3();
  /** Number of hands on a ladder. */
  climbing = 0;
  /** Lowered by a button, for crawling while seated. */
  crouched = false;
  private flatHand = new Hand('right');
  private keys = new Set<string>();
  private turned = false;
  private yaw = 0;
  private pitch = 0;
  private falling = 0;
  private drop = 0; // how far crouching has lowered the rig
  private mouse = new Vector2();
  private vehicle: { object: Object3D; at: Vector3; yaw: number; recenter?: () => void } | null = null;
  private lastSafe = new Vector3();
  private referenceSpace: XRReferenceSpace | null = null;
  private stand: (() => void) | null = null;
  private frame = 0;

  constructor(readonly renderer: WebGLRenderer, private game: Game) {
    this.rig.add(this.camera, ...this.hands.map((h) => h.hold));
    this.hands.forEach((hand, i) => {
      const grip = renderer.xr.getControllerGrip(i);
      const aim = renderer.xr.getController(i);
      this.rig.add(grip, aim);
      grip.addEventListener('connected', (e) => {
        hand.source = (e as any).data as XRInputSource;
        hand.wear(hand.source.handedness === 'left' ? 'left' : 'right');
      });
      grip.addEventListener('disconnected', () => { hand.source = null; this.open(hand); });
      // The grip says where the hand is and the aim says where it points.
      hand.hold.userData.follow = () => {
        hand.hold.visible = grip.visible;
        hand.hold.position.copy(grip.position);
        hand.hold.quaternion.copy(aim.quaternion);
        if (grip.visible) hand.rest.copy(aim.quaternion).invert().multiply(grip.quaternion);
      };
    });
    this.flatHand.hold.position.set(0.18, -0.16, -0.55);
    this.camera.add(this.flatHand.hold);
    this.listen(renderer.domElement);
    this.resetView();
  }

  private get physics() { return this.game.area.physics; }
  private get all() { return [...this.hands, this.flatHand]; }

  /** Everything in the player's hands. */
  get held(): Prop[] { return this.all.flatMap((h) => h.carrying?.prop ?? []); }

  head() { return this.camera.getWorldPosition(new Vector3()); }

  /** A place as seen from the head, held level: x to the right, z behind. */
  fromHead(at: Vector3) { return at.sub(this.head()).applyQuaternion(this.headTurn().invert()); }

  /** The point on the floor below the head. */
  feet() { return this.head().setY(this.rig.position.y + this.drop); }

  /** Puts the camera back at standing height; the headset moves it while VR is running. */
  resetView() {
    this.camera.position.set(0, STANDING, 0);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.letGoOfAll();
  }

  /** Keeps the player's place and direction when the headset takes over the camera, or gives it back. */
  switchView() {
    this.referenceSpace?.removeEventListener('reset', this.recenter);
    this.referenceSpace = this.renderer.xr.isPresenting ? this.renderer.xr.getReferenceSpace() : null;
    this.referenceSpace?.addEventListener('reset', this.recenter);
    this.stand = null;
    this.recenter();
    this.resetView();
  }

  private recenter = () => {
    if (this.stand) return;
    const at = this.feet();
    const ahead = this.camera.getWorldDirection(new Vector3());
    const turn = (Math.atan2(-ahead.x, -ahead.z) * 180) / Math.PI;
    this.stand = () => {
      if (this.referenceSpace && this.vehicle?.recenter) this.vehicle.recenter();
      else {
        this.face(turn);
        this.placeFeet(at);
      }
    };
  };

  private viewerPose() {
    return this.referenceSpace && this.renderer.xr.getFrame()?.getViewerPose(this.referenceSpace);
  }

  /** Stands the player at a spot, looking a certain way (degrees, 0 is north). */
  placeAt(at: Vector3, turn: number) {
    this.stand = null;
    this.vehicle = null;
    this.locked = false;
    this.climbing = 0;
    this.face(turn);
    this.placeFeet(at);
  }

  private face(turn: number, localTurn = this.camera.quaternion) {
    const now = new Vector3(0, 0, -1).applyQuaternion(localTurn);
    const angle = (turn * Math.PI) / 180;
    if (this.flat || !this.renderer.xr.isPresenting) {
      this.rig.rotation.y = 0;
      this.yaw = angle;
      this.pitch = 0;
      this.camera.rotation.set(0, this.yaw, 0, 'YXZ');
    } else this.rig.rotation.y = angle - Math.atan2(-now.x, -now.z);
  }

  /** Seats the viewer's head itself at a spot, keeping the horizon level when the rig turns. */
  placeHead(at: Vector3, turn: number) {
    const pose = this.viewerPose()?.transform;
    const head = pose ? new Vector3().copy(pose.position) : this.camera.position.clone();
    this.face(turn, pose ? new Quaternion().copy(pose.orientation) : this.camera.quaternion);
    this.crouched = false;
    this.drop = this.falling = 0;
    this.rig.position.copy(at).sub(head.applyQuaternion(this.rig.quaternion));
    this.settle();
    this.physics.jumpToHands();
  }

  placeFeet(at: Vector3) {
    this.falling = 0;
    const head = this.head();
    this.rig.position.add(new Vector3(at.x - head.x, at.y - this.drop - this.rig.position.y, at.z - head.z));
    this.lastSafe.copy(at);
    this.settle();
    this.physics.jumpToHands();
  }

  async fadeTo(at: Vector3) { await this.game.fade(() => this.placeFeet(at)); }

  /** How far away things are still drawn, in metres. Every area starts with the usual distance. */
  see(far = SIGHT) {
    this.camera.far = far;
    this.camera.updateProjectionMatrix();
  }

  /** Moves the body as far as the walls allow. Used by ladders. */
  shift(by: Vector3) {
    this.rig.position.add(this.physics.walk(this.feet(), this.bodyHeight(), by));
    this.settle();
  }

  /** The seat in a truck: from here words are written outside, beyond the windshield. */
  get seat(): Object3D | null { return this.vehicle?.object.userData.windshield ? this.vehicle.object : null; }

  /** How far it is free in this direction, in metres. */
  clear(from: Vector3, way: Vector3, most: number) { return this.physics.clearDistance(from, way, most, true); }

  /** Takes the player along with something that moves, until `ride(null)`. Recenter can put them back in their seat. */
  ride(vehicle: Object3D | null, recenter?: () => void) {
    this.vehicle = vehicle && { object: vehicle, at: vehicle.getWorldPosition(new Vector3()), yaw: this.yawOf(vehicle), recenter };
  }

  letGo(prop: Prop) {
    for (const hand of this.all) if (hand.carrying?.prop === prop) this.open(hand);
  }

  /** From working something in place to holding it, or the other way round, without opening the hand. */
  swapGrip(hold: Object3D, to: Prop | Handle) {
    const hand = this.all.find((h) => h.hold === hold);
    if (!hand?.gripping || hand === this.flatHand) return; // a click does the whole job on a normal screen
    hand.grip = null;
    if ('grab' in to) hand.grip = to.grab(hold, this);
    else hand.carrying = this.physics.carry(to, hold, false, hand.pinched(to));
  }

  /** A short buzz in the hand that has this `hold`. */
  pulse(hold: Object3D | null, strength = 0.4, ms = 20) { this.all.find((h) => h.hold === hold)?.pulse(strength, ms); }

  letGoOfAll() { this.all.forEach((h) => this.open(h)); }

  /** Puts an object in a hand: on a normal screen the only one, in VR the first free one. */
  give(prop: Prop) {
    const hand = this.renderer.xr.isPresenting ? this.hands.find((h) => !h.carrying && !h.grip) : this.flatHand;
    if (!hand) return;
    this.open(hand);
    hand.carrying = this.physics.carry(prop, hand.hold, true, hand.pinched(prop));
    hand.gripping = true;
  }

  update(dt: number) {
    const inVr = this.renderer.xr.isPresenting;
    if (inVr) for (const { hold } of this.hands) hold.userData.follow();
    for (const { hold } of this.hands) hold.visible &&= inVr;
    this.flatHand.hold.visible = this.flat && !inVr;
    if (this.stand) {
      // The camera still has the previous frame's pose when the reference space changes.
      const view = inVr ? this.viewerPose()?.views[0]?.transform : null;
      if (view || !inVr) {
        if (view) {
          this.camera.position.copy(view.position);
          this.camera.quaternion.copy(view.orientation);
        }
        const stand = this.stand;
        this.stand = null;
        stand();
      }
    }
    this.followVehicle();
    this.physics.keepHeld = this.climbing > 0 || !!this.vehicle;
    if (inVr) {
      for (const hand of this.hands) this.updateSticks(hand, dt);
      for (const hand of this.hands) this.updateButtons(hand);
    } else if (this.flat) {
      const key = (code: string) => (this.keys.has(code) ? 1 : 0);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.walk(key('KeyD') - key('KeyA'), key('KeyS') - key('KeyW'), dt);
      this.updateFlatPointer();
    }
    for (const hand of this.all) hand.grip?.update(dt);
    for (const hand of this.all) this.feelStrain(hand);
    for (const hand of this.all) if (hand.hold.visible) hand.bend(dt);
    this.sink(dt);
    this.fall(dt);
  }

  /** Pulling at something stuck creaks and buzzes, more as it comes loose. */
  private feelStrain(hand: Hand) {
    const prop = hand.carrying?.prop;
    const step = prop ? Math.floor(this.physics.strain(prop) * 5) : 0;
    if (prop && step > hand.strain) {
      this.game.sound.play('creak', prop.mesh, 0.8 + step * 0.15);
      hand.pulse(0.2 + step * 0.15, 30);
    }
    hand.strain = step;
  }

  // --- Moving -------------------------------------------------------------------------------------------------------

  /** Walks for one frame, x to the right and y backward, as on a thumbstick. */
  walk(x: number, y: number, dt: number) {
    const push = Math.hypot(x, y);
    this.push.set(push < DEAD_ZONE ? 0 : x, 0, push < DEAD_ZONE ? 0 : y).applyQuaternion(this.headTurn());
    if (push < DEAD_ZONE || this.locked || this.climbing || this.vehicle) return;
    const wish = new Vector3(x, 0, y).applyQuaternion(this.headTurn()).multiplyScalar(((this.crouched ? 0.6 : 1) * WALK_SPEED * dt) / Math.max(1, push));
    this.shift(wish);
  }

  private bodyHeight() { return this.head().y - this.feet().y + 0.08; }

  /** Crouching moves the floor of the play space down, so that the head comes closer to the ground. */
  private sink(dt: number) {
    const wish = this.crouched ? -CROUCH : 0;
    if (this.drop === -wish) return;
    if (!this.crouched && this.physics.clearDistance(this.head(), UP, 0.3) < 0.2) return; // no room to stand up
    const step = Math.max(-3 * dt, Math.min(3 * dt, wish + this.drop));
    this.drop -= step;
    this.rig.position.y += step;
  }

  private fall(dt: number) {
    if (this.climbing || this.vehicle) {
      this.falling = 0;
      return;
    }
    const feet = this.feet();
    const floor = this.physics.floorBelow(feet, this.bodyHeight());
    const gap = floor === null ? Infinity : feet.y - floor;
    if (gap < (this.falling ? 0.01 : STEP_DOWN)) {
      this.falling = 0;
      this.rig.position.y += Math.max(-STEP_SPEED * dt, Math.min(STEP_SPEED * dt, -gap));
      if (Math.abs(gap) < 0.05) this.lastSafe.copy(feet);
      return;
    }
    this.falling += GRAVITY * dt;
    this.rig.position.y -= Math.min(gap, this.falling * dt);
    if (feet.y < LOWEST) this.placeFeet(this.lastSafe);
  }

  /** Call after moving a ride to keep the viewer and the seat together in the same picture. */
  followVehicle() {
    if (!this.vehicle) return;
    const { object, at, yaw } = this.vehicle;
    const now = object.getWorldPosition(new Vector3());
    const turned = this.yawOf(object) - yaw;
    if (!turned && now.equals(at)) return;
    this.rig.position.sub(at).applyAxisAngle(UP, turned).add(now);
    if (this.renderer.xr.isPresenting) this.rig.rotation.y += turned;
    else this.camera.rotation.y = this.yaw += turned;
    this.vehicle.at.copy(now);
    this.vehicle.yaw += turned;
    this.settle();
  }

  private yawOf(object: Object3D) {
    const ahead = new Vector3(0, 0, -1).applyQuaternion(object.getWorldQuaternion(new Quaternion()));
    return Math.atan2(-ahead.x, -ahead.z);
  }

  /** The direction the player faces, level with the ground. */
  private headTurn(): Quaternion {
    const ahead = this.camera.getWorldDirection(new Vector3());
    return new Quaternion().setFromAxisAngle(UP, Math.atan2(-ahead.x, -ahead.z));
  }

  private settle() {
    this.rig.updateMatrixWorld(true);
  }

  private updateSticks(hand: Hand, dt: number) {
    const pad = hand.source?.gamepad;
    if (!pad) return;
    const [x, y] = [pad.axes[2] ?? 0, pad.axes[3] ?? 0];
    if (!hand.left) return this.snapTurn(x);
    if (this.game.sack.open) this.game.sack.stick(x);
    this.walk(x, y, dt);
  }

  private snapTurn(x: number) {
    if (Math.abs(x) < 0.4) this.turned = false;
    if (Math.abs(x) < 0.7 || this.turned || this.climbing) return;
    this.turned = true;
    // Turn around the player's head, not the middle of their play space.
    const angle = -Math.sign(x) * SNAP_TURN;
    const head = this.head().setY(this.rig.position.y);
    this.rig.position.sub(head).applyAxisAngle(UP, angle).add(head);
    this.rig.rotation.y += angle;
    this.settle();
    this.physics.jumpToHands();
  }

  // --- Hands in VR --------------------------------------------------------------------------------------------------

  /**
   * Buttons: 0 trigger, 1 grip, 3 stick, 4 A or X, 5 B or Y.
   * The left trigger opens the sack. The right trigger uses what it holds, chooses what it points at, or grabs.
   */
  private updateButtons(hand: Hand) {
    const pad = hand.source?.gamepad;
    if (!pad) return;
    const now = [0, 1, 2, 3, 4, 5].map((i) => !!pad.buttons[i]?.pressed);
    const pressed = now.map((down, i) => down && !hand.buttons[i]);
    const released = now.map((down, i) => !down && !!hand.buttons[i]);
    hand.buttons = now;
    this.point(hand);
    // One hand each frame: looking round costs a little time.
    if (this.frame++ % 4 === this.hands.indexOf(hand) * 3) this.lookRound(hand);

    const { prop } = hand.carrying ?? {};
    if (prop?.use) {
      if (pressed[0]) prop.use(true);
      if (released[0]) prop.use(false);
    } else if (hand.target && pressed[0]) {
      hand.pulse();
      this.game.select(hand.target);
      return;
    }
    const triggerGrabs = !hand.left && !prop?.use;
    const gripping = now[1] || (triggerGrabs && now[0]);
    if (gripping && !hand.gripping) this.close(hand);
    else if (!gripping && hand.gripping) this.open(hand);
    hand.gripping = gripping;

    if (hand.left) {
      if (pressed[0] && !prop?.use) this.game.sack.flip();
      if (pressed[4]) this.game.toggleNotepad(hand.hold);
      if (pressed[5]) this.game.toggleMenu();
    } else {
      if (pressed[4]) this.game.dialogue.skip();
      if (pressed[5] || pressed[3]) this.crouched = !this.crouched;
    }
  }

  /** Lights the hand up when it can take something, or let go of something into the backpack. */
  private lookRound(hand: Hand) {
    const { sack } = this.game;
    const { prop } = hand.carrying ?? {};
    const stows = !!prop && sack.fits(prop) && sack.catches(hand.hold);
    if (stows && !hand.stows) hand.pulse(0.5, 60);
    hand.stows = stows;
    if (stows) return hand.notice(prop!);
    hand.notice(prop || hand.grip ? null : this.inReach(hand));
  }

  /** Takes hold of whatever is nearest: a loose object, or a door, lever or ladder. Behind the shoulder: the backpack. */
  private close(hand: Hand) {
    const { sack } = this.game;
    const packed = sack.at(hand.hold);
    if (packed) {
      hand.pulse();
      const prop = sack.take(packed);
      hand.carrying = this.physics.carry(prop, hand.hold, true, hand.pinched(prop));
      return;
    }
    const near = this.inReach(hand);
    hand.notice(null);
    if (!near) {
      if (sack.behind(hand.hold)) sack.flip();
      return;
    }
    hand.pulse();
    if ('grab' in near) hand.grip = near.grab(hand.hold, this);
    else if (near.worked) hand.grip = near.worked.grab(hand.hold, this);
    else hand.carrying = this.physics.carry(near, hand.hold, false, hand.pinched(near));
  }

  private inReach(hand: Hand): Prop | Handle | null {
    const at = hand.hold.getWorldPosition(new Vector3());
    const prop = this.physics.nearest(at, GRAB_REACH);
    let reach = prop ? at.distanceTo(prop.collider.projectPoint(at, true)!.point as Vector3) : GRAB_REACH;
    let best: Prop | Handle | null = prop;
    for (const handle of this.game.area.handles) {
      const far = handle.distance(at);
      if (far < reach) [best, reach] = [handle, far];
    }
    return best;
  }

  private open(hand: Hand) {
    hand.grip?.release();
    hand.grip = null;
    const { carrying } = hand;
    hand.carrying = null;
    if (!carrying?.prop.held) return;
    carrying.prop.use?.(false);
    const { sack } = this.game;
    const stows = hand !== this.flatHand && this.renderer.xr.isPresenting && sack.catches(hand.hold) && sack.fits(carrying.prop);
    this.physics.release(carrying);
    if (stows) sack.stow(carrying.prop);
  }

  private point(hand: Hand) {
    const from = hand.hold.getWorldPosition(new Vector3());
    const ahead = new Vector3(0, 0, -1).applyQuaternion(hand.hold.getWorldQuaternion(new Quaternion()));
    const hit = hand.carrying?.prop.use || hand.grip ? null : this.selectableAt(new Raycaster(from, ahead));
    if (hit && hit.selectable !== hand.target) hand.pulse(0.15, 15);
    hand.target = hit?.selectable ?? null;
    hand.pointer.visible = !!hit;
    if (hit) hand.pointer.scale.z = hit.distance;
    const label = hit ? this.labelOf(hit.selectable) : '';
    hand.label.visible = !!label;
    if (!label) return;
    hand.label.write(label);
    // Above the hand, toward the eyes, and facing them.
    const undo = hand.hold.getWorldQuaternion(new Quaternion()).invert();
    hand.label.position.copy(this.head().sub(from).setLength(0.1)).add(new Vector3(0, 0.1, 0)).applyQuaternion(undo);
    hand.label.quaternion.copy(undo).multiply(this.camera.getWorldQuaternion(new Quaternion()));
  }

  private labelOf({ label }: Selectable) { return typeof label === 'string' ? label : label(); }

  private selectableAt(ray: Raycaster): { selectable: Selectable; distance: number } | null {
    const choices = this.game.selectables().filter((s) => s.enabled());
    const { menu } = this.game;
    let best: { selectable: Selectable; distance: number } | null = null;
    for (const selectable of choices) {
      const distance = this.hit(ray, [selectable.object])?.distance ?? selectable.aimed?.(ray.ray.origin, ray.ray.direction);
      if (distance && distance < Math.min(selectable.range, best?.distance ?? Infinity)) best = { selectable, distance };
    }
    if (!best || menu || best.selectable.through) return best;
    const clear = this.physics.clearDistance(ray.ray.origin, ray.ray.direction, best.distance);
    return clear < best.distance - 0.35 ? null : best;
  }

  private hit(ray: Raycaster, objects: Object3D[]): Intersection | undefined {
    return ray.intersectObjects(objects, true).find((h) => (h.object as Mesh).isMesh && h.object.visible);
  }

  // --- Normal screen ------------------------------------------------------------------------------------------------

  private listen(canvas: HTMLCanvasElement) {
    let dragged = 0;
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (!this.flat || e.repeat) return;
      const { carrying } = this.flatHand;
      const actions: Record<string, () => void> = {
        KeyF: () => carrying?.prop.use?.(true),
        KeyE: () => this.game.sack.toggle(carrying?.prop ?? null),
        KeyQ: () => this.game.sack.next(carrying?.prop ?? null),
        KeyN: () => this.game.toggleNotepad(null),
        KeyM: () => this.game.toggleMenu(),
        KeyC: () => { this.crouched = !this.crouched; },
        Space: () => this.game.dialogue.skip(),
      };
      actions[e.code]?.();
      if (/^Digit[1-9]$/.test(e.code) && this.game.menu) this.game.menu.selectables[Number(e.code[5]) - 1]?.action();
    });
    addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (this.flat && e.code === 'KeyF') this.flatHand.carrying?.prop.use?.(false);
    });
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', () => { dragged = 0; });
    canvas.addEventListener('pointermove', (e) => {
      this.mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      if (!this.flat || !e.buttons) return;
      dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
      this.yaw += e.movementX * 0.004;
      this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + e.movementY * 0.004));
    });
    canvas.addEventListener('click', () => { if (this.flat && dragged < 6) this.click(); });
  }

  private mouseRay() {
    const ray = new Raycaster();
    ray.setFromCamera(this.mouse, this.camera);
    return ray;
  }

  /** What a click would do now. */
  private flatChoice(): { label: string; act: () => void } | null {
    const ray = this.mouseRay();
    const { area } = this.game;
    const { prop: held } = this.flatHand.carrying ?? {};
    const chosen = this.selectableAt(ray);
    if (this.game.menu) return chosen && { label: ' ', act: () => this.game.select(chosen.selectable) };
    const near = (at: Vector3) => ray.ray.distanceToPoint(at) < 0.16 && at.distanceTo(ray.ray.origin) < CLICK_REACH;
    if (held) {
      const socket = area.sockets.find((s) => s.fits(held) && near(s.position()));
      if (socket) return { label: 'Put it in', act: () => socket.insert(held) };
      const spot = area.workSpots.find((s) => s.takes(held) && near(s.position()));
      if (spot) return { label: 'Use it here', act: () => spot.click(held) };
    }
    const loose = this.physics.props.filter((p) => !p.held && !p.heavy);
    const thing = held ? undefined : this.hit(ray, loose.map((p) => p.mesh));
    const part = this.hit(ray, area.handles.flatMap((h) => h.meshes));
    const under = (meshes: Object3D[], object: Object3D) => meshes.some((m) => { let o: Object3D | null = object; while (o && o !== m) o = o.parent; return !!o; });
    const offers: { distance: number; label: string; act: () => void }[] = [];
    if (chosen) offers.push({ distance: chosen.distance, label: this.labelOf(chosen.selectable), act: () => this.game.select(chosen.selectable) });
    const prop = thing && loose.find((p) => under([p.mesh], thing.object));
    if (prop) offers.push({ distance: thing.distance, label: prop.worked ? 'Work it' : 'Take', act: () => (prop.worked ? prop.worked.click(this) : this.give(prop)) });
    const handle: Handle | undefined = part && area.handles.find((h) => under(h.meshes, part.object));
    if (handle) offers.push({ distance: part!.distance, label: 'Use', act: () => handle.click(this) });
    const best = offers.filter((o) => o.distance < CLICK_REACH || o.distance === chosen?.distance).sort((a, b) => a.distance - b.distance)[0];
    if (!best || best.distance === chosen?.distance) return best ?? null;
    return this.physics.clearDistance(ray.ray.origin, ray.ray.direction, best.distance) < best.distance - 0.2 ? null : best;
  }

  private updateFlatPointer() {
    const choice = this.flatChoice();
    this.game.hint(choice?.label ?? '');
    this.renderer.domElement.style.cursor = choice ? 'pointer' : 'grab';
  }

  private click() {
    const choice = this.flatChoice();
    if (choice) return choice.act();
    const { prop } = this.flatHand.carrying ?? {};
    if (!prop) return;
    // Put it down on the surface that was clicked, or let it fall.
    const ray = this.mouseRay();
    const { origin, direction } = ray.ray;
    const far = this.physics.clearDistance(origin, direction, CLICK_REACH);
    this.open(this.flatHand);
    if (far >= CLICK_REACH) return;
    const size = new Box3().setFromObject(prop.mesh).getSize(new Vector3());
    this.physics.moveTo(prop, origin.clone().addScaledVector(direction, far - 0.02).add(new Vector3(0, size.y / 2 + 0.03, 0)));
  }
}
