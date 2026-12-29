import { Bone, BoxGeometry, Group, MathUtils, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import cast from '../../cast.json';
import type { Area, V3 } from '../area';
import { PersonLook, type Pose } from './personLook';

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
  /** Somebody who is drawn by the area itself, on bones of its own. `head` is the bone of the head, which looks round and nods. */
  drawn?: (head: Bone, body: Group) => Figure;
  /** What the arms do. Most people let them hang. */
  pose?: Pose;
  /** What happens when the player chooses to talk. Can be async. While it runs they cannot be spoken to again. */
  onTalk?(): void | Promise<void>;
}

/** What moves a person: breathing, walking, speaking. */
export type Figure = Pick<PersonLook, 'update'>;

/** Never drawn, but it can be pointed at. */
const UNSEEN = new MeshBasicMaterial({ visible: false });

/** A person who stands, walks, talks and looks at the player. What they look like is in personLook.ts. */
export class Character {
  group = new Group();
  readonly mover;
  /** Voices come from here. */
  head: Object3D;
  onTalk?: CharacterOptions['onTalk'];
  dormant = false;
  private body = new Group();
  private look: Figure;
  private talking = false;
  private path: { to: Vector3; speed: number; done: () => void } | null = null;
  private facing: number;
  private time = 0;

  constructor(private area: Area, private options: CharacterOptions) {
    const { name, height } = cast[options.who];
    this.onTalk = options.onTalk;
    this.facing = MathUtils.degToRad(options.turn ?? 0);
    this.group.position.set(...options.at);
    this.group.rotation.y = this.facing;
    area.scene.add(this.group);
    this.mover = area.mover(this.group);
    this.group.add(this.body);
    const legs = height * 0.45;
    const chest = height * 0.38;
    const head = new Bone();
    this.head = head;
    this.look = options.drawn?.(head, this.body) ?? new PersonLook(options.who, head, this.body, options.pose);
    // Pointing at a drawing with thousands of corners takes too long, so there are plain boxes to point at.
    const target = (parent: Object3D, size: V3, y: number) => {
      const box = new Mesh(new BoxGeometry(...size), UNSEEN);
      box.position.y = y;
      parent.add(box);
      return box;
    };
    target(this.body, [0.34, legs, 0.26], legs / 2);
    area.makeSolid(target(this.body, [0.42, chest, 0.24], legs + chest / 2), { box: [0.42, chest, 0.24] });
    target(head, [0.2, 0.27, 0.24], 0);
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
      this.look.update(dt, this.area.time, { walking: 0, speaking: false, dormant: true });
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
    // Everybody goes by the same clock, so that some can do things in exact step.
    this.look.update(dt, this.area.time, { walking: this.path?.speed ?? 0, speaking, dormant: false });
  }
}
