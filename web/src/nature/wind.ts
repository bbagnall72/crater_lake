import type { Object3D } from 'three';
import type { Area } from '../engine/area';
import type { Effect } from '../engine/sound';

export type Strength = 'low' | 'medium' | 'high';
/** What the wind blows through. */
export type Through = 'trees' | 'house' | 'wires';
/**
 * Every gust is a recording of its own. How hard it blows at its strongest, how loud it is, how many seconds it lasts, and
 * after how many it is at its strongest: that is how long its recording swells.
 */
interface Gust { through: Through; strength: Strength; force: number; loud: number; seconds: number; swell: number }
const GUSTS: Partial<Record<Effect, Gust>> = {
  gust_trees_strong: { through: 'trees', strength: 'high', force: 1, loud: 0.85, seconds: 13, swell: 3.4 },
  gust_trees_long: { through: 'trees', strength: 'medium', force: 0.7, loud: 0.5, seconds: 17, swell: 5 },
  gust_trees_short: { through: 'trees', strength: 'medium', force: 0.62, loud: 0.45, seconds: 6, swell: 1.7 },
  gust_trees_soft: { through: 'trees', strength: 'low', force: 0.42, loud: 0.42, seconds: 11, swell: 3.4 },
  gust_house_strong: { through: 'house', strength: 'high', force: 0.95, loud: 0.75, seconds: 11, swell: 3 },
  gust_house_whine: { through: 'house', strength: 'medium', force: 0.66, loud: 0.34, seconds: 9, swell: 2.8 },
  gust_house_soft: { through: 'house', strength: 'low', force: 0.4, loud: 0.4, seconds: 8, swell: 2.4 },
  gust_wires_long: { through: 'wires', strength: 'medium', force: 0.68, loud: 0.5, seconds: 14, swell: 3.6 },
  gust_wires_strong: { through: 'wires', strength: 'high', force: 0.92, loud: 0.6, seconds: 12, swell: 2.4 },
  gust_wires_soft: { through: 'wires', strength: 'low', force: 0.44, loud: 0.4, seconds: 7, swell: 1.9 },
};
/** Weak ones come more often than strong ones. */
const OFTEN: Record<Strength, number> = { low: 0.45, medium: 0.36, high: 0.19 };
/** It comes from somewhere: this many metres away, and that is how far away it is as loud as it gets. */
const [AWAY, REACH] = [9, 9];
const CALM = 0.16;
/** Seconds between two gusts: anything from the one to the other, more often short than long. */
const [SHORT, LONG] = [2, 19];
/** Gusts that have just been heard are not heard again. */
const REMEMBERED = 4;

/**
 * The wind of this area. Gusts come when they like, from all sides, each a recording of its own. Everything that hangs or
 * turns here asks how hard it blows, so that it all moves together. Find it with `area.find<Wind>('wind')`.
 */
export class Wind {
  /** From about 0.15, when it is calm, to 1, the strongest gust. */
  force = CALM;
  /** The gust that blows now. */
  gust: Strength | null = null;
  private blowing: Gust | null = null;
  private heard: string[] = [];
  private from;
  private since = 0;
  private pause = 3;
  private stops = () => {};
  private listeners: ((strength: Strength) => void)[] = [];

  /** `through` is what there is here for the wind to be heard in, and how often it is each of them. */
  constructor(private area: Area, private through: Partial<Record<Through, number>>, private places: Partial<Record<Through, Object3D>> = {}) {
    this.from = area.group([0, 0, 0]);
    area.recordings('wind');
    area.register('wind', this);
    area.onUpdate((dt) => this.update(dt));
  }

  /** Calls back when a gust has reached its strength. */
  onGust(listener: (strength: Strength) => void) { this.listeners.push(listener); }

  /** The strength is left to chance unless one is given. */
  blow(strength?: Strength) {
    const allowed = Object.entries(GUSTS).filter(([, gust]) => this.through[gust.through] && (!strength || gust.strength === strength));
    if (!allowed.length) return;
    const fresh = allowed.filter(([name]) => !this.heard.includes(name));
    const some = fresh.length ? fresh : allowed;
    const weight = ([, gust]: [string, Gust]) => this.through[gust.through]! * OFTEN[gust.strength];
    let roll = Math.random() * some.reduce((sum, one) => sum + weight(one), 0);
    const [name, gust] = some.find((one) => (roll -= weight(one)) < 0) ?? some[0];
    this.heard = [name, ...this.heard].slice(0, REMEMBERED);
    [this.blowing, this.gust, this.since] = [gust, gust.strength, 0];
    this.stops();
    // Out of the tree tops, off the wires, or round a corner of the house.
    const place = this.places[gust.through];
    if (!place) {
      const side = Math.random() * Math.PI * 2;
      const eyes = this.area.game.player.head();
      this.from.position.set(eyes.x + Math.cos(side) * AWAY, gust.through === 'house' ? 2 : 7, eyes.z + Math.sin(side) * AWAY);
    }
    this.stops = this.area.sound.play(name as Effect, place ?? this.from, 0.92 + Math.random() * 0.16, gust.loud * (0.8 + 0.3 * Math.random()), REACH);
  }

  private update(dt: number) {
    if (!this.blowing) {
      this.force += (CALM - this.force) * Math.min(1, dt);
      if ((this.pause -= dt) > 0) return;
      return this.blow();
    }
    const { force, seconds, swell } = this.blowing;
    const before = this.since;
    this.since += dt;
    if (before < swell * 0.7 && this.since >= swell * 0.7) for (const listener of this.listeners) listener(this.blowing.strength);
    const fades = Math.min(1, Math.max(0, (seconds - this.since) / (seconds * 0.5)));
    const part = smooth(Math.min(1, this.since / swell)) * smooth(fades);
    // Never quite even while it lasts.
    this.force = CALM + (force - CALM) * part * (0.88 + 0.12 * Math.sin(this.since * 2.7));
    if (this.since < seconds) return;
    this.gust = this.blowing = null;
    this.pause = SHORT + (LONG - SHORT) * Math.random() ** 1.6;
  }
}
const smooth = (t: number) => t * t * (3 - 2 * t);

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
