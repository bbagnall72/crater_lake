import type { Object3D } from 'three';
import type { Area } from '../../engine/area';

/** Metres a second at which it changes up out of each gear, and engine turns a minute for each metre a second in it. */
const GEARS = [{ until: 2.2, turns: 860 }, { until: 4.4, turns: 430 }, { until: 7, turns: 270 }, { until: Infinity, turns: 172 }];
/** It changes down only this much below where it changed up, so that a steady speed never makes it change to and fro. */
const LATER = 0.72;
const [IDLE, WORKING] = [700, 1200];
/** How fast the engine turns in the recordings: `steady_engine.py` has evened them out. */
const RECORDED = { idle: 700, pull: 1490, rev: 1520 };
/** Seconds that the engine takes to follow a change of gear or of the pedal. */
const [FOLLOWS, SHIFT] = [0.22, 0.35];

/** The engine of the pickup. What it sounds like comes from the speed alone: at a steady speed it is a steady sound. */
export class Motor {
  gear = 0;
  turns = IDLE;
  private work = 0;
  private last = 0;
  private shifting = 0;
  private idle;
  private pull;
  private rev;

  constructor(area: Area, truck: Object3D) {
    this.idle = area.loop('pickup_idle', truck, 3);
    this.pull = area.loop('pickup_low', truck, 3);
    this.rev = area.loop('pickup_mid', truck, 3);
  }

  /** `loud` is 0 when it is off, and less than 1 while somebody speaks. `most` is the acceleration of the truck. */
  update(dt: number, speed: number, loud: number, most: number) {
    const before = this.gear;
    if (speed > GEARS[this.gear].until) this.gear++;
    else if (this.gear && speed < GEARS[this.gear - 1].until * LATER) this.gear--;
    if (this.gear !== before) this.shifting = SHIFT;
    this.shifting = Math.max(0, this.shifting - dt);
    const follow = 1 - Math.exp(-dt / FOLLOWS);
    this.turns += (Math.max(IDLE, speed * GEARS[this.gear].turns) - this.turns) * follow;
    // Gaining speed is work, and going along is a little. Between two gears the foot is off the pedal.
    const gain = dt ? Math.max(0, speed - this.last) / dt / most : 0;
    this.last = speed;
    this.work += ((this.shifting ? 0 : Math.min(1, gain)) - this.work) * follow;
    const awake = Math.min(1, Math.max(0, (this.turns - IDLE) / (WORKING - IDLE)));
    this.idle.set(loud * 0.3 * (1 - awake) ** 0.5, this.turns / RECORDED.idle);
    this.pull.set(loud * 0.3 * awake * (1 - 0.5 * this.work), this.turns / RECORDED.pull);
    this.rev.set(loud * 0.4 * awake * this.work, this.turns / RECORDED.rev);
  }
}
