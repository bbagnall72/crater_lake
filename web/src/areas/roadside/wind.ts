import type { Area } from '../../engine/area';

/** The wind comes and goes: 0 is still, 1 is the strongest gust. The same everywhere at the same time. */
export function gust(seconds: number): number {
  const slow = 0.5 + 0.5 * Math.sin(seconds * 0.42 + Math.sin(seconds * 0.17) * 1.9);
  return 0.18 + 0.82 * slow * slow * (0.8 + 0.2 * Math.sin(seconds * 1.3));
}

/** Something that hangs and swings by itself: how far it is out, in radians to the east and to the south. */
export class Swing {
  east = 0;
  south = 0;
  private speed = [0, 0];

  /** `quick` is how many radians of its swing pass in a second, and `calm` how soon it comes to rest. */
  constructor(private quick: number, private calm: number) {}

  push(east: number, south: number) {
    this.speed[0] += east;
    this.speed[1] += south;
  }

  update(dt: number) {
    const step = Math.min(dt, 0.05);
    const pull = this.quick * this.quick;
    this.speed[0] -= (this.east * pull + this.speed[0] * this.calm) * step;
    this.speed[1] -= (this.south * pull + this.speed[1] * this.calm) * step;
    this.east = Math.max(-0.6, Math.min(0.6, this.east + this.speed[0] * step));
    this.south = Math.max(-0.6, Math.min(0.6, this.south + this.speed[1] * step));
  }

  /** How fast it moves. */
  get pace() { return Math.hypot(...this.speed); }
}

/** Lets the wind blow on it, with little gusts of its own. */
export function blow(area: Area, swing: Swing, dt: number, strength: number, own: number) {
  const { time } = area;
  const wind = gust(time) * strength * dt;
  swing.push(wind * (0.5 + Math.sin(time * 2.3 + own) + 0.6 * Math.sin(time * 5.1 + own * 2.7)), wind * (Math.sin(time * 1.9 + own * 1.7) + 0.6 * Math.sin(time * 4.3 + own)));
}
