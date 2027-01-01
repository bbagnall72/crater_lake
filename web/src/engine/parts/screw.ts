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
/** A tool goes onto the head once its end is this near. From further away it feels torn out of the hand. */
const MAGNET = 0.06;
/** Seconds that it takes to slide on. */
const SLIDES_ON = 0.12;
/** Metres the hand has to go up, or in and out, to take the tool off again. */
const LIFT_OFF = 0.12;
const DRAW_OFF = 0.2;
/** The same once the tool has done its work: then the slightest pull is enough. */
const [LIFT_DONE, DRAW_DONE] = [0.025, 0.045];
/** Metres of pull that lift something out once it is unscrewed. */
const LOOSE_PULL = 0.03;
/** After coming off, the tool has to be this far away before it fits again. */
const AWAY = 0.09;
/** With fewer turns in than this it can be pulled straight out. */
const BARELY = 0.15;
/** Fingers roll a thread further than the wrist turns. */
const FINGERS = 2;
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
 * turned with the fingers, and it never turns unless a hand turns it: keep threads short, so that nobody has to count turns.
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
  private base = new Vector3();
  protected baseTurn = new Quaternion();
  private bolt: Object3D;
  private tracker: TurnTracker | null = null;
  private seat = { up: 0, out: 0 };
  /** Nothing is left for the tool to do, so it comes off easily. */
  private finished = false;
  private slide: { at: Vector3; turn: Quaternion; part: number } | null = null;
  protected refused = false;
  /** Busy by itself after a click on a normal screen. */
  private auto: 'tool' | 'fingers' | null = null;
  private feel: Feel;
  protected marker = new Mesh(new TorusGeometry(0.05, 0.006, 8, 24), new MeshBasicMaterial({ color: 0xffd27a }));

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
      socket.onSeat = (prop) => { this.wasTight = false; this.clickWay = -1; this.in = 0.01; this.hold(prop); };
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
    return {
      recordValue: () => this.in,
      update: () => {
        const step = ratchet.pass(tracker.update()) * FINGERS;
        this.turnBy(step, hand);
        const { socket } = this.options;
        if (!socket?.prop) return;
        if (!this.out && step > 0 && this.in < Math.min(BARELY, this.turns / 10)) this.turnBy(Infinity, hand); // it had hardly caught
        if (this.out) player.swapGrip(hand, socket.prop); // it is in the player's hand now
      },
      release() {},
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
      this.finish();
      this.area.sound.play('good', this.bolt, 0.8);
      this.options.onLoose?.();
    }
    if (this.tight && !this.wasTight) {
      this.wasTight = true;
      this.finish();
      this.area.sound.play('good', this.bolt);
      this.area.game.player.pulse(hand, 0.9, 80);
      this.options.onTight?.();
    }
    if (this.out) this.comeOut();
    return moved;
  }

  private finish() {
    const hand = this.tool && this.area.physics.handOf(this.tool);
    if (!hand) return;
    this.finished = true;
    this.seat = this.reachOf(hand);
  }

  private comeOut() {
    const { socket } = this.options;
    this.area.sound.play(this.options.sounds?.out ?? 'click', this.bolt);
    if (this.tool) this.takeOff();
    if (socket) {
      if (socket.prop) socket.prop.worked = undefined;
      socket.locked = false;
      if (socket.prop) socket.prop.stuck = LOOSE_PULL;
    }
    this.options.onOut?.();
  }

  private hold(prop: Prop) {
    this.options.socket!.locked = true;
    prop.worked = this;
  }

  private update(dt: number) {
    if (!this.auto) this.followTool(dt);
    else this.marker.visible = false;
    this.show();
  }

  protected followTool(dt: number) {
    const { physics } = this.area;
    if (this.tool) {
      const hand = this.tool.held && physics.handOf(this.tool);
      if (!hand) return this.letGo();
      if (this.pulledAway(hand)) return this.takeOff();
      this.angle += this.follow(this.tracker!.update(), hand);
      if (this.tool) physics.fit(this.tool, this.slideOn(this.poseInHand(this.tool), dt));
      return;
    }
    const tool = physics.props.find((p) => p.held && !p.fitted && this.takes(p));
    const useful = this.stiff || this.in >= this.byHand - 0.01; // loose, it is a job for the fingers
    this.marker.visible = !!tool && useful;
    if (!tool) return;
    const far = this.gap(tool);
    if (far > this.magnet + AWAY - MAGNET) this.refused = false;
    if (far > this.magnet || this.refused || !useful) return;
    const tip = tool.mesh.localToWorld((tool.tip ?? new Vector3()).clone());
    const hand = physics.handOf(tool)!;
    this.tool = tool;
    this.marker.visible = false;
    this.angle = 0;
    this.seat = this.reachOf(hand);
    this.finished = false;
    this.slide = { at: tool.mesh.position.clone(), turn: tool.mesh.quaternion.clone(), part: 0 };
    this.tracker = new TurnTracker(hand, this.position(), this.axis());
    this.ratchet = new Ratchet(this.likely);
    const arm = tool.mesh.position.clone().sub(tip).projectOnPlane(this.axis());
    this.side.copy(arm.length() > 0.02 ? arm : new Vector3(0, 0, 1).projectOnPlane(this.axis())).normalize();
    this.area.sound.play('click', this.bolt);
    this.area.game.player.pulse(hand, 0.7, 40);
    physics.fit(tool, this.slideOn(this.toolPose(tool, this.side), dt));
  }

  /** The way from the hand to the head, instead of a jump. */
  private slideOn(pose: { at: Vector3; turn: Quaternion }, dt: number) {
    const { slide } = this;
    if (!slide) return pose;
    slide.part += dt / SLIDES_ON;
    if (slide.part >= 1) { this.slide = null; return pose; }
    const part = slide.part * slide.part * (3 - 2 * slide.part);
    return { at: slide.at.clone().lerp(pose.at, part), turn: slide.turn.clone().slerp(pose.turn, part) };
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
    if (this.finished) {
      // Measured from the nearest that the hand has been since: it may still settle after the last stroke.
      this.seat = { up: Math.min(this.seat.up, up), out: Math.min(this.seat.out, out) };
      return up - this.seat.up > LIFT_DONE || out - this.seat.out > DRAW_DONE;
    }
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
