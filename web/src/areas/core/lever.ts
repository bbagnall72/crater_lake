import { Group, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../../engine/area';
import type { Grip, Handle } from '../../engine/hands';
import { Feel } from '../../engine/parts/motion';
import type { Player } from '../../engine/player';

/** Degrees from upright to pulled down, toward the player. */
const SWING = 85;
const ARM = 0.55;
const APART = 0.36;
const TEETH = 8;

export interface LeverOptions {
  /** Where the middle of the axle is. The lever is pulled toward +z. */
  at: V3;
  parent: Object3D;
  /** Somebody pulls with one hand only. */
  onOneHand(): void;
  onDone(): void;
}

/**
 * A heavy switch with two grips. It only moves while both hands pull, and a ratchet holds what has been pulled. It
 * squeaks and buzzes as it moves and clanks at every tooth. On a normal screen one click pulls it.
 * The shared `hinge` takes one hand, so this is its own part, with the shared sounds and buzzing.
 */
export class TwoHandLever {
  /** 0 is up, 1 is down. */
  value = 0;
  locked = true;
  readonly grips: Handle[];
  private base = new Group();
  private arm = new Group();
  private pulls: (number | null)[] = [null, null];
  private tooth = 0;
  private done = false;
  private moving = false;
  private squeak: Feel;
  private hands: (Object3D | null)[] = [null, null];

  constructor(private area: Area, private options: LeverOptions) {
    this.base.position.set(...options.at);
    options.parent.add(this.base);
    this.base.add(this.arm);
    this.squeak = new Feel(area, this.base, 'squeak', 0.05);
    area.decor({ parent: this.base, cylinder: [0.06, APART * 2 + 0.2], at: [0, 0, 0], turn: [0, 0, 90], color: 0x3a3f45 });
    this.grips = [-APART, APART].map((x, side) => this.grip(x, side));
    area.handles.push(...this.grips);
    area.onUpdate((dt) => this.update(dt));
  }

  private grip(x: number, side: number): Handle {
    this.area.decor({ parent: this.arm, box: [0.05, ARM, 0.05], at: [x, ARM / 2, 0], color: 0x8b9096 });
    const knob = this.area.decor({ parent: this.arm, cylinder: [0.035, 0.18], at: [x, ARM, 0], turn: [0, 0, 90], color: 0xc4352b, glow: 0.3 });
    return {
      meshes: [knob],
      distance: (at) => Math.max(0, at.distanceTo(knob.getWorldPosition(new Vector3())) - 0.08),
      click: () => { if (!this.locked) this.moving = true; },
      grab: (hand: Object3D, player: Player): Grip => {
        if (this.locked || this.done) {
          this.area.sound.play('thud', this.base);
          player.pulse(hand, 0.3, 30);
          return { update() {}, release() {} };
        }
        const angle = () => {
          const { y, z } = this.base.worldToLocal(hand.getWorldPosition(new Vector3()));
          return (Math.atan2(z, y) * 180) / Math.PI;
        };
        const from = angle() - this.value * SWING;
        this.hands[side] = hand;
        let last = this.tooth;
        let strained = 0;
        return {
          update: () => {
            this.pulls[side] = (angle() - from) / SWING;
            if (this.tooth !== last) player.pulse(hand, 0.9, 70);
            last = this.tooth;
            // One hand only: it groans against the hand, and stays where it is.
            if (this.pulls[1 - side] !== null || this.pulls[side]! < strained + 0.15) return;
            strained = this.pulls[side]!;
            this.area.sound.play('creak', this.base);
            player.pulse(hand, 0.5, 40);
          },
          release: () => { this.pulls[side] = null; this.hands[side] = null; },
        };
      },
    };
  }

  private update(dt: number) {
    if (this.done || this.locked) return;
    const [left, right] = this.pulls;
    let wish = this.value;
    if (this.moving) wish = this.value + dt * 0.8;
    else if (left !== null && right !== null) wish = Math.min(left, right);
    else if (Math.max(left ?? 0, right ?? 0) > this.value + 0.15) this.options.onOneHand();
    // The ratchet: it never goes back up, and follows no faster than a heavy thing would.
    const before = this.value;
    this.value = Math.min(1, Math.max(before, Math.min(wish, before + dt * 1.2)));
    this.squeak.moved(this.value - before, this.hands[0]);
    if (this.value > before) this.area.game.player.pulse(this.hands[1], 0.3, 12);
    this.arm.rotation.x = (this.value * SWING * Math.PI) / 180;
    const tooth = Math.floor(this.value * TEETH + 0.01);
    if (tooth > this.tooth) {
      this.tooth = tooth;
      this.area.sound.play('click', this.base);
    }
    if (this.value < 0.99) return;
    this.done = true;
    this.area.sound.play('good', this.base);
    this.area.sound.play('crash', this.base);
    this.options.onDone();
  }
}
