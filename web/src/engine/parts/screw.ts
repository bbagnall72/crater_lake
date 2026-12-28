import { Group, Matrix4, MeshBasicMaterial, Mesh, Quaternion, TorusGeometry, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { Grip, Handle, WorkSpot } from '../hands';
import type { Prop } from '../physics';
import type { Player } from '../player';
import type { Effect } from '../sound';
import { turnOf } from '../shapes';
import { Feel, TurnTracker } from './motion';
import type { Socket } from './socket';

const ROUND = Math.PI * 2;
/** A tool jumps onto the head from this far. */
const MAGNET = 0.14;
/** Metres the hand has to go up, or in and out, to take the tool off again. */
const LIFT_OFF = 0.12;
const DRAW_OFF = 0.2;
/** A bar that sits under something only comes out when the hand is this many metres from where it holds the bar. */
const TORN_OFF = 0.45;
/** Metres that a pole which was let go of has to be pulled before it comes out of its place. */
const WEDGED = 0.3;
/** After coming off, the tool has to be this far away before it fits again. */
const AWAY = 0.17;
/** How quickly a loose thread that was flicked stops spinning. */
const DRAG = 1.4;
const MOST_SPIN = 14;
/** With fewer turns in than this it can be pulled straight out. */
const BARELY = 0.15;
/** Fingers roll a thread further than the wrist turns. */
const FINGERS = 2;
/** After this many turns by hand a loose thread goes on by itself, this many radians a second. */
const RUNS_AFTER = 0.7;
const RUNNING = 9;
/** Radians of wrist before it counts: a little the way the job goes, more the other way. */
const [ONWARD, BACKWARD] = [0.06, 0.5];

/**
 * Lets a wrist go back and forth without undoing the work, like a ratchet. The first clear movement decides the way.
 */
class Ratchet {
  private way = 0;
  private sum = 0;
  constructor(private likely: number) {}

  /** What of this step counts. */
  pass(step: number): number {
    if (this.way) return Math.sign(step) === this.way ? step : 0;
    this.sum += step;
    if (this.sum * this.likely < ONWARD && -this.sum * this.likely < BACKWARD) return 0;
    this.way = Math.sign(this.sum);
    return this.sum;
  }
}

export interface ScrewOptions {
  name: string;
  /** Works on whatever sits in this socket. Leave it out for a bolt that belongs to the furniture. */
  socket?: Socket;
  /** For a bolt without a socket: where its head is. Its local y axis points out of the thread. */
  at?: V3;
  /** Degrees about x, y and z, as for everything else. */
  turn?: V3;
  parent?: Object3D;
  /** Whole turns from tight to out. */
  turns?: number;
  /** How many of them need the tool, when loosening it. The rest goes by hand. */
  stiff?: number;
  /** How many need the tool at the end of tightening it. */
  tighten?: number;
  /** Tag of the tool. Without one it always goes by hand. */
  tool?: string;
  /** Metres it rises from tight to out. */
  rise?: number;
  /** Its own sounds, instead of ticks and a click: for each bit that it turns, and when it comes out. */
  sounds?: { turn?: Effect; out?: Effect };
  /** Starts tight. On by default for a bolt, and for a socket that is filled. */
  tight?: boolean;
  /** Loose enough to go on by hand. */
  onLoose?(): void;
  /** All the way out. */
  onOut?(): void;
  /** All the way in, and tight. */
  onTight?(): void;
  /** Somebody tries by hand while it needs the tool. */
  onStiff?(): void;
  /** 1 is tight, 0 is out. */
  onTurn?(part: number): void;
}

/**
 * A thread. The tool snaps onto the head, follows the hand while it turns, and comes off when the hand is pulled away, so
 * that the player can go back for the next stroke; going back with the tool still on works too, like a ratchet. Loose, it is
 * turned with the fingers. Once it clearly goes well it runs on by itself, so that nobody has to count turns.
 * Anticlockwise loosens, clockwise tightens.
 */
export class Screw implements WorkSpot, Handle {
  meshes: Object3D[] = [];
  /** Turns that are in. 0 is out. */
  in: number;
  /** Where the tool goes. */
  head = new Group();
  tool: Prop | null = null;
  protected turns: number;
  protected side = new Vector3(1, 0, 0);
  protected angle = 0;
  private wasTight: boolean;
  /** Which way clicks turn it: out once it has been tight, in once something new has been put in. */
  private clickWay: 1 | -1 = 1;
  private ratchet: Ratchet | null = null;
  /** Turns done by hand, and whether it goes on by itself since. */
  private byHandSoFar = 0;
  private running = 0;
  private spin = 0;
  private coasting = false;
  private base = new Vector3();
  protected baseTurn = new Quaternion();
  private bolt: Object3D;
  private tracker: TurnTracker | null = null;
  private seat = { up: 0, out: 0 };
  protected refused = false;
  /** Busy by itself after a click on a normal screen. */
  private auto: 'tool' | 'fingers' | null = null;
  private feel: Feel;
  private marker = new Mesh(new TorusGeometry(0.05, 0.006, 8, 24), new MeshBasicMaterial({ color: 0xffd27a }));

  constructor(protected area: Area, readonly options: ScrewOptions) {
    const { socket } = options;
    this.turns = options.turns ?? 3;
    if (socket) this.bolt = socket.place;
    else {
      const bolt = area.group(options.at, 0, options.parent);
      bolt.quaternion.copy(turnOf(options.turn));
      this.bolt = bolt;
      this.draw(bolt);
      area.handles.push(this);
      this.meshes = [bolt];
    }
    this.base.copy(this.bolt.position);
    this.baseTurn.copy(this.bolt.quaternion);
    this.bolt.add(this.head);
    this.head.add(this.marker);
    this.marker.rotation.x = Math.PI / 2;
    if (socket) this.head.position.y = 0.03;
    this.wasTight = options.tight ?? (socket ? !!socket.prop : true);
    this.in = this.wasTight ? this.turns : 0;
    this.feel = new Feel(area, this.bolt, 'squeak', 0.25);
    if (socket) {
      if (socket.prop && this.in) this.hold(socket.prop);
      socket.onSeat = (prop) => { this.wasTight = false; this.clickWay = -1; this.byHandSoFar = 0; this.in = 0.01; this.hold(prop); };
    }
    area.workSpots.push(this);
    area.register(options.name, this);
    area.onUpdate((dt) => this.update(dt));
    this.show();
  }

  get tight() { return this.in >= this.turns - 1e-6; }
  get out() { return this.in <= 0; }
  /** True while only the tool can turn it. */
  get stiff() {
    if (!this.options.tool) return false;
    return this.in > this.turns - (this.wasTight ? this.options.stiff ?? this.turns : this.options.tighten ?? 0.5) + 1e-6;
  }

  /** How far in the fingers can turn it. */
  private get byHand() { return this.options.tool ? this.turns - (this.options.tighten ?? 0.5) : this.turns; }

  /** Which way out of the thread is, in the world. */
  axis() { return new Vector3(0, 1, 0).applyQuaternion(this.bolt.getWorldQuaternion(new Quaternion())); }
  position() { return this.head.getWorldPosition(new Vector3()); }

  takes(prop: Prop) {
    const { socket, tool } = this.options;
    return prop.tag === tool && !this.auto && (socket ? !!socket.prop && !this.out : !this.out);
  }

  distance(at: Vector3) { return this.out || !this.meshes.length ? Infinity : Math.max(0, at.distanceTo(this.position()) - 0.03); }

  /** Turning it with the fingers. */
  grab(hand: Object3D, player: Player): Grip {
    if (this.stiff) {
      this.area.sound.play('thud', this.bolt);
      this.options.onStiff?.();
      return { update() {}, release() {} };
    }
    const tracker = new TurnTracker(hand, this.position(), this.axis(), 'twist', true);
    const ratchet = new Ratchet(this.likely);
    this.spin = 0;
    this.coasting = false;
    return {
      update: (dt) => {
        const step = ratchet.pass(tracker.update()) * FINGERS;
        this.spin += (step / dt - this.spin) * 0.3;
        if (!this.running) {
          this.byHandSoFar += Math.abs(this.turnBy(step, hand));
          if (this.byHandSoFar > RUNS_AFTER) this.running = Math.sign(step) || this.likely;
        }
        const { socket } = this.options;
        if (!socket?.prop) return;
        if (!this.out && step > 0 && this.in < Math.min(BARELY, this.turns / 10)) this.turnBy(Infinity, hand); // it had hardly caught
        if (this.out) player.swapGrip(hand, socket.prop); // it is in the player's hand now
      },
      release: () => { this.spin = Math.max(-MOST_SPIN, Math.min(MOST_SPIN, this.spin)); this.coasting = true; },
    };
  }

  /** The way the job goes: 1 to loosen what was tight, -1 to screw in what was just put here. */
  private get likely() {
    if (this.tight) this.clickWay = 1;
    return this.clickWay;
  }

  /** On a normal screen: the whole job, stroke by stroke with the tool, or a spin with the fingers. */
  click(by: Prop | Player): void {
    if (this.auto) return;
    const way = this.likely;
    if (!('mesh' in by)) {
      if (this.stiff) return void this.grab(this.head, by);
      this.auto = 'fingers';
      void this.area.until(() => !this.turnBy(way * 0.16, null) || this.stiff || this.out || this.tight).then(() => { this.auto = null; });
      return;
    }
    if (way > 0 ? this.stiff : this.in >= this.byHand - 0.01) void this.strokes(by, way);
    else this.area.toast('It is loose. Turn it by hand.');
  }

  private async strokes(tool: Prop, way: number) {
    this.auto = 'tool';
    const busy = () => tool.held && !this.out && (way > 0 ? this.stiff : !this.tight);
    const side = this.side.set(0, 0, 1).applyQuaternion(this.area.game.player.camera.getWorldQuaternion(new Quaternion())).projectOnPlane(this.axis()).normalize();
    while (busy()) {
      let done = 0;
      await this.area.animate(0.55, (part) => {
        const step = part * 1.75 - done;
        done += step;
        if (busy()) this.turnBy(way * step, null);
        this.angle = way * done;
        if (tool.held) this.area.physics.fit(tool, this.toolPose(tool, side));
      });
      await this.area.animate(0.3, (part) => {
        this.angle = way * 1.75 * (1 - part);
        if (tool.held) this.area.physics.fit(tool, this.toolPose(tool, side, Math.sin(part * Math.PI) * 0.06));
      });
    }
    this.area.physics.fit(tool, null);
    this.area.physics.jumpToHands(); // it did the work out of the player's reach
    this.refused = true;
    this.auto = null;
  }

  /** Turns it by so many radians; positive loosens. Returns what the thread allowed. */
  protected turnBy(radians: number, hand: Object3D | null): number {
    const before = this.in;
    const wasStiff = this.stiff;
    const most = this.tool || this.auto === 'tool' ? this.turns : this.byHand;
    this.in = Math.max(0, Math.min(Math.max(most, before), before - radians / ROUND));
    const moved = this.in - before;
    if (!moved) return 0;
    this.feel.effect = wasStiff ? 'squeak' : this.options.sounds?.turn ?? 'tick';
    this.feel.moved(moved * ROUND, hand);
    this.options.onTurn?.(this.in / this.turns);
    if (wasStiff && !this.stiff && moved < 0) {
      this.wasTight = false;
      this.area.sound.play('good', this.bolt, 0.8);
      this.options.onLoose?.();
    }
    if (this.tight && !this.wasTight) {
      this.wasTight = true;
      this.area.sound.play('good', this.bolt);
      this.area.game.player.pulse(hand, 0.9, 80);
      this.options.onTight?.();
    }
    if (this.out || this.tight || (wasStiff && !this.stiff)) this.byHandSoFar = this.running = 0;
    if (this.out) this.comeOut();
    return moved;
  }

  private comeOut() {
    const { socket } = this.options;
    this.area.sound.play(this.options.sounds?.out ?? 'click', this.bolt);
    if (this.tool) this.takeOff();
    if (socket) {
      if (socket.prop) socket.prop.worked = undefined;
      socket.locked = false;
    }
    this.options.onOut?.();
  }

  private hold(prop: Prop) {
    this.options.socket!.locked = true;
    prop.worked = this;
  }

  private update(dt: number) {
    if (this.running) {
      if (this.stiff || !this.turnBy(this.running * RUNNING * dt, null)) this.running = this.byHandSoFar = 0;
    } else if (this.coasting) {
      this.spin -= this.spin * Math.min(1, DRAG * dt);
      if (Math.abs(this.spin) < 0.4 || this.stiff || !this.turnBy(this.spin * dt, null)) this.coasting = false;
    }
    if (!this.auto) this.followTool();
    else this.marker.visible = false;
    this.show();
  }

  private followTool() {
    const { physics } = this.area;
    if (this.tool) {
      const hand = this.tool.held && physics.handOf(this.tool);
      if (!hand) return this.letGo();
      if (this.pulledAway(hand)) return this.takeOff();
      this.angle += this.follow(this.tracker!.update(), hand);
      if (this.tool) physics.fit(this.tool, this.poseInHand(this.tool));
      return;
    }
    const tool = physics.props.find((p) => p.held && !p.fitted && this.takes(p));
    this.marker.visible = !!tool && (this.stiff || this.in >= this.byHand - 0.01); // loose, the fingers are quicker
    if (!tool) return;
    const far = this.gap(tool);
    if (far > this.magnet + AWAY - MAGNET) this.refused = false;
    if (far > this.magnet || this.refused) return;
    const tip = tool.mesh.localToWorld((tool.tip ?? new Vector3()).clone());
    const hand = physics.handOf(tool)!;
    this.tool = tool;
    this.marker.visible = false;
    this.angle = 0;
    this.seat = this.reachOf(hand);
    this.tracker = new TurnTracker(hand, this.position(), this.axis());
    this.ratchet = new Ratchet(this.likely);
    const arm = tool.mesh.position.clone().sub(tip).projectOnPlane(this.axis());
    this.side.copy(arm.length() > 0.02 ? arm : new Vector3(0, 0, 1).projectOnPlane(this.axis())).normalize();
    this.area.sound.play('click', this.bolt);
    this.area.game.player.pulse(hand, 0.7, 40);
    physics.fit(tool, this.toolPose(tool, this.side));
  }

  protected magnet = MAGNET;
  /** How far the tool is from where it goes. */
  protected gap(tool: Prop) { return tool.mesh.localToWorld((tool.tip ?? new Vector3()).clone()).distanceTo(this.position()); }

  /** How the tool answers when the hand turns. */
  protected follow(radians: number, hand: Object3D): number {
    const step = this.ratchet!.pass(radians);
    if (step) this.turnBy(step, hand);
    // The tool goes along with the hand, back too, but not past where the thread stops.
    return step && this.tight ? 0 : radians;
  }

  protected takeOff() {
    if (!this.tool) return;
    this.area.physics.fit(this.tool, null);
    this.tool = null;
    this.refused = true;
    this.area.sound.play('tick', this.bolt);
  }

  /** The hand opened while the tool sat in its place. */
  protected letGo() { this.takeOff(); }

  protected pulledAway(hand: Object3D) {
    const { up, out } = this.reachOf(hand);
    return Math.abs(up - this.seat.up) > LIFT_OFF || Math.abs(out - this.seat.out) > DRAW_OFF;
  }

  protected poseInHand(tool: Prop) { return this.toolPose(tool, this.side); }

  private reachOf(hand: Object3D) {
    const arm = hand.getWorldPosition(new Vector3()).sub(this.position());
    const up = arm.dot(this.axis());
    return { up, out: Math.sqrt(Math.max(0, arm.lengthSq() - up * up)) };
  }

  /** The tool with its tip on the head and its handle pointing to `side`, turned on by `angle`. */
  protected toolPose(tool: Prop, side: Vector3, lifted = 0) {
    const axis = this.axis();
    const back = side.clone().applyAxisAngle(axis, this.angle);
    const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(axis, back), axis, back));
    const at = this.position().addScaledVector(axis, lifted).sub((tool.tip ?? new Vector3()).clone().applyQuaternion(turn));
    return { at, turn };
  }

  private show() {
    const height = (1 - this.in / this.turns) * (this.options.rise ?? 0.02);
    this.bolt.quaternion.copy(this.baseTurn).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -(this.in * ROUND) % ROUND));
    this.bolt.position.copy(this.base).add(new Vector3(0, height, 0).applyQuaternion(this.baseTurn));
    if (this.meshes.length) this.bolt.visible = !this.out;
  }

  protected draw(bolt: Group) {
    this.area.decor({ parent: bolt, box: [0.05, 0.025, 0.05], at: [0, 0, 0], color: 0xb9c2c9 });
    this.area.decor({ parent: bolt, box: [0.012, 0.004, 0.05], at: [0, 0.014, 0], color: 0x55585a });
  }
}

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
  /** The way the bar points when it has been put in, from its tip to the hand. Without this it stays as it came. */
  rest?: V3;
  /** Metres that the tip goes in past `at`, where the bar rests on something. Then it is a lever: only pushing its end down counts, and that lifts its tip. */
  fulcrum?: number;
  /** For a pole that is the same at both ends: either end goes in, and it does not have to be put in exactly. */
  pole?: boolean;
  onDone(): void;
  /** 0 to 1, for showing how the thing gives way. */
  onPush?(part: number): void;
}

/** Put the tip of a bar in, then push or pull its other end. Every way works: up, down or sideways. It springs back when let go too early. */
export class Pry extends Screw {
  done = false;
  private pushed = 0;
  private turned = 0;
  private from: Vector3 | null = null;
  private lean = new Quaternion();
  private creak = new Feel(this.area, this.head, 'pry', 0.12);

  constructor(area: Area, readonly pry: PryOptions) {
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(...pry.axis).normalize());
    super(area, { name: pry.name, at: pry.at, parent: pry.parent, tool: pry.tool, turns: 1, rise: 0 });
    this.baseTurn.copy(turn);
    area.handles.splice(area.handles.indexOf(this), 1); // only the tool works here
    this.meshes = [];
    if (pry.pole) this.magnet = 0.26;
  }

  /** Any place on the outer part of a pole counts, since its end goes in past the head. */
  protected gap(tool: Prop) {
    if (!this.pry.pole || !tool.tip) return super.gap(tool);
    const at = tool.mesh.worldToLocal(this.position());
    const long = tool.tip.length();
    const along = tool.tip.clone().divideScalar(long);
    if (at.dot(along) < 0) { tool.tip.negate(); along.negate(); }
    const nearest = Math.max(long - (this.pry.fulcrum ?? 0) - 0.1, Math.min(long, at.dot(along)));
    return at.distanceTo(along.multiplyScalar(nearest));
  }

  takes(prop: Prop) { return !this.done && super.takes(prop); }

  /** Ready to be used again. */
  reset() {
    this.done = false;
    this.pushed = 0;
  }

  /** From the tip to the hand. */
  private arm(hand: Object3D) { return hand.getWorldPosition(new Vector3()).sub(this.position()); }

  /**
   * Nobody moves a hand along a perfect arc. So the hand may slide along the bar and stray from it, and what it does along
   * the way of the bar counts. Only a hand that is clearly somewhere else takes the bar out.
   */
  protected pulledAway(hand: Object3D) {
    this.from ??= this.arm(hand);
    const arm = this.arm(hand);
    const bar = this.from.clone().applyQuaternion(this.lean);
    const along = Math.max(0.3, Math.min(1.6, arm.dot(bar) / bar.lengthSq()));
    return arm.distanceTo(bar.multiplyScalar(along)) > TORN_OFF;
  }

  /** A pole stays where it has been wedged in, so that one can let go, step aside and take hold of it again. */
  protected letGo() {
    const { tool } = this;
    this.takeOff();
    if (!this.pry.pole || !this.pry.rest || this.done || !tool) return;
    this.refused = false;
    this.lean.identity();
    const { at, turn } = this.poseInHand(tool);
    const { physics } = this.area;
    physics.moveTo(tool, at, turn);
    physics.fix(tool, WEDGED);
  }

  /** The way the hand has gone counts, whichever way that is, or else how far the wrist has turned the bar. */
  protected follow(radians: number, hand: Object3D) {
    this.turned += radians;
    if (this.pry.fulcrum) {
      const axis = this.axis();
      const [a, b] = [this.from!.clone().projectOnPlane(axis), this.arm(hand).projectOnPlane(axis)];
      // The way of the hand along the arc, so that pulling the end toward oneself works as well as leaning on it.
      const way = axis.clone().cross(a).normalize();
      const pulled = b.sub(a).dot(way) / a.length();
      const down = Math.max(0, Math.min(this.goal(), Math.max(pulled, this.turned)));
      this.lean.setFromAxisAngle(axis, down);
      this.push(down, hand);
      return 0;
    }
    this.lean.setFromUnitVectors(this.from!.clone().normalize(), this.arm(hand).normalize());
    const leaning = 2 * Math.acos(Math.min(1, Math.abs(this.lean.w)));
    if (leaning < Math.abs(this.turned)) this.lean.setFromAxisAngle(this.axis(), this.turned);
    this.push(Math.max(leaning, Math.abs(this.turned)), hand);
    return 0; // `lean` turns the bar, not the angle about the axis
  }

  protected toolPose(tool: Prop, side: Vector3, lifted = 0) {
    return super.toolPose(tool, this.pry.rest ? new Vector3(...this.pry.rest).normalize() : side, lifted);
  }

  protected poseInHand(tool: Prop) {
    const { turn } = this.toolPose(tool, this.side);
    turn.premultiply(this.lean);
    const tip = this.position();
    if (this.pry.fulcrum && this.pry.rest) tip.sub(new Vector3(...this.pry.rest).setLength(this.pry.fulcrum).applyQuaternion(this.lean));
    return { turn, at: tip.sub((tool.tip ?? new Vector3()).clone().applyQuaternion(turn)) };
  }

  protected takeOff() {
    const { tool } = this;
    super.takeOff();
    if (tool) this.area.physics.free(tool); // it may have been left in there before
    this.from = null;
    this.turned = 0;
    this.lean.identity();
    if (!this.done) this.push(0, null);
  }

  click(by: Prop | Player): void {
    if (!('mesh' in by) || this.done) return;
    void this.area.animate(1, (part) => this.push(part * this.goal(), null));
  }

  private goal() { return ((this.pry.degrees ?? 25) * Math.PI) / 180; }

  private push(to: number, hand: Object3D | null) {
    if (this.done) return;
    this.creak.moved(to - this.pushed, hand);
    this.pushed = to;
    const part = Math.min(1, Math.abs(to) / this.goal());
    this.pry.onPush?.(part);
    if (part < 0.999) return;
    this.done = true;
    this.area.sound.play('pry_off', this.head);
    this.area.game.player.pulse(hand, 1, 100);
    this.takeOff();
    this.pry.onDone();
  }

  protected draw() {}
}
