import type { Area } from '../../engine/area';

export type Strength = 'low' | 'medium' | 'high';
/** How hard each kind of gust blows at its strongest, how many seconds it lasts, how loud it is, and how often it comes. */
const GUSTS: Record<Strength, { force: number; seconds: number; loud: number; often: number }> = {
  low: { force: 0.42, seconds: 8.5, loud: 0.16, often: 0.45 },
  medium: { force: 0.68, seconds: 8, loud: 0.27, often: 0.35 },
  high: { force: 1, seconds: 7.5, loud: 0.42, often: 0.2 },
};
const CALM = 0.16;
/** Seconds between two gusts: anything from the one to the other, more often short than long. */
const [SHORT, LONG] = [2, 19];
/** Seconds until a gust is at its strongest. Its recording swells just as long. */
const SWELL = 2.2;

/**
 * The wind of this area. Gusts come when they like: low, medium or high, each with its own sound. Everything that hangs or
 * turns here asks how hard it blows, so that it all moves together. Find it with `area.find<Wind>('wind')`.
 */
export class Wind {
  /** From about 0.15, when it is calm, to 1, the strongest gust. */
  force = CALM;
  /** The gust that blows now. */
  gust: Strength | null = null;
  private since = 0;
  private pause = 3;
  private stops = () => {};
  /** Holding its breath. */
  quiet = false;
  private listeners: ((strength: Strength) => void)[] = [];

  constructor(private area: Area) {
    area.register('wind', this);
    area.onUpdate((dt) => this.update(dt));
  }

  /** Calls back when a gust has reached its strength. */
  onGust(listener: (strength: Strength) => void) { this.listeners.push(listener); }

  /** Holds its breath, or goes on. */
  still(quiet: boolean) {
    this.quiet = quiet;
    if (!quiet) return;
    this.stops();
    this.gust = null;
    this.pause = SHORT;
  }

  blow(strength: Strength) {
    this.gust = strength;
    this.since = 0;
    this.stops();
    this.stops = this.area.sound.play(`gust_${strength}`, undefined, 0.92 + Math.random() * 0.2, GUSTS[strength].loud);
  }

  private update(dt: number) {
    if (!this.gust) {
      this.force += (CALM * (this.quiet ? 0.2 : 1) - this.force) * Math.min(1, dt);
      if (this.quiet || (this.pause -= dt) > 0) return;
      return this.blow(pick());
    }
    const { force, seconds } = GUSTS[this.gust];
    const before = this.since;
    this.since += dt;
    if (before < SWELL * 0.7 && this.since >= SWELL * 0.7) for (const listener of this.listeners) listener(this.gust);
    const fades = Math.min(1, Math.max(0, (seconds - this.since) / (seconds * 0.5)));
    const part = smooth(Math.min(1, this.since / SWELL)) * smooth(fades);
    // Never quite even while it lasts.
    this.force = CALM + (force - CALM) * part * (0.88 + 0.12 * Math.sin(this.since * 2.7));
    if (this.since < seconds) return;
    this.gust = null;
    this.pause = SHORT + (LONG - SHORT) * Math.random() ** 1.6;
  }
}
const smooth = (t: number) => t * t * (3 - 2 * t);

function pick(): Strength {
  let roll = Math.random();
  for (const [strength, { often }] of Object.entries(GUSTS)) if ((roll -= often) < 0) return strength as Strength;
  return 'low';
}

/** Something that hangs and swings by itself: how far it is out, in radians to the east and to the south. */
export class Swing {
  east = 0;
  south = 0;
  private speed = [0, 0];

  /** `quick` is how many radians of its swing pass in a second, `calm` how soon it comes to rest, and `most` how far out it can be. */
  constructor(private quick: number, private calm: number, private most = 0.6) {}

  push(east: number, south: number) {
    this.speed[0] += east;
    this.speed[1] += south;
  }

  update(dt: number) {
    const step = Math.min(dt, 0.05);
    const pull = this.quick * this.quick;
    this.speed[0] -= (this.east * pull + this.speed[0] * this.calm) * step;
    this.speed[1] -= (this.south * pull + this.speed[1] * this.calm) * step;
    this.east = Math.max(-this.most, Math.min(this.most, this.east + this.speed[0] * step));
    this.south = Math.max(-this.most, Math.min(this.most, this.south + this.speed[1] * step));
  }

  /** How fast it moves. */
  get pace() { return Math.hypot(...this.speed); }
}

/** Lets the wind blow on it, with little gusts of its own. */
export function blow(wind: Wind, time: number, swing: Swing, dt: number, strength: number, own: number) {
  const push = wind.force * strength * dt;
  swing.push(push * (0.5 + Math.sin(time * 2.3 + own) + 0.6 * Math.sin(time * 5.1 + own * 2.7)), push * (Math.sin(time * 1.9 + own * 1.7) + 0.6 * Math.sin(time * 4.3 + own)));
}
