import { Group, Quaternion, Vector3, type Object3D } from 'three';
import type { Clearance } from './clearance';
import { Panel } from './text';

/** How near, for eyes that have to turn inward, and how far away the words may come, in metres. */
const NEAREST = 0.3;
const FURTHEST = 1.6;
/** Where the words are, as a part of the distance to what is behind them. */
const IN_FRONT = 0.86;
/** One place is looked at in every so many frames. In the headset each costs up to two milliseconds. */
const FRAMES_EACH = 2;
const COME = 24;
const GO = 2.5;

interface Shown { object: Object3D; points: Vector3[]; }

/**
 * Words that stay before the player's eyes. Both eyes have to agree on how far away they are: words that are drawn over a
 * wall but stand behind it cannot be looked at, and make the player cross-eyed. So everything in here is always nearer than
 * whatever is behind it. It gets smaller as it comes nearer, so it looks the same. Hands simply pass in front of it.
 */
export class Messages extends Group {
  private list: Shown[] = [];
  private seen = new Map<Vector3, number>();
  private turn = 0;
  private awake = false;

  constructor(private clearance: Clearance) { super(); }

  /** Adds something. `points` are the places that have to be free, or else its middle and corners. */
  show(object: Object3D, points?: Vector3[]) {
    this.add(object);
    if (!points && object instanceof Panel) {
      const { width, height } = object.geometry.parameters;
      points = [[0, 0], [-0.48, -0.5], [0.48, -0.5], [-0.48, 0.5], [0.48, 0.5]].map(([x, y]) => new Vector3(x * width, y * height, 0).add(object.position));
    }
    this.list.push({ object, points: points ?? [object.position.clone()] });
    return this;
  }

  update(dt: number) {
    const points = this.list.filter((s) => s.object.visible).flatMap((s) => s.points);
    if (!points.length) {
      this.awake = false;
      return;
    }
    // Something that has just appeared has to be in the right place at once.
    const fresh = points.filter((p) => !this.awake || !this.seen.has(p));
    if (!this.awake) this.seen.clear();
    for (const point of fresh) this.measure(point);
    if (!fresh.length) if (this.turn++ % FRAMES_EACH === 0) this.measure(points[(this.turn / FRAMES_EACH | 0) % points.length]);
    for (const known of this.seen.keys()) if (!points.includes(known)) this.seen.delete(known);
    const wish = Math.min(...points.map((p) => this.seen.get(p)!));
    const now = this.scale.x;
    if (!this.awake || wish < now) this.scale.setScalar(this.awake ? now + (wish - now) * (1 - Math.exp(-COME * dt)) : wish);
    else if (wish > now * 1.06) this.scale.setScalar(now + (wish - now) * (1 - Math.exp(-GO * dt)));
    this.awake = true;
  }

  /** How large everything may be so that this point is in front of what is behind it. At 1 the point is where it was put. */
  private measure(point: Vector3) {
    const camera = this.parent!;
    const from = camera.getWorldPosition(new Vector3());
    const way = point.clone().normalize().applyQuaternion(camera.getWorldQuaternion(new Quaternion()));
    const far = point.length();
    const free = this.clearance.ahead(from, way, FURTHEST / IN_FRONT + 0.2) * IN_FRONT;
    this.seen.set(point, Math.max(NEAREST, Math.min(FURTHEST, free)) / far);
  }
}
