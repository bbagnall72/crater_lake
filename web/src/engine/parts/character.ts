import { Group, MathUtils, Vector3 } from 'three';
import cast from '../../cast.json';
import type { Area, V3 } from '../area';

export type Who = keyof typeof cast;

const NOTICE = 3.5;
const TALK_RANGE = 3;

export interface CharacterOptions {
  /** Someone from src/cast.json, which sets the name, colour, height and voice. */
  who: Who;
  /** Id in this area. Defaults to `who`. Needed when one kind of person appears twice. */
  name?: string;
  at: V3;
  /** Degrees. At 0 they look south (+z). */
  turn?: number;
  /** Turns the head and body toward the player when close. On by default. */
  notices?: boolean;
  /** What happens when the player chooses to talk. Can be async. While it runs they cannot be spoken to again. */
  onTalk?(): void | Promise<void>;
}

/** A stand-in person made of simple shapes. */
export class Character {
  group = new Group();
  /** Voices come from here. */
  head = new Group();
  onTalk?: CharacterOptions['onTalk'];
  dormant = false;
  private body = new Group();
  private talking = false;
  private path: { to: Vector3; speed: number; done: () => void } | null = null;
  private facing: number;
  private height: number;
  private time = 0;

  constructor(private area: Area, private options: CharacterOptions) {
    const { name, color, height } = cast[options.who];
    this.height = height;
    this.onTalk = options.onTalk;
    this.facing = MathUtils.degToRad(options.turn ?? 0);
    this.group.position.set(...options.at);
    this.group.rotation.y = this.facing;
    area.scene.add(this.group);
    area.mover(this.group);
    this.group.add(this.body);
    const legs = height * 0.45;
    const chest = height * 0.38;
    for (const x of [-0.1, 0.1]) area.decor({ parent: this.body, box: [0.14, legs, 0.16], at: [x, legs / 2, 0], color: 0x4a4f57 });
    area.solid({ parent: this.body, box: [0.42, chest, 0.24], at: [0, legs + chest / 2, 0], color });
    for (const x of [-0.27, 0.27]) area.decor({ parent: this.body, box: [0.1, chest, 0.12], at: [x, legs + chest / 2 - 0.02, 0], color });
    this.head.position.y = legs + chest + height * 0.09;
    this.body.add(this.head);
    area.decor({ parent: this.head, ball: 0.13, at: [0, 0, 0], color: 0xe3c4a0 });
    area.decor({ parent: this.head, box: [0.04, 0.05, 0.06], at: [0, -0.01, 0.13], color: 0xd3ad86 });
    for (const x of [-0.045, 0.045]) area.decor({ parent: this.head, ball: 0.018, at: [x, 0.03, 0.12], color: 0x1c1c1c });
    const id = options.name ?? options.who;
    area.register(id, this);
    area.selectable({
      name: `${id}.talk`, object: this.group, label: `Talk to ${name}`, range: TALK_RANGE,
      enabled: () => !!this.onTalk && !this.talking && !this.dormant, action: () => void this.talk(),
    });
    area.characters.push(this);
    area.onUpdate((dt) => this.update(dt));
  }

  get who() { return this.options.who; }

  async talk() {
    if (this.talking || !this.onTalk) return;
    this.talking = true;
    await this.onTalk();
    this.talking = false;
  }

  /** Walks in a straight line. Resolves on arrival. A new walk replaces the old one. */
  walkTo(x: number, z: number, speed = 1.1): Promise<void> {
    return new Promise((done) => { this.path = { to: new Vector3(x, this.group.position.y, z), speed, done }; });
  }

  /** Walks round these points for ever. */
  async patrol(points: [number, number][], speed = 1.1) {
    for (let i = 0; !this.dormant; i++) await this.walkTo(...points[i % points.length], speed);
  }

  stop() { this.path = null; }

  /** Switches the character off, as the androids are at the end. */
  shutDown() {
    this.dormant = true;
    this.path = null;
  }

  private update(dt: number) {
    this.time += dt;
    const at = this.group.position;
    if (this.dormant) {
      this.head.rotation.x = Math.min(0.9, this.head.rotation.x + dt * 0.6);
      this.body.rotation.x = Math.min(0.18, this.body.rotation.x + dt * 0.12);
      return;
    }
    const toPlayer = this.area.game.player.head().sub(at);
    if (this.path) {
      const way = this.path.to.clone().sub(at);
      const step = this.path.speed * dt;
      if (way.length() <= step) {
        at.copy(this.path.to);
        const { done } = this.path;
        this.path = null;
        done();
      } else {
        at.addScaledVector(way.normalize(), step);
        this.facing = Math.atan2(way.x, way.z);
      }
    } else if (this.options.notices !== false && Math.hypot(toPlayer.x, toPlayer.z) < NOTICE) this.facing = Math.atan2(toPlayer.x, toPlayer.z);
    const left = MathUtils.euclideanModulo(this.facing - this.group.rotation.y + Math.PI, Math.PI * 2) - Math.PI;
    this.group.rotation.y += MathUtils.clamp(left, -3 * dt, 3 * dt);
    const speaking = this.area.game.dialogue.speaker === this;
    this.head.rotation.x = speaking ? Math.sin(this.time * 11) * 0.06 : 0;
    this.body.position.y = this.path ? Math.abs(Math.sin(this.time * 6)) * 0.03 : 0;
    this.head.position.x = Math.sin(this.time * 0.8 + this.height * 9) * 0.004;
  }
}
