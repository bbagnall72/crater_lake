import { MathUtils, Quaternion, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import { leverGrip } from '../hands';
import type { Carry, Prop } from '../physics';
import type { Player } from '../player';
import { Feel, TurnTracker } from './motion';
import { Screw } from './screw';

export interface PryOptions {
  name: string;
  /** Where the tip of the tool goes. */
  at: V3;
  /** The line the tool turns about, in the world: [1, 0, 0] for pushing down a bar that points north or south. */
  axis: V3;
  parent?: Object3D;
  tool: string;
  /** How far it has to be pushed. */
  degrees?: number;
  /**
   * The way the bar points when it touches the load, from its tip to the hand. Without this it stays as it came. A lever may be put in
   * steeper or from the side: it stays at that angle, and is pushed further before it lifts.
   */
  rest?: V3;
  /** Metres that the tip goes in past `at`, where the bar rests on something. Then it is a lever: only pushing its end down counts, and that lifts its tip. */
  fulcrum?: number;
  /** For a pole that is the same at both ends: either end goes in, and it does not have to be put in exactly. */
  pole?: boolean;
  onDone(): void;
  /** 0 to 1, for showing how the thing gives way. */
  onPush?(part: number): void;
}

const RELEASE = 0.3;
const SETTLE = 0.2;
const SPEED = 1.75;
const REFIT_DELAY = 0.35;
/** How much steeper than `rest` a lever can be put in, how much flatter, and how far from the side, in radians. */
const STEEPER = 0.45;
const FLATTER = 0.1;
const ASIDE = 0.5;
/** What it may be off those limits. It is turned to them while it goes in. */
const LOOSE = 0.3;
/** How much of the extra angle has to be pushed before the load moves. One push of the arm is enough from any angle. */
const SLACK = 0.5;
const Z = new Vector3(0, 0, 1);

interface Stroke {
  carry: Carry;
  tracker: TurnTracker;
  arm: Vector3;
  angle: number;
  swing: Quaternion;
  last: number;
}

/** A bar turns around its seat and stays wedged when the hands open. */
export class Pry extends Screw {
  done = false;
  protected magnet = 0.14;
  private pushed = 0;
  private seatTurn = new Quaternion();
  /** The way the bar pointed when it went in, and how far it has to turn from there before the load moves. */
  private seatWay = new Vector3();
  private slack = 0;
  private tip = new Vector3();
  private swing = new Quaternion();
  private pivot = new Vector3();
  private settling: number | null = null;
  private grips: Stroke[] = [];
  private returning: { carry: Carry; time: number } | null = null;
  private cooldown = 0;
  private driver: Carry | null = null;
  private creak = new Feel(this.area, this.head, 'pry', 0.12);

  constructor(area: Area, readonly pry: PryOptions) {
    super(area, { name: pry.name, at: pry.at, parent: pry.parent, tool: pry.tool, turns: 1, rise: 0 });
    this.baseTurn.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...pry.axis).normalize());
    area.handles.splice(area.handles.indexOf(this), 1); // only the tool works here
    this.meshes = [];
  }

  takes(prop: Prop) { return !this.done && super.takes(prop); }

  tipOf(tool: Prop) {
    return tool.tip ?? new Vector3(0, 0, -(tool.made?.look.box?.[2] ?? 0) / 2);
  }

  reset() {
    this.done = false;
    this.pushed = 0;
    this.slack = 0;
    this.swing.identity();
  }

  /** The way a held lever can go in that is nearest to how it is held. */
  private wayIn(held: Vector3, rest: Vector3) {
    const axis = this.axis();
    const across = axis.clone().cross(rest);
    const aside = Math.asin(MathUtils.clamp(held.dot(axis), -1, 1));
    const down = Math.atan2(held.dot(across), held.dot(rest));
    const [a, d] = [MathUtils.clamp(aside, -ASIDE, ASIDE), MathUtils.clamp(down, -STEEPER, FLATTER)];
    if (Math.hypot(aside - a, down - d) > LOOSE) return null;
    const way = rest.clone().multiplyScalar(Math.cos(d)).addScaledVector(across, Math.sin(d)).multiplyScalar(Math.cos(a)).addScaledVector(axis, Math.sin(a));
    return { way, slack: SLACK * Math.max(0, -d) };
  }

  protected followTool(dt: number) {
    const { physics } = this.area;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.returning) this.returnToHand(dt);
    if (this.tool) {
      this.moveBar(this.tool, dt);
      return;
    }
    const tool = physics.props.find((p) => p.held && !p.fitted && this.takes(p));
    this.marker.visible = !!tool;
    if (!tool || this.cooldown || this.returning) return;
    const carry = physics.carriesOf(tool)[0];
    if (!carry || !this.findSeat(tool, carry.hand)) return;
    this.tool = tool;
    this.marker.visible = false;
    this.pushed = 0;
    this.swing.identity();
    this.driver = null;
    this.settling = 0;
    tool.lever = 'seated';
    physics.fix(tool, RELEASE);
    physics.fit(tool, { at: tool.mesh.position.clone(), turn: tool.mesh.quaternion.clone() });
    this.grips = [this.stroke(carry)];
    this.area.sound.play('click', this.head);
    this.area.game.player.pulse(carry.hand, 0.7, 40);
  }

  /** Use the closer end of a pole and keep its roll. A shaped tool keeps its working tip. */
  private findSeat(tool: Prop, hand: Object3D) {
    const pivot = this.position();
    const tip = this.tipOf(tool);
    const { mesh } = tool;
    const touching = this.pry.rest && new Vector3(...this.pry.rest).normalize();
    let least = Infinity;
    for (const sign of this.pry.pole ? [1, -1] : [1]) {
      const end = tip.clone().multiplyScalar(sign);
      const before = end.clone().applyQuaternion(mesh.quaternion).add(mesh.position);
      const turn = mesh.quaternion.clone();
      let angle = 0;
      let rest = touching;
      let slack = 0;
      if (touching) {
        const held = end.clone().negate().normalize().applyQuaternion(turn);
        if (this.pry.fulcrum) {
          const found = this.wayIn(held, touching);
          if (!found) continue;
          ({ way: rest, slack } = found);
        } else if (held.angleTo(touching) > 0.55) continue;
        angle = held.angleTo(rest!);
        turn.premultiply(new Quaternion().setFromUnitVectors(held, rest!));
      }
      const target = pivot.clone().addScaledVector(rest ?? Z, -(this.pry.fulcrum ?? 0));
      // A pole can touch the support before its end has gone all the way beneath the load.
      const along = rest ? Math.max(0, Math.min(this.pry.fulcrum ?? 0, pivot.clone().sub(before).dot(rest))) : 0;
      const near = before.distanceTo(rest ? pivot.clone().addScaledVector(rest, -along) : target);
      const at = target.sub(end.clone().applyQuaternion(turn));
      const handAt = hand.getWorldPosition(new Vector3());
      if (near > (rest ? 0.26 : this.magnet) || leverGrip(tool, handAt, { at, turn }).distanceTo(handAt) > RELEASE - 0.04) continue;
      const cost = mesh.position.distanceTo(at) + end.length() * angle;
      if (cost >= least) continue;
      least = cost;
      this.tip.copy(end);
      this.seatTurn.copy(turn);
      if (rest) this.seatWay.copy(rest);
      this.slack = slack;
      this.pivot.copy(pivot);
    }
    if (least === Infinity) return false;
    if (tool.tip && this.pry.pole) tool.tip.copy(this.tip);
    return true;
  }

  private stroke(carry: Carry): Stroke {
    const axis = this.axis();
    return {
      carry, angle: this.pushed, swing: this.swing.clone(), last: this.pushed,
      arm: carry.hand.getWorldPosition(new Vector3()).sub(this.pivot),
      tracker: new TurnTracker(carry.hand, this.pivot, axis),
    };
  }

  private moveBar(tool: Prop, dt: number) {
    const { physics } = this.area;
    const carries = physics.carriesOf(tool);
    if (this.done) {
      if (carries.length) this.detach(tool, carries[0]);
      else this.clear(tool);
      return;
    }
    this.grips = carries.map((carry) => this.grips.find((s) => s.carry === carry) ?? this.stroke(carry));
    const settling = this.settling;
    const seating = settling !== null;
    if (!carries.length && !seating) return;
    let strongest = { angle: this.pushed, turn: this.swing, hand: null as Object3D | null };
    if (this.grips.length) {
      const axis = this.axis();
      const movements = this.grips.map((stroke) => {
        const hand = stroke.carry.hand;
        const point = hand.getWorldPosition(new Vector3());
        const arm = point.clone().sub(this.pivot);
        stroke.tracker.update();
        const turn = new Quaternion();
        let angle: number;
        if (this.pry.fulcrum) {
          const from = stroke.arm.clone().projectOnPlane(axis);
          const across = axis.clone().cross(from).normalize();
          const pull = arm.sub(stroke.arm).dot(across) / Math.max(0.12, from.length());
          angle = Math.max(0, Math.min(this.goal(), stroke.angle + Math.max(pull, stroke.tracker.total)));
          turn.setFromAxisAngle(axis, angle);
        } else {
          turn.setFromUnitVectors(stroke.arm.clone().normalize(), arm.normalize());
          const moved = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
          const twist = stroke.tracker.total;
          if (moved < Math.abs(twist)) turn.setFromAxisAngle(axis, twist);
          turn.multiply(stroke.swing);
          angle = Math.min(this.goal(), stroke.angle + Math.max(moved, Math.abs(twist)));
          const turnAngle = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
          if (turnAngle > this.goal()) turn.copy(new Quaternion().slerp(turn, this.goal() / turnAngle));
        }
        const change = Math.abs(angle - stroke.last);
        stroke.last = angle;
        return { angle, turn, hand, point, stroke, change };
      });
      const active = movements.filter(({ point }) => seating || leverGrip(tool, point).distanceTo(point) <= RELEASE);
      if (!active.length) {
        this.detach(tool, this.driver && carries.includes(this.driver) ? this.driver : carries[0]);
        return;
      }
      for (const move of movements) {
        if (!active.includes(move)) {
          this.area.game.player.letGoFrom(move.hand, tool);
          physics.release(move.stroke.carry);
        }
      }
      const current = active.find((move) => move.stroke.carry === this.driver);
      const moving = active.reduce((best, move) => move.change > best.change ? move : best);
      const chosen = current && moving.change < current.change + 0.003 ? current : moving;
      strongest = chosen;
      this.driver = chosen.stroke.carry;
    }

    if (seating) {
      const { turn, at } = this.pose(this.swing);
      this.settling = settling + dt;
      if (!this.approach(tool, at, turn, this.ease(settling, dt), dt)) return;
      this.settling = null;
    }
    if (!carries.length) {
      physics.fit(tool, null);
      return;
    }
    const reach = (tool.made?.look.box?.[2] ?? 0) / 2 + this.tip.length() + (this.pry.fulcrum ?? 0);
    const remaining = this.swing.angleTo(strongest.turn);
    const fraction = Math.min(1, SPEED * dt / Math.max(1e-6, reach * remaining));
    this.swing.slerp(strongest.turn, fraction);
    const pose = this.pose(this.swing);
    if (!tool.fitted || pose.at.distanceToSquared(tool.mesh.position) > 1e-12 || Math.abs(pose.turn.dot(tool.mesh.quaternion)) < 1 - 1e-12) physics.fit(tool, pose);
    const angle = this.pushed + (strongest.angle - this.pushed) * fraction;
    this.push(angle, strongest.hand);
    for (const grip of this.grips) if (grip.carry !== this.driver) Object.assign(grip, this.stroke(grip.carry));
    if (this.done) this.detach(tool, this.driver ?? carries[0]);
  }

  private pose(swing: Quaternion) {
    const turn = this.seatTurn.clone().premultiply(swing);
    const at = this.pivot.clone();
    if (this.pry.rest && this.pry.fulcrum) at.addScaledVector(this.seatWay.clone().applyQuaternion(swing), -this.pry.fulcrum);
    return { turn, at: at.sub(this.tip.clone().applyQuaternion(turn)) };
  }

  private ease(elapsed: number, dt: number) {
    const smooth = (p: number) => p * p * (3 - 2 * p);
    const next = (elapsed + dt) / SETTLE;
    if (next >= 1) return 1;
    const from = smooth(elapsed / SETTLE);
    return (smooth(next) - from) / (1 - from);
  }

  /** Limit the speed even at the end of a long bar. */
  private approach(tool: Prop, at: Vector3, turn: Quaternion, part: number, dt: number, speed = SPEED) {
    const { mesh } = tool;
    const radius = Math.max((tool.made?.look.box?.[2] ?? 0) / 2, this.tip.length());
    const travel = mesh.position.distanceTo(at) + radius * mesh.quaternion.angleTo(turn);
    const step = Math.min(part, travel < 1e-6 ? 1 : speed * dt / travel);
    if (travel > 1e-6) this.area.physics.fit(tool, { at: mesh.position.clone().lerp(at, step), turn: mesh.quaternion.clone().slerp(turn, step) });
    return step === 1;
  }

  private detach(tool: Prop, carry: Carry) {
    const { physics } = this.area;
    for (const other of physics.carriesOf(tool)) if (other !== carry) {
      this.area.game.player.letGoFrom(other.hand, tool);
      physics.release(other);
    }
    // Pulled out again, it lies in the hand as it did before. After the work it stays as it is, and only comes to the hand.
    if (this.done) {
      const undo = carry.hand.getWorldQuaternion(new Quaternion()).invert();
      const point = leverGrip(tool, carry.hand.getWorldPosition(new Vector3()));
      carry.offset.copy(tool.mesh.position).sub(point).applyQuaternion(undo);
      carry.turn.copy(undo).multiply(tool.mesh.quaternion);
    }
    this.tool = null;
    tool.lever = 'returning';
    this.returning = { carry, time: 0 };
    this.area.sound.play('tick', this.head);
  }

  private returnToHand(dt: number) {
    const returning = this.returning!;
    const { carry, carry: { prop, hand } } = returning;
    const fraction = this.ease(returning.time, dt);
    returning.time += dt;
    const turn = hand.getWorldQuaternion(new Quaternion());
    const at = carry.offset.clone().applyQuaternion(turn).add(hand.getWorldPosition(new Vector3()));
    turn.multiply(carry.turn);
    // A hand that goes on moving is caught up with all the same.
    const speed = SPEED * (1 + (returning.time / SETTLE) ** 2);
    if (!this.area.physics.carriesOf(prop).includes(carry) || this.approach(prop, at, turn, fraction, dt, speed)) this.clear(prop);
  }

  private clear(tool: Prop) {
    this.tool = null;
    this.returning = null;
    this.cooldown = REFIT_DELAY;
    this.grips = [];
    this.driver = null;
    tool.lever = undefined;
    this.area.physics.fit(tool, null);
    this.area.physics.free(tool);
  }

  click(by: Prop | Player): void {
    if (!('mesh' in by) || this.done) return;
    void this.area.animate(1, (part) => this.push(part * this.goal(), null));
  }

  private goal() { return this.slack + this.lift(); }

  private lift() { return ((this.pry.degrees ?? 25) * Math.PI) / 180; }

  private push(to: number, hand: Object3D | null) {
    if (this.done || to === this.pushed) return;
    this.creak.moved(to - this.pushed, hand);
    this.pushed = to;
    const part = Math.max(0, Math.min(1, (to - this.slack) / this.lift()));
    this.pry.onPush?.(part);
    if (part < 0.999) return;
    this.done = true;
    this.area.sound.play('pry_off', this.head);
    this.area.game.player.pulse(hand, 1, 100);
    this.pry.onDone();
  }

  protected draw() {}
}
