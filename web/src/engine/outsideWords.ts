import { Group, Quaternion, Vector3 } from 'three';
import type { Player } from './player';
import { Panel } from './text';

/** Metres from the eyes: far enough that eyes that look at the road do not have to turn inward to read. */
const FAR = 6;
const NEAREST = 2.6;
const IN_FRONT = 0.85;
/** The hood of a truck ends this far ahead of its seats. */
const HOOD = 2.1;
/** How far above the horizon they hang, as a part of the distance. */
const [LOW, HIGH] = [0.085, 0.175];

/**
 * Words for whoever sits in a truck. They hang outside in front of the windshield like a thing in the world, so that the
 * wheel, the mirror and the pillars pass in front of them, and stay ahead of the truck when the head turns.
 */
export class OutsideWords extends Group {
  readonly caption = new Panel({ width: 3.6, height: 0.62, paper: '#0b1114', centred: true, line: 0.17 });
  readonly note = new Panel({ width: 2.6, height: 0.36, paper: '#5a4312', centred: true, line: 0.15 });
  private far = FAR;

  constructor() {
    super();
    this.caption.position.y = LOW * FAR;
    this.note.position.y = HIGH * FAR;
    // The fog does not grey them, and they are there before the glass and the sky are drawn.
    for (const { material } of [this.caption, this.note]) material.fog = false;
    this.add(this.caption, this.note);
    this.visible = false;
  }

  /** Keeps them ahead of the seat, and nearer when something solid stands there. */
  follow(player: Player, dt: number) {
    const { seat } = player;
    if (!this.visible || !seat) return;
    const turn = seat.getWorldQuaternion(new Quaternion());
    const ahead = new Vector3(0, 0, -1).applyQuaternion(turn);
    const eyes = seat.getWorldPosition(new Vector3());
    const free = HOOD + player.clear(eyes.clone().addScaledVector(ahead, HOOD), ahead, FAR / IN_FRONT - HOOD);
    const wish = Math.max(NEAREST, Math.min(FAR, free * IN_FRONT));
    this.far = wish < this.far ? wish : this.far + (wish - this.far) * Math.min(1, dt * 2);
    this.scale.setScalar(this.far / FAR);
    this.position.copy(eyes).addScaledVector(ahead, this.far);
    this.quaternion.copy(turn);
  }
}
