import {
  Group, Mesh, PerspectiveCamera, Quaternion, Raycaster, Vector2, Vector3,
  Box3, type Intersection, type Object3D, type WebGLRenderer,
} from 'three';
import type { Game } from './game';
import { Hand } from './hand';
import type { Handle, Selectable } from './hands';
import { settings } from './settings';
import type { Prop } from './physics';
import { StickClicks } from '../recorder/sticks';

const WALK_SPEED = 2;
const DEAD_ZONE = 0.15;
/** From the middle of the hand to the object's surface. */
/** A button that is pressed less than this lets go. */
const LETS_GO = 0.15;
const [CONTROL_REACH, LABEL_DELAY, TAP] = [0.25, 0.4, 0.3];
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
/** A fall from this height, in metres, is from a cliff. How far the head can be out over it, and how far one step may bring it. */
const [CLIFF, LEAN_OUT, STEP_OUT] = [4, 0.9, 2];
const LOWEST = -40;
const UP = new Vector3(0, 1, 0);
const DOWN = new Vector3(0, -1, 0);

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
  readonly flatHand = new Hand('right');
  private stickClicks = new StickClicks(
    () => this.game.toggleRecording?.(),
    (hand) => this.game.recorder?.mark(hand),
    (hand) => this.crouch(hand),
  );
  private keys = new Set<string>();
  private turned = false;
  private yaw = 0;
  private pitch = 0;
  private falling = 0;
  private drop = 0; // how far crouching has lowered the rig
  private bedLift = 0;
  private bedHeight = 0;
  restingAt: string | null = null;
  private mouse = new Vector2();
  private vehicle: { object: Object3D; at: Vector3; yaw: number; recenter?: () => void } | null = null;
  private lastSafe = new Vector3();
  private referenceSpace: XRReferenceSpace | null = null;
  private stand: (() => void) | null = null;
  private frame = 0;
  private labelsBack = 0;
  private triggerWasDown = false;
  private hideLabels = false;
  private walked = 0;
  private footRight = new Vector3();
  private trackedFeet = new Vector3();
  private trackedHead = new Vector3();

  constructor(readonly renderer: WebGLRenderer, private game: Game) {
    // Keep a level rig's heading in Y when an area handoff applies a world matrix.
    this.rig.rotation.order = 'YXZ';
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
  feet() { return this.head().setY(this.rig.position.y + this.drop - this.bedLift); }

  /** Head position before any artificial height adjustment, and height above the headset's real floor. */
  bedEyes(at: Vector3): number | null {
    if (this.vehicle || this.climbing) return null;
    const tracked = this.viewerPose()?.transform.position;
    if (!tracked) return null;
    this.rig.localToWorld(at.copy(tracked)).y += this.drop - this.bedLift;
    return tracked.y;
  }

  restOn(name: string, height: number) {
    this.restingAt = name;
    this.bedHeight = height;
  }

  leaveBed(name = this.restingAt) {
    if (this.restingAt !== name) return;
    this.restingAt = null;
    this.bedHeight = 0;
  }

  /** Puts the camera back at standing height; the headset moves it while VR is running. */
  resetView() {
    this.camera.position.set(0, STANDING, 0);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    this.letGoOfAll();
  }

  /** Keeps the player's place and direction when the headset takes over the camera, or gives it back. */
  switchView() {
    this.stickClicks.reset();
    this.leaveBed();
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
    this.leaveBed();
    this.rig.position.y -= this.bedLift;
    this.bedLift = 0;
    this.labelsBack = 0;
    for (const hand of this.hands) hand.pointPress = null;
    this.face(turn);
    this.placeFeet(at);
  }

  private face(turn: number, localTurn = this.camera.quaternion) {
    const now = new Vector3(0, 0, -1).applyQuaternion(localTurn);
    const angle = (turn * Math.PI) / 180;
    if (this.flat || !this.renderer.xr.isPresenting) {
      this.rig.rotation.set(0, 0, 0);
      this.yaw = angle;
      this.pitch = 0;
      this.camera.rotation.set(0, this.yaw, 0, 'YXZ');
    } else this.rig.rotation.set(0, angle - Math.atan2(-now.x, -now.z), 0);
  }

  /** Seats the viewer's head itself at a spot, keeping the horizon level when the rig turns. */
  placeHead(at: Vector3, turn: number) {
    const pose = this.viewerPose()?.transform;
    const head = pose ? new Vector3().copy(pose.position) : this.camera.position.clone();
    this.face(turn, pose ? new Quaternion().copy(pose.orientation) : this.camera.quaternion);
    this.crouched = false;
    this.drop = this.falling = 0;
    this.game.area.footsteps.reset();
    this.walked = 0;
    this.rig.position.copy(at).sub(head.applyQuaternion(this.rig.quaternion));
    this.settle();
    this.physics.jumpToHands();
  }

  placeFeet(at: Vector3) {
    this.falling = 0;
    this.game.area.footsteps.reset();
    this.walked = 0;
    const head = this.head();
    this.rig.position.add(new Vector3(at.x - head.x, at.y - this.drop + this.bedLift - this.rig.position.y, at.z - head.z));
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
    const moved = this.physics.walk(this.feet(), this.bodyHeight(), by);
    this.rig.position.add(moved);
    this.settle();
    return moved;
  }

  /** The seat in a truck: from here words are written outside, beyond the windshield. */
  get seat(): Object3D | null { return this.vehicle?.object.userData.windshield ? this.vehicle.object : null; }

  /** How far it is free in this direction, in metres. */
  clear(from: Vector3, way: Vector3, most: number) { return this.physics.clearDistance(from, way, most, true); }

  /** Takes the player along with something that moves, until `ride(null)`. Recenter can put them back in their seat. */
  ride(vehicle: Object3D | null, recenter?: () => void) {
    this.game.area.footsteps.reset();
    this.walked = 0;
    this.vehicle = vehicle && { object: vehicle, at: vehicle.getWorldPosition(new Vector3()), yaw: this.yawOf(vehicle), recenter };
  }

  letGo(prop: Prop) {
    for (const hand of this.all) if (hand.carrying?.prop === prop) this.open(hand);
  }

  letGoFrom(hold: Object3D, prop: Prop) {
    const hand = this.all.find((h) => h.hold === hold && h.carrying?.prop === prop);
    if (hand) hand.carrying = null;
  }

  /** From working something in place to holding it, or the other way round, without opening the hand. */
  swapGrip(hold: Object3D, to: Prop | Handle) {
    const hand = this.all.find((h) => h.hold === hold);
    if (!hand?.gripping || hand === this.flatHand) return; // a click does the whole job on a normal screen
    hand.grip = null;
    this.releasePart(hand);
    if ('grab' in to) this.grabPart(hand, to);
    else hand.carrying = this.physics.carry(to, hold, false, hand.pinched(to));
  }

  /** A short buzz in the hand that has this `hold`. */
  pulse(hold: Object3D | null, strength = 0.4, ms = 20) { this.all.find((h) => h.hold === hold)?.pulse(strength, ms); }

  letGoOfAll() { this.all.forEach((h) => this.open(h)); }

  /** Keeps each hand's grip and the held object's pose relative to it across a change of physics world. */
  transferHands() {
    const carried = this.all.flatMap((hand) => {
      const prop = hand.carrying?.prop;
      return prop && (prop.item || prop.made) ? [{ hand, thing: this.game.things.where(prop, hand.hold) }] : [];
    });
    return () => {
      for (const { hand, thing } of carried) {
        const prop = this.game.area.putBack(thing, hand.hold);
        hand.carrying = this.physics.carry(prop, hand.hold, false, hand.pinched(prop));
        hand.gripping = true;
      }
    };
  }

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
    const stopAtGlass = inVr && this.game.area.handStops.length > 0;
    if (inVr) {
      for (const hand of this.hands) this.updateSticks(hand, dt);
      if (stopAtGlass) this.stopHands(false);
      this.updatePointing();
      for (const hand of this.hands) this.updateButtons(hand);
      const left = this.hands[1].left || this.hands[0].source?.handedness === 'right' ? 1 : 0;
      this.stickClicks.update(this.hands[left], this.hands[1 - left]);
    } else if (this.flat) {
      const key = (code: string) => (this.keys.has(code) ? 1 : 0);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.walk(key('KeyD') - key('KeyA'), key('KeyS') - key('KeyW'), dt);
      this.updateFlatPointer();
    }
    for (const hand of this.all) hand.grip?.update(dt);
    for (const hand of this.all) this.feelStrain(hand);
    this.sink(dt);
    this.fall(dt);
    const lift = Math.max(-1.2 * dt, Math.min(1.2 * dt, this.bedHeight - this.bedLift));
    this.bedLift += lift;
    this.rig.position.y += lift;
    const { listener } = this.game.sound;
    const pose = inVr ? this.viewerPose()?.transform : null;
    // The XR renderer updates the camera after walking the scene graph, too late for its audio children.
    if (this.game.recorder) this.game.recorder.view = pose;
    listener.position.copy(pose?.position ?? this.camera.position);
    listener.quaternion.copy(pose?.orientation ?? this.camera.quaternion);
    const { footsteps } = this.game.area;
    const stepping = settings.footsteps && !this.game.fading && !this.locked && !this.vehicle && !this.climbing && !this.falling;
    const room = stepping && pose ? this.trackedHead.copy(pose.position) : null;
    if (footsteps.sounding || stepping && (room || this.walked)) {
      const at = listener.getWorldPosition(this.trackedFeet);
      const floor = this.rig.position.y + this.drop - this.bedLift;
      at.y = floor + 0.18;
      const distance = this.physics.clearDistance(at, DOWN, 2, true);
      at.y = distance > 0 && distance < 2 ? at.y - distance : floor;
      const right = this.footRight.set(1, 0, 0).applyQuaternion(listener.quaternion).transformDirection(this.rig.matrixWorld);
      right.setY(0).normalize();
      if (stepping) footsteps.update(at, right, this.walked, room);
      else footsteps.follow(at, right);
    }
    if (!stepping) footsteps.reset();
    this.walked = 0;
  }

  drawHands(dt: number) {
    for (const hand of this.all) {
      if (hand.look) hand.look.visible = settings.hands;
      if (hand.hold.visible) hand.bend(dt);
    }
    if (this.renderer.xr.isPresenting && this.game.area.handStops.length) this.stopHands(true);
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

  /** The thumbstick only turns. Real steps still count. */
  rooted = false;

  /** Walks for one frame, x to the right and y backward, as on a thumbstick. */
  walk(x: number, y: number, dt: number) {
    const push = Math.hypot(x, y);
    this.push.set(push < DEAD_ZONE ? 0 : x, 0, push < DEAD_ZONE ? 0 : y).applyQuaternion(this.headTurn());
    if (push < DEAD_ZONE || this.locked || this.game.starting || this.rooted || this.climbing || this.vehicle) return;
    const wish = new Vector3(x, 0, y).applyQuaternion(this.headTurn()).multiplyScalar(((this.crouched ? 0.6 : 1) * WALK_SPEED * dt) / Math.max(1, push));
    const moved = this.shift(wish);
    this.walked += Math.hypot(moved.x, moved.z);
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
    // Whoever leans or steps over a cliff in their own room, to throw something or to look down, does not fall for it.
    const over = Math.hypot(feet.x - this.lastSafe.x, feet.z - this.lastSafe.z);
    if (!this.falling && gap > CLIFF && over < STEP_OUT && Math.abs(feet.y - this.lastSafe.y) < 0.3) {
      if (over > LEAN_OUT) this.placeFeet(this.lastSafe);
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
    if (!hand.left) return this.snapTurn(x, hand);
    if (this.game.sack.open) this.game.sack.stick(x);
    // On a seat nobody walks, so either stick can be the one that is pushed toward the door.
    const other = this.vehicle && Math.hypot(x, y) < DEAD_ZONE ? this.hands.find((h) => !h.left)?.source?.gamepad?.axes : undefined;
    if (other && (other[3] ?? 0) < -0.6 && Math.abs(other[2] ?? 0) < 0.5) this.walk(0, other[3], dt);
    else this.walk(x, y, dt);
  }

  private snapTurn(x: number, hand: Hand) {
    if (Math.abs(x) < 0.4) this.turned = false;
    if (Math.abs(x) < 0.7 || this.turned || this.climbing || !settings.turn) return;
    this.turned = true;
    // Turn around the player's head, not the middle of their play space.
    const angle = -Math.sign(x) * settings.turn * Math.PI / 180;
    const head = this.head().setY(this.rig.position.y);
    this.rig.position.sub(head).applyAxisAngle(UP, angle).add(head);
    this.rig.rotation.y += angle;
    this.settle();
    this.physics.jumpToHands();
    this.game.recorder?.snapTurn(hand, angle);
  }

  // --- Hands in VR --------------------------------------------------------------------------------------------------

  /** Stop the palm before it can grab, then stop the bent fingertip before it can press. */
  private stopHands(fingertips: boolean) {
    const head = this.head();
    const palm = new Vector3();
    const point = new Vector3();
    for (const hand of this.hands) {
      if (!hand.source || !hand.hold.visible || hand.grip) continue;
      const end = fingertips ? hand.fingertip() : hand.hold.getWorldPosition(palm);
      if (!end) continue;
      let part = 1;
      for (const surface of this.game.area.handStops) part = Math.min(part, surface(head, end));
      if (part === 1) continue;
      point.subVectors(head, end).multiplyScalar(1 - part).add(hand.hold.getWorldPosition(palm));
      hand.hold.position.copy(hand.hold.parent!.worldToLocal(point));
    }
  }

  /** Check both hands before either one can show a label or act on a trigger. */
  private updatePointing() {
    const { area, menu } = this.game;
    let down = false;
    for (const hand of this.hands) {
      const trigger = hand.source?.gamepad?.buttons[0];
      const squeezed = !!trigger && (trigger.pressed || trigger.value > LETS_GO);
      const tip = !menu && hand.fingertip();
      hand.nearControl = !!tip && area.fingerControls.some((near) => near(tip, CONTROL_REACH));
      if (squeezed && !hand.triggerDown) {
        hand.pointSince = area.time;
        hand.triggerClicked = false;
        hand.pointPress = !menu && !this.hideLabels && !hand.nearControl && hand.label.visible ? hand.target : null;
      }
      if (!trigger || hand.nearControl || menu) hand.pointPress = null;
      hand.triggerDown = squeezed;
      down ||= squeezed;
    }
    if (!down && this.triggerWasDown) this.labelsBack = area.time + LABEL_DELAY;
    this.triggerWasDown = down;
    this.hideLabels = down || area.time < this.labelsBack;
    for (const hand of this.hands) if (this.hideLabels || hand.nearControl || !hand.source) hand.label.visible = false;
  }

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
    const { recorder } = this.game;
    // One hand each frame: looking round costs a little time.
    if (this.frame++ % 4 === this.hands.indexOf(hand) * 3) this.lookRound(hand);

    const { prop } = hand.carrying ?? {};
    const tapTarget = hand.pointPress;
    if (this.game.menu && hand.target && pressed[0]) {
      hand.pulse();
      recorder?.event('triggerSelect', hand, hand.target.name);
      this.game.select(hand.target);
      return;
    }
    if (this.game.starting) {
      if (hand.left && pressed[5]) this.game.toggleMenu();
      return;
    }
    if (prop?.use) {
      if (pressed[0] && !this.game.menu) prop.use(true);
      if (released[0]) prop.use(false);
    } else if (tapTarget) {
      if (pressed[0]) hand.triggerClicked = true;
      if (tapTarget !== hand.target) hand.triggerClicked = false;
      if (!hand.triggerDown) {
        hand.pointPress = null;
        if (hand.triggerClicked && this.game.area.time - hand.pointSince <= TAP) {
          hand.pulse();
          recorder?.event('triggerSelect', hand, tapTarget.name);
          this.game.select(tapTarget);
          return;
        }
      }
    }
    const triggerGrabs = !this.game.menu && !hand.left && !prop?.use && !hand.nearControl && !tapTarget;
    // It takes a firm squeeze to take hold, and a clear opening to let go: fingers tire while they pull.
    const still = (i: number) => now[i] || (hand.gripping && (pad.buttons[i]?.value ?? 0) > LETS_GO);
    const gripping = still(1) || (triggerGrabs && still(0));
    if (gripping && !hand.gripping) this.close(hand);
    else if (!gripping && hand.gripping) this.open(hand);
    hand.gripping = gripping;
    if (recorder && pressed[1] && !hand.carrying?.prop.held && !hand.grip) recorder.missed(hand);
    if (recorder && pressed[0] && !prop?.use && !hand.nearControl && !tapTarget && !hand.target
      && !(triggerGrabs && (hand.carrying?.prop.held || hand.grip))) recorder.event('triggerMiss', hand);

    if (hand.left) {
      if (pressed[0] && !prop?.use && !hand.nearControl && !tapTarget) this.game.sack.flip();
      if (pressed[4]) this.game.toggleNotepad(hand.hold);
      if (pressed[5]) this.game.toggleMenu();
    } else {
      if (pressed[4]) this.game.dialogue.skip();
      if (pressed[5]) this.crouch(hand);
    }
  }

  private crouch(hand: Hand) {
    this.crouched = !this.crouched;
    this.game.recorder?.event('crouch', hand, this.crouched);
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
      const prop = sack.take(packed, hand.hold);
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
    if ('grab' in near) this.grabPart(hand, near);
    else if (near.worked) this.grabPart(hand, near.worked, near);
    else hand.carrying = this.physics.carry(near, hand.hold, false, hand.pinched(near));
  }

  inReach(hand: Hand): Prop | Handle | null {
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

  private grabPart(hand: Hand, part: Handle, from?: Prop) {
    hand.grip = part.grab(hand.hold, this);
    if (this.game.recorder) {
      hand.grippedPart = part;
      this.game.recorder.grabbedPart(hand, part, from);
    }
  }

  private releasePart(hand: Hand) {
    if (hand.grippedPart) this.game.recorder?.partRelease(hand, hand.grippedPart);
    hand.grippedPart = null;
  }

  private open(hand: Hand) {
    hand.grip?.release();
    hand.grip = null;
    this.releasePart(hand);
    const { carrying } = hand;
    hand.carrying = null;
    if (!carrying?.prop.held) return;
    carrying.prop.use?.(false);
    const { sack } = this.game;
    const stows = hand !== this.flatHand && this.renderer.xr.isPresenting && sack.catches(hand.hold) && sack.fits(carrying.prop);
    this.physics.release(carrying);
    if (stows) sack.stow(carrying.prop, false, hand.hold);
  }

  private point(hand: Hand) {
    const from = hand.hold.getWorldPosition(new Vector3());
    const ahead = new Vector3(0, 0, -1).applyQuaternion(hand.hold.getWorldQuaternion(new Quaternion()));
    const blocked = !this.game.menu && (hand.nearControl || hand.carrying?.prop.use || hand.grip);
    let hit = blocked ? null : this.selectableAt(new Raycaster(from, ahead));
    // What is close enough to take hold of is not only for looking at.
    if (hit?.selectable.look && (hand.carrying || this.inReach(hand))) hit = null;
    if (hit && hit.selectable !== hand.target) hand.pulse(0.15, 15);
    hand.target = hit?.selectable ?? null;
    hand.pointer.visible = !!hit;
    if (hit) hand.pointer.scale.z = hit.distance;
    const label = hit && !this.hideLabels ? this.labelOf(hit.selectable) : '';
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
      if (!distance || distance >= selectable.range) continue;
      const [looks, looked] = [!!selectable.look, !!best?.selectable.look];
      if (!best || (looks === looked ? distance < best.distance : looked)) best = { selectable, distance };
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
        KeyR: () => { if (!e.ctrlKey && !e.metaKey && !e.altKey) this.game.toggleRecording?.(); },
        KeyC: () => this.crouch(this.flatHand),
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
    if (chosen && !(held && chosen.selectable.look)) offers.push({ distance: chosen.distance, label: this.labelOf(chosen.selectable), act: () => this.game.select(chosen.selectable) });
    const prop = thing && loose.find((p) => under([p.mesh], thing.object));
    if (prop) offers.push({ distance: thing.distance, label: prop.worked ? 'Work it' : 'Take', act: () => (prop.worked ? prop.worked.click(this) : this.give(prop)) });
    const handle: Handle | undefined = part && area.handles.find((h) => under(h.meshes, part.object));
    if (handle) offers.push({ distance: part!.distance, label: 'Use', act: () => handle.click(this, part!.point) });
    const offered = offers.filter((o) => o.distance < CLICK_REACH || o.distance === chosen?.distance).sort((a, b) => a.distance - b.distance);
    const best = (chosen?.selectable.look && offered.find((o) => o.distance !== chosen.distance)) || offered[0];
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
