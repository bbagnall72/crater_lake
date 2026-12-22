import { Group, Mesh, MeshLambertMaterial, PerspectiveCamera, SphereGeometry, Quaternion, Raycaster, Vector2, Vector3, type Object3D, type WebGLRenderer } from 'three';
import type { Carry } from './physics';
import type { TestRoom } from './testRoom';

const WALK_SPEED = 2;
const SNAP_TURN = Math.PI / 6;
const DEAD_ZONE = 0.15;
/** From the middle of the hand to the object's surface. */
const GRAB_REACH = 0.09;
const UP = new Vector3(0, 1, 0);

class Hand {
  carrying: Carry | null = null;
  gripping = false;
  buttons: boolean[] = [];
  source: XRInputSource | null = null;
  constructor(readonly grip: Object3D) {}
}

/** The player's rig: walking, snap turning and picking things up, in the headset or with mouse and keyboard. */
export class Player {
  rig = new Group();
  camera = new PerspectiveCamera(70, 1, 0.05, 200);
  hands: Hand[] = [];
  /** True while playing on a normal screen. */
  flat = false;
  private keys = new Set<string>();
  private turned = false;
  private yaw = 0;
  private pitch = 0;
  private flatHand: Hand;

  constructor(private renderer: WebGLRenderer, private room: TestRoom) {
    this.rig.position.set(0, 0, 0.2);
    this.rig.add(this.camera);
    room.scene.add(this.rig);
    for (const index of [0, 1]) {
      const grip = renderer.xr.getControllerGrip(index);
      grip.add(new Mesh(new SphereGeometry(0.035, 16, 12), new MeshLambertMaterial({ color: 0xe9c9a0 })));
      const hand = new Hand(grip);
      grip.addEventListener('connected', (e) => { hand.source = (e as any).data; });
      grip.addEventListener('disconnected', () => { hand.source = null; this.drop(hand); });
      this.rig.add(grip);
      this.hands.push(hand);
    }
    const anchor = new Group();
    anchor.position.set(0.15, -0.15, -0.6);
    this.camera.add(anchor);
    this.flatHand = new Hand(anchor);
    this.listen(renderer.domElement);
    this.resetView();
  }

  /** Puts the camera back at standing height; the headset moves it while VR is running. */
  resetView() {
    this.camera.position.set(0, 1.65, 0);
    this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    for (const hand of [...this.hands, this.flatHand]) this.drop(hand);
  }

  update(dt: number) {
    if (this.renderer.xr.isPresenting) {
      for (const hand of this.hands) this.updateSticks(hand, dt);
      for (const hand of this.hands) this.updateGrip(hand);
    } else if (this.flat) {
      const key = (code: string) => (this.keys.has(code) ? 1 : 0);
      this.camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
      this.walk(key('KeyD') - key('KeyA'), key('KeyS') - key('KeyW'), dt);
    }
  }

  private updateSticks(hand: Hand, dt: number) {
    const pad = hand.source?.gamepad;
    if (!pad) return;
    const [x, y] = [pad.axes[2] ?? 0, pad.axes[3] ?? 0];
    if (hand.source!.handedness === 'left') this.walk(x, y, dt);
    else this.snapTurn(x);
  }

  private updateGrip(hand: Hand) {
    const pad = hand.source?.gamepad;
    if (!pad) return;
    const gripping = !!(pad.buttons[0]?.pressed || pad.buttons[1]?.pressed);
    if (gripping && !hand.gripping) {
      const near = this.room.physics.nearest(hand.grip.getWorldPosition(new Vector3()), GRAB_REACH);
      if (near) {
        hand.carrying = this.room.physics.carry(near, hand.grip);
        (pad as any).hapticActuators?.[0]?.pulse?.(0.5, 40);
      }
    } else if (!gripping && hand.gripping) this.drop(hand);
    hand.gripping = gripping;

    // A and X are button 4, B and Y are button 5.
    const buttons = [4, 5].map((i) => !!pad.buttons[i]?.pressed);
    if (buttons[0] && !hand.buttons[0]) this.reset();
    if (buttons[1] && !hand.buttons[1]) this.room.dropBoxes();
    hand.buttons = buttons;
  }

  private reset() {
    for (const hand of [...this.hands, this.flatHand]) this.drop(hand);
    this.room.reset();
  }

  private walk(x: number, y: number, dt: number) {
    const push = Math.hypot(x, y);
    if (push < DEAD_ZONE) return;
    const step = new Vector3(x, 0, y).applyQuaternion(this.headTurn());
    this.rig.position.addScaledVector(step, (WALK_SPEED * dt) / Math.max(1, push));
  }

  /** The direction the player faces, level with the ground. */
  private headTurn(): Quaternion {
    const ahead = this.camera.getWorldDirection(new Vector3());
    return new Quaternion().setFromAxisAngle(UP, Math.atan2(-ahead.x, -ahead.z));
  }

  private snapTurn(x: number) {
    if (Math.abs(x) < 0.4) this.turned = false;
    if (Math.abs(x) < 0.7 || this.turned) return;
    this.turned = true;
    // Turn around the player's head, not the middle of their play space.
    const angle = -Math.sign(x) * SNAP_TURN;
    const head = this.camera.getWorldPosition(new Vector3()).setY(this.rig.position.y);
    this.rig.position.sub(head).applyAxisAngle(UP, angle).add(head);
    this.rig.rotation.y += angle;
    this.room.physics.jumpToHands();
  }

  private drop(hand: Hand) {
    if (hand.carrying) this.room.physics.release(hand.carrying);
    hand.carrying = null;
  }

  private listen(canvas: HTMLCanvasElement) {
    let dragged = 0;
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (!this.flat || e.repeat) return;
      if (e.code === 'KeyR') this.reset();
      if (e.code === 'KeyB') this.room.dropBoxes();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', () => { dragged = 0; });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.flat || !e.buttons) return;
      dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
      this.yaw += e.movementX * 0.004;
      this.pitch = Math.max(-1.4, Math.min(1.4, this.pitch + e.movementY * 0.004));
    });
    canvas.addEventListener('click', (e) => { if (this.flat && dragged < 6) this.click(e); });
  }

  private click(e: MouseEvent) {
    if (this.flatHand.carrying) return this.drop(this.flatHand);
    const point = new Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    const ray = new Raycaster();
    ray.setFromCamera(point, this.camera);
    const { props } = this.room.physics;
    const hit = ray.intersectObjects(props.map((p) => p.mesh))[0];
    const prop = props.find((p) => p.mesh === hit?.object);
    if (!prop || hit.distance > 2.5) return;
    this.flatHand.carrying = this.room.physics.carry(prop, this.flatHand.grip, true);
  }
}
