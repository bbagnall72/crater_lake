import { Quaternion, Vector3 } from 'three';
import type { Area, V3 } from '../area';
import type { WorkSpot } from '../hands';
import type { Prop } from '../physics';

/** Metres a second at the head of the axe: a real swing, but not a hard one. */
const SWING = 1.8;

export interface ChopOptions {
  name: string;
  /** What has to be hit. Null while there is nothing to chop. */
  target(): Prop | null;
  /** Tag of the tool. */
  tool?: string;
  /** Metres a second. */
  speed?: number;
  /** Which way the blow went, as far as it is known. */
  onChop(target: Prop, by: Prop): void;
}

/** Something that one good blow takes apart: a board on a door, a log on a block. */
export class Chop implements WorkSpot {
  constructor(private area: Area, readonly options: ChopOptions) {
    area.chops.push(this);
    area.workSpots.push(this);
    area.register(options.name, this);
  }

  position() { return this.options.target()?.mesh.position.clone() ?? new Vector3(0, -1000, 0); }
  takes(prop: Prop) { return prop.tag === (this.options.tool ?? 'axe') && !!this.options.target(); }

  /** For something that is gone, so that hundreds of them do not pile up. */
  remove() {
    this.area.chops = this.area.chops.filter((chop) => chop !== this);
    this.area.workSpots = this.area.workSpots.filter((spot) => spot !== this);
    this.area.unregister(this.options.name);
  }

  /** Called for everything the tool bumps into. Returns whether it was a blow that counted. */
  struck(tool: Prop, thing: Prop, speed: number) {
    if (!this.takes(tool) || this.options.target() !== thing || speed < (this.options.speed ?? SWING)) return false;
    this.done(tool, thing);
    return true;
  }

  click(tool: Prop) {
    const target = this.options.target();
    if (target) this.done(tool, target);
  }

  private done(tool: Prop, target: Prop) {
    this.area.sound.play('chop', tool.mesh);
    this.area.game.player.pulse(this.area.physics.handOf(tool), 1, 90);
    this.options.onChop(target, tool);
  }
}

/** How deep the edge goes into the wood, and how far the hand has to pull it back out, in metres. */
const DEPTH = 0.03;
const PULL_OUT = 0.07;
/** The edge has to hit at least this squarely: 1 is straight on, 0 is with the flat of the blade. */
const SQUARE = 0.45;

export interface BiteOptions {
  name: string;
  /** The middle of a round block that stands upright. */
  at: V3;
  /** Radius, height. */
  cylinder: [number, number];
  tool?: string;
  speed?: number;
  /** Whether the axe reaches the wood now. */
  free?(): boolean;
}

/** Wood that an axe stays stuck in when it is swung at it, at the angle at which it hit. Pull it back to get it out. */
export class Bite implements WorkSpot {
  /** What sticks in it. */
  tool: Prop | null = null;

  constructor(private area: Area, readonly options: BiteOptions) {
    area.bites.push(this);
    area.workSpots.push(this);
    area.register(options.name, this);
  }

  position() { const [x, y, z] = this.options.at; return new Vector3(x, y + this.options.cylinder[1] / 2, z); }
  takes(prop: Prop) { return prop.tag === (this.options.tool ?? 'axe') && (this.options.free?.() ?? true); }

  /** Called when the tool hits something solid. Returns whether it stays in this. */
  struck(tool: Prop, speed: number) {
    if (tool.stuck || !tool.tip || !this.takes(tool) || speed < (this.options.speed ?? SWING)) return false;
    const { at: [x, y, z], cylinder: [radius, height] } = this.options;
    const at = new Vector3().copy(tool.body.translation() as Vector3);
    const turn = new Quaternion().copy(tool.body.rotation() as Quaternion);
    const edge = tool.tip.clone().applyQuaternion(turn).add(at);
    const out = new Vector3(edge.x - x, 0, edge.z - z);
    const far = out.length();
    const above = edge.y - (y + height / 2);
    if (far > radius + 0.06 || above > 0.08 || edge.y < y - height / 2 + 0.05) return false;
    // It goes in from the top or from the side, whichever is nearer.
    const top = Math.abs(above) < Math.abs(far - radius) || far < 0.03;
    const normal = top ? new Vector3(0, 1, 0) : out.normalize();
    const blade = new Vector3(0, -1, 0).applyQuaternion(turn);
    const square = -blade.dot(normal);
    if (square < SQUARE) return false;
    const over = top ? above : far - radius;
    at.addScaledVector(blade, (over + DEPTH) / square);
    this.area.physics.stick(tool, at, turn, PULL_OUT, blade.negate());
    this.done(tool);
    return true;
  }

  /** On a normal screen: straight into the top, with the handle toward the player. */
  click(tool: Prop) {
    const away = this.position().sub(this.area.game.player.head()).setY(0).normalize();
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), away).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.35));
    const at = this.position().sub(tool.tip!.clone().applyQuaternion(turn));
    at.y -= DEPTH;
    this.area.game.player.letGo(tool);
    this.area.physics.takeAway(tool);
    this.area.physics.stick(tool, at, turn, PULL_OUT, new Vector3(0, 1, 0));
    this.done(tool);
  }

  private done(tool: Prop) {
    this.tool = tool;
    const { onFree } = tool;
    tool.onFree = () => { this.tool = null; tool.onFree = onFree; onFree?.(); this.area.sound.play('creak', tool.mesh, 1.5, 0.5); };
    this.area.sound.play('chop', tool.mesh);
    this.area.game.player.pulse(this.area.physics.handOf(tool), 1, 110);
  }
}
