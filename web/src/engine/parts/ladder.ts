import { Group, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { Grip, Handle } from '../hands';
import type { Player } from '../player';

const RUNG_GAP = 0.3;
/** The rails stick out this far above the top, to hold on to while stepping off. */
const RAIL = 1;
/** Letting go this close below the top puts the player on it. */
const TOP_REACH = 0.8;

export interface LadderOptions {
  name: string;
  /** Middle of the bottom rung line. */
  at: V3;
  /** Metres from the bottom to the floor it leads to. */
  height: number;
  /** Degrees. At 0 the climber faces north (-z) and steps off to the north. */
  turn?: number;
  parent?: Object3D;
  /** Where the feet land after climbing up, seen from the bottom of the ladder. */
  landing?: V3;
  onTop?(): void;
}

/** Climb by taking hold of the rungs and pulling down. On a normal screen a click goes to the other end. */
export class Ladder implements Handle {
  meshes: Object3D[];
  private group = new Group();

  constructor(private area: Area, private options: LadderOptions) {
    const { height } = options;
    this.group.position.set(...options.at);
    this.group.rotation.y = ((options.turn ?? 0) * Math.PI) / 180;
    (options.parent ?? area.scene).add(this.group);
    this.meshes = [this.group];
    const tall = height + RAIL;
    for (const x of [-0.25, 0.25]) area.decor({ parent: this.group, box: [0.05, tall, 0.05], at: [x, tall / 2, 0], color: 0xb08a4a });
    for (let y = RUNG_GAP; y < tall; y += RUNG_GAP) area.decor({ parent: this.group, box: [0.5, 0.04, 0.04], at: [0, y, 0], color: 0xd9b26a });
    area.handles.push(this);
    area.register(options.name, this);
  }

  distance(at: Vector3) {
    const local = this.group.worldToLocal(at.clone());
    const nearest = new Vector3(Math.max(-0.27, Math.min(0.27, local.x)), Math.max(0, Math.min(this.options.height + RAIL, local.y)), 0);
    return Math.max(0, local.distanceTo(nearest) - 0.05);
  }

  grab(hand: Object3D, player: Player): Grip {
    const start = hand.getWorldPosition(new Vector3());
    player.climbing++;
    return {
      recordPoint: () => start,
      update: () => player.shift(start.clone().sub(hand.getWorldPosition(new Vector3()))),
      release: () => {
        player.climbing--;
        if (!player.climbing && this.climbed(player) > this.options.height - TOP_REACH) this.toTop(player);
      },
    };
  }

  click(player: Player) {
    if (this.climbed(player) > this.options.height / 2) void player.fadeTo(this.group.localToWorld(new Vector3(0, 0, 0.45)));
    else void this.area.game.fade(() => this.toTop(player));
  }

  private climbed(player: Player) { return this.group.worldToLocal(player.feet()).y; }

  private toTop(player: Player) {
    player.placeFeet(this.group.localToWorld(new Vector3(...(this.options.landing ?? [0, this.options.height, -0.55]))));
    this.options.onTop?.();
  }
}
