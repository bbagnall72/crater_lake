import { Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { Grip, Handle, WorkSpot } from '../hands';
import type { Prop } from '../physics';
import { Feel, TurnTracker } from './motion';

const ROUND = Math.PI * 2;
/** The hand has to stay this close to the post while it winds. */
const NEAR = 0.45;
const COIL = 0.03;

export interface TieOptions {
  name: string;
  /** Middle of the post or cleat, which stands upright along y. */
  at: V3;
  parent?: Object3D;
  /** Radius of the post. */
  radius?: number;
  /** Tag of the rope's end. */
  rope: string;
  /** How often to go round. */
  turns?: number;
  /** Starts with this rope end tied to it. */
  tied?: Prop;
  onTied?(rope: Prop): void;
  onUntied?(rope: Prop): void;
}

/** Take the end of a rope round a post a few times to tie it. Take it round again, either way, to undo it. */
export class Tie implements WorkSpot, Handle {
  meshes: Object3D[] = [];
  /** The rope end that is tied here. */
  rope: Prop | null = null;
  private wound = 0;
  private place = new Group();
  private coils: Mesh[] = [];
  private winding: { rope: Prop; tracker: TurnTracker } | null = null;
  private feel: Feel;
  private turns: number;
  private marker: Mesh;

  constructor(private area: Area, readonly options: TieOptions) {
    this.turns = options.turns ?? 2;
    const radius = (options.radius ?? 0.05) + 0.012;
    this.place.position.set(...options.at);
    (options.parent ?? area.scene).add(this.place);
    for (let i = 0; i < Math.ceil(this.turns); i++) {
      const coil = area.decor({ parent: this.place, cylinder: [radius, COIL * 0.8], at: [0, (i - this.turns / 2) * COIL, 0], color: 0xd9c79a });
      this.coils.push(coil);
    }
    this.marker = new Mesh(new TorusGeometry(radius + 0.05, 0.006, 8, 24), new MeshBasicMaterial({ color: 0xffd27a }));
    this.marker.rotation.x = Math.PI / 2;
    this.place.add(this.marker);
    this.feel = new Feel(area, this.place, 'creak', 1.2);
    area.workSpots.push(this);
    area.register(options.name, this);
    area.onUpdate(() => this.update());
    if (options.tied) {
      this.wound = this.turns;
      this.fasten(options.tied);
    }
  }

  position() { return this.place.getWorldPosition(new Vector3()); }
  takes(prop: Prop) { return !this.rope && prop.tag === this.options.rope; }
  distance() { return Infinity; } // the rope end is what the hand takes

  /** Undoing the knot, with the rope end in the hand. */
  grab(hand: Object3D): Grip {
    const tracker = this.track(hand);
    return {
      recordValue: () => this.wound,
      update: () => {
        if (!this.rope) return;
        const before = this.wound;
        this.wound = Math.max(0, this.turns - Math.abs(tracker.total + tracker.update()) / ROUND);
        this.feel.moved((this.wound - before) * ROUND, hand);
        if (this.wound <= 0) this.undo(hand);
      },
      release: () => { if (this.rope) this.wound = this.turns; },
    };
  }

  click(by?: unknown) {
    const rope = by && typeof by === 'object' && 'mesh' in by ? (by as Prop) : null;
    const from = this.wound;
    const goal = this.rope ? 0 : this.turns;
    void this.area.animate(1.2, (part) => { this.wound = from + (goal - from) * part; }).then(() => {
      if (goal && rope) this.fasten(rope);
      else if (!goal) this.undo(null);
    });
  }

  private track(hand: Object3D) { return new TurnTracker(hand, this.position(), new Vector3(0, 1, 0), 'swing'); }

  private update() {
    const { physics } = this.area;
    const near = physics.props.find((p) => p.held && this.takes(p) && p.mesh.position.distanceTo(this.position()) < NEAR);
    this.marker.visible = physics.props.some((p) => p.held && this.takes(p));
    if (near && near !== this.winding?.rope) this.winding = { rope: near, tracker: this.track(near.mesh) };
    if (!near && this.winding) {
      this.winding = null;
      if (!this.rope) this.wound = 0;
    }
    if (this.winding) {
      const step = this.winding.tracker.update();
      this.wound = Math.abs(this.winding.tracker.total) / ROUND;
      this.feel.moved(step, physics.handOf(this.winding.rope));
      if (this.wound >= this.turns) this.fasten(this.winding.rope);
    }
    this.coils.forEach((coil, i) => { coil.visible = this.wound > i + 0.3; });
  }

  private fasten(rope: Prop) {
    const { physics } = this.area;
    this.area.game.player.letGo(rope);
    physics.takeAway(rope);
    this.winding = null;
    this.rope = rope;
    this.wound = this.turns;
    physics.moveTo(rope, this.position().add(new Vector3(0, -0.02, (this.options.radius ?? 0.05) + 0.05)));
    physics.fix(rope, Infinity);
    rope.worked = this;
    if (this.options.tied === rope && this.area.time === 0) return;
    this.area.sound.play('good', this.place, 0.8);
    this.options.onTied?.(rope);
  }

  private undo(hand: Object3D | null) {
    const { rope } = this;
    if (!rope) return;
    this.rope = null;
    this.wound = 0;
    rope.worked = undefined;
    this.area.physics.free(rope);
    this.area.sound.play('good', this.place, 0.7);
    if (hand) this.area.game.player.swapGrip(hand, rope);
    this.options.onUntied?.(rope);
  }
}
