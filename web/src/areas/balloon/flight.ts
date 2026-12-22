import { Vector3 } from 'three';

/** The landing place on the mountain, in metres from the launch field. */
export const TOP = new Vector3(50, 40, -160);
export const TOP_RADIUS = 20;
export const FOOT_RADIUS = 60;
/** The landing rail lies across the way in, just past the landing place. */
export const RAIL = { z: TOP.z - 2.5, y: TOP.y + 0.9, half: 7 };
export const ROPE = 9;
export const CEILING = 85;

/** Winds, from the ground up. Below the first one it is calm. */
export const WINDS = [
  { from: 6, blow: [4, 0], color: 0xd2563f },
  { from: 28, blow: [0, -4], color: 0xe0b93c },
  { from: 56, blow: [-4, 0], color: 0x4f8fd0 },
] as const;
/** Metres over which one wind changes into the next, so that nobody is jerked sideways. */
const BLEND = 4;
const CALM_NEAR_RAIL = 20;
const [HEAT_UP, HEAT_DOWN, COOLING] = [1.2, 1.4, 0.35];
const [FASTEST_UP, FASTEST_DOWN, SINK] = [3, 3, 0.35];
/** Metres of soft air above the lowest it can go. */
const CUSHION = 4;
const [EAST_EDGE, WEST_EDGE] = [125, -45];
const PAST_RAIL = 24;
/** South of this a runaway balloon comes back to the field, north of it to the way in. */
const HALFWAY = -70;
const LOOP_SPEED = 6;
/** Metres a second, every second. Low, so that a turn is not felt in the stomach. */
const GENTLE = 1.2;
/** How far round the mountain the loop goes. */
const WIDE = 88;

const clamp = (x: number, low: number, high: number) => Math.max(low, Math.min(high, x));

/** Height of the ground: flat, with one mountain that has a flat top. */
export function groundAt(x: number, z: number) {
  const far = Math.hypot(x - TOP.x, z - TOP.z);
  return TOP.y * clamp((FOOT_RADIUS - far) / (FOOT_RADIUS - TOP_RADIUS), 0, 1);
}

/** Where the balloon is and what the air does to it. Knows nothing of the basket or the player. */
export class Flight {
  at = new Vector3();
  speed = new Vector3();
  mode: 'ground' | 'free' | 'loop' | 'hooked' | 'landed' = 'ground';
  burning = false;
  venting = false;
  loops = 0;
  onLoop?: () => void;
  /** Places the circling current still has to pass. */
  private loop: Vector3[] = [];

  /** 0 is calm, 1 to 3 the wind it is in. */
  get layer() { return WINDS.filter((w) => this.at.y >= w.from).length; }

  update(dt: number) {
    if (this.mode !== 'free' && this.mode !== 'loop') return;
    this.rise(dt);
    if (this.loop.length) this.goRound(dt);
    else this.drift(dt);
  }

  private rise(dt: number) {
    const { speed, at } = this;
    let [wish, pace] = this.burning ? [FASTEST_UP, HEAT_UP] : this.venting ? [-FASTEST_DOWN, HEAT_DOWN] : [-SINK, COOLING];
    // Warm air off the trees and the slopes holds it up, softly, so it cannot crash. Off the field, it lifts itself over the trees.
    const ground = groundAt(at.x, at.z);
    const lowest = ground + 9 - 7 * (ground / TOP.y);
    const room = at.y - lowest;
    if (room < CUSHION && (CUSHION - room) * 1.2 > wish) [wish, pace] = [Math.min(3.6, (CUSHION - room) * 1.2), at.y < 8 ? HEAT_UP : 4];
    wish = Math.min(wish, (CEILING - at.y) * 0.4);
    speed.y += clamp(wish - speed.y, -pace * dt, pace * dt);
    at.y = Math.max(0, at.y + speed.y * dt);
  }

  private drift(dt: number) {
    const { at, speed } = this;
    const wind = new Vector3();
    WINDS.forEach(({ from, blow }, i) => {
      const above = WINDS[i + 1]?.from ?? Infinity;
      const part = clamp((at.y - from) / BLEND + 0.5, 0, 1) * clamp((above - at.y) / BLEND + 0.5, 0, 1);
      wind.x += blow[0] * part;
      wind.z += blow[1] * part;
    });
    const north = clamp(-wind.z / 4, 0, 1);
    const [sideways, away] = [TOP.x - at.x, at.z - RAIL.z];
    // The mountain draws the north wind in a little, and stands in its way close by.
    if (away > 0 && away < 90) wind.x += clamp(sideways * 0.08, -1.3, 1.3) * north;
    const near = Math.hypot(sideways, away);
    wind.multiplyScalar(clamp(0.3 + (0.7 * (near - 8)) / CALM_NEAR_RAIL, 0.3, 1));
    speed.x += clamp(wind.x - speed.x, -dt, dt);
    speed.z += clamp(wind.z - speed.z, -dt, dt);
    at.x += speed.x * dt;
    at.z += speed.z * dt;
    if (at.x > EAST_EDGE || at.x < WEST_EDGE || at.z < RAIL.z - PAST_RAIL) this.startLoop();
  }

  /** The circling current: a wide, slow bend back to a place from where it can be tried again. */
  private startLoop() {
    const { x, z } = this.at;
    if (z < HALFWAY) {
      const side = TOP.x + (x < TOP.x - 30 ? -WIDE : WIDE);
      const back = new Vector3(TOP.x, 0, TOP.z + 70);
      this.loop = [new Vector3(side, 0, back.z), back];
      if (z < TOP.z + 30) this.loop.unshift(new Vector3(side, 0, TOP.z));
    } else this.loop = [new Vector3(clamp(x, WEST_EDGE + 15, EAST_EDGE - 15), 0, 15), new Vector3(TOP.x - 35, 0, -15)];
    this.mode = 'loop';
    this.loops++;
    this.onLoop?.();
  }

  private goRound(dt: number) {
    const { at, speed } = this;
    const way = this.loop[0].clone().sub(at).setY(0);
    const last = this.loop.length === 1;
    const far = way.length();
    way.setLength(last ? clamp(far / 4, 2, LOOP_SPEED) : LOOP_SPEED);
    const change = way.sub(speed).setY(0).clampLength(0, GENTLE * dt);
    speed.x += change.x;
    speed.z += change.z;
    at.x += speed.x * dt;
    at.z += speed.z * dt;
    if (far > (last ? 6 : 22)) return;
    this.loop.shift();
    if (last) this.mode = 'free';
  }
}
