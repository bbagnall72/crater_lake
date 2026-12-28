import type { Object3D, Vector3 } from 'three';
import type { Prop } from './physics';
import type { Player } from './player';

/** What a hand does while it holds on to a door, a lever or a ladder. */
export interface Grip {
  /** The hand is drawn on this from the moment it takes hold, wherever the real hand goes. */
  on?: Object3D;
  update(dt: number): void;
  release(): void;
}

/** Something fixed in place that can be taken hold of. */
export interface Handle {
  /** The visible objects, for clicking on a normal screen. */
  meshes: Object3D[];
  /** Metres from a point to the nearest place to hold. */
  distance(at: Vector3): number;
  grab(hand: Object3D, player: Player): Grip;
  /** On a normal screen a click does the whole movement by itself. */
  click(player: Player): void;
}

/** A place where something held in the hand can be worked with: a bolt, a post to tie to, a rag to burn. */
export interface WorkSpot {
  position(): Vector3;
  /** Whether this object can do something here now. */
  takes(prop: Prop): boolean;
  /** On a normal screen a click does the hand's work by itself. */
  click(prop: Prop): void;
}

/** Something to point at and choose: a person, a phone, a button. */
export interface Selectable {
  name: string;
  object: Object3D;
  label: string | (() => string);
  /** Metres. */
  range: number;
  /** It can be chosen through whatever stands in the way: something that is loud, or lights up. */
  through?: boolean;
  /** Chosen by more than pointing straight at it: how far away it is for this line of sight, or null. */
  aimed?(from: Vector3, way: Vector3): number | null;
  /** Only to look at: anything that can be taken, used or chosen comes first. */
  look?: boolean;
  enabled(): boolean;
  action(): void;
}
