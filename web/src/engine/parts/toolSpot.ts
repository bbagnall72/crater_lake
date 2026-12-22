import { Group, Mesh, MeshBasicMaterial, TorusGeometry, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { WorkSpot } from '../hands';
import type { Prop } from '../physics';
import { Feel } from './motion';

/** Metres a second that count as a blow. */
const BLOW = 1.2;

export interface ToolSpotOptions {
  name: string;
  at: V3;
  parent?: Object3D;
  /** Tag of the tool: `fire`, `saw`, `hammer`, ... For a wrench on a bolt use `area.screw`, for a crowbar `area.pry`. */
  tool: string;
  /** Metres between the tool and the spot. */
  reach?: number;
  /** What the hand has to do. `rub` is for sawing, filing, wiping and striking a match. `hold` is only for things like fire. */
  motion?: 'hold' | 'rub' | 'strike';
  /** Seconds for `hold`, metres of movement for `rub`, blows for `strike`. */
  amount?: number;
  /** The same as `amount`, for `hold`. */
  seconds?: number;
  /** 0 to 1, for showing how the work goes on. */
  onProgress?(part: number): void;
  onDone(): void;
}

/** A place where a held tool does something. Works once, until `again()`. */
export class ToolSpot implements WorkSpot {
  done = false;
  place = new Group();
  readonly amount: number;
  readonly motion: 'hold' | 'rub' | 'strike';
  private worked = 0;
  private wasNear = false;
  private last = new Map<Prop, Vector3>();
  private feel: Feel;
  private marker = new Mesh(new TorusGeometry(0.05, 0.006, 8, 24), new MeshBasicMaterial({ color: 0xffd27a }));

  constructor(private area: Area, readonly options: ToolSpotOptions) {
    this.motion = options.motion ?? 'hold';
    this.amount = options.amount ?? options.seconds ?? { hold: 0.8, rub: 3, strike: 3 }[this.motion];
    this.place.position.set(...options.at);
    (options.parent ?? area.scene).add(this.place);
    this.place.add(this.marker);
    this.feel = new Feel(area, this.place, 'creak', this.motion === 'rub' ? 0.25 : 0.2);
    area.workSpots.push(this);
    area.register(options.name, this);
    area.onUpdate((dt) => this.update(dt));
  }

  position() { return this.place.getWorldPosition(new Vector3()); }
  takes(prop: Prop) { return !this.done && prop.tag === this.options.tool; }
  again() { this.done = false; this.worked = 0; }

  click() {
    if (this.motion === 'hold') return this.finish();
    const from = this.worked;
    void this.area.animate(1.5, (part) => this.work(from + (this.amount - from) * part - this.worked, null));
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.marker.visible = false;
    this.area.sound.play('click', this.place);
    this.options.onDone();
  }

  private work(amount: number, hand: Object3D | null) {
    if (this.done || amount <= 0) return;
    this.worked += amount;
    if (this.motion !== 'hold') this.feel.moved(amount, hand);
    this.options.onProgress?.(Math.min(1, this.worked / this.amount));
    if (this.worked >= this.amount - 1e-6) this.finish();
  }

  private update(dt: number) {
    if (this.done) return;
    const tools = this.area.physics.props.filter((p) => p.held && p.tag === this.options.tool);
    this.marker.visible = tools.length > 0;
    const at = this.position();
    const reach = this.options.reach ?? 0.14;
    const tool = tools.find((p) => at.distanceTo(p.tip ? p.mesh.localToWorld(p.tip.clone()) : (p.collider.projectPoint(at, true)!.point as Vector3)) < reach);
    const moved = tool && this.last.has(tool) ? tool.mesh.position.distanceTo(this.last.get(tool)!) : 0;
    const hand = tool ? this.area.physics.handOf(tool) : null;
    if (this.motion === 'hold') {
      if (tool) this.work(dt, hand);
      else this.worked = 0;
    } else if (this.motion === 'rub') {
      if (moved < 0.2) this.work(moved, hand);
    } else if (tool && !this.wasNear && moved / dt > BLOW) {
      this.area.sound.play('thud', this.place, 1.5);
      this.area.game.player.pulse(hand, 0.9, 60);
      this.work(1, hand);
    }
    this.wasNear = !!tool;
    this.last.clear();
    for (const p of tools) this.last.set(p, p.mesh.position.clone());
    this.marker.rotation.z = (this.worked / this.amount) * 5;
  }
}
