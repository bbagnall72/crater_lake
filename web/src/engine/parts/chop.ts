import { Vector3 } from 'three';
import type { Area } from '../area';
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
