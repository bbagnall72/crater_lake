import { Quaternion, Vector3 } from 'three';
import type { Area } from './area';
import type { Hand } from './hand';
import type { Palm } from './physics';

/** Seconds after letting go before a hand pushes again, so that it does not knock over what it just put down. */
const REST = 0.4;
/** Faster than this in one frame is not a movement but a jump: turning on the spot, or tracking that was lost. */
const JUMP = 0.35;
/** So near its middle there may be nothing when a hand becomes solid, or that would be shot away. */
const CLEAR = 0.05;
/** A thing that cannot get out of the way for so many seconds, because a wall is behind it, lets the hand through. */
const SQUEEZED = 0.1;

/**
 * Open hands are solid for loose things: they slap, sweep and push them. A hand that grips, holds something or works a handle
 * goes through everything, so that taking hold of a thing never knocks it away.
 */
export class Palms {
  private palms: { hand: Hand; palm: Palm; idle: number; on: boolean; inside: number; last: Vector3 }[];
  private at = new Vector3();
  private turn = new Quaternion();

  constructor(private area: Area) {
    this.palms = area.game.player.hands.map((hand) => ({ hand, palm: area.physics.addPalm((push) => hand.pulse(Math.min(0.5, 0.12 + push * 0.12), 18), hand.hold), idle: 0, on: false, inside: 0, last: new Vector3() }));
  }

  update(dt: number) {
    const { physics } = this.area;
    for (const p of this.palms) {
      const { hand } = p;
      hand.hold.getWorldPosition(this.at);
      hand.hold.getWorldQuaternion(this.turn);
      const open = !!hand.source && hand.hold.visible && !hand.carrying && !hand.grip && !hand.gripping && (hand.source.gamepad?.buttons[1]?.value ?? 0) < 0.25;
      p.idle = open ? p.idle + dt : 0;
      const jumped = p.last.distanceTo(this.at) > JUMP;
      p.last.copy(this.at);
      p.inside = p.on && physics.holds(this.at) ? p.inside + dt : 0;
      const squeezes = p.inside > SQUEEZED;
      if (!open || jumped || squeezes) {
        if (p.on) physics.setPalm(p.palm, false, this.at, this.turn);
        p.on = false;
        if (squeezes) p.idle = 0;
      } else if (p.on) physics.movePalm(p.palm, this.at, this.turn, dt);
      else if (p.idle > REST && !physics.nearest(this.at, CLEAR)) {
        p.on = true;
        physics.setPalm(p.palm, true, this.at, this.turn);
      }
    }
  }
}
