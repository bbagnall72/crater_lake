import { Group, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../src/engine/area';
import type { Game } from '../src/engine/game';
import type { Selectable } from '../src/engine/hands';
import type { Mechanism } from '../src/engine/parts/mechanism';
import type { Socket, ToolSpot } from '../src/engine/parts';
import type { Prop } from '../src/engine/physics';
import type { StoryFlag } from '../src/story';

const FRAME = 1 / 72;
const ARM = 2.4;

/** What src/areas/<id>/playthrough.ts exports: every step a player has to take, from arriving to leaving. */
export type Playthrough = (t: Tester) => Promise<void>;

/**
 * Plays an area like a person with one free hand: it walks, carries, chooses and waits. Time is stepped by hand, so a
 * playthrough takes seconds and gives the same result on every machine. Any step that a player could not do throws.
 */
export class Tester {
  /** The area the player left for, whether or not it has been built. */
  leftFor: string | null = null;
  private hand = new Group();

  constructor(readonly game: Game) {
    const go = game.go.bind(game);
    game.go = (id) => {
      if (id !== game.area.id) this.leftFor = id;
      return id === game.area.id ? go(id) : Promise.resolve();
    };
  }

  get area(): Area { return this.game.area; }

  /** Lets time pass. Spoken lines are skipped quickly. */
  async run(seconds: number, until: () => boolean = () => false) {
    for (let i = 0; i < seconds / FRAME; i++) {
      if (until()) return;
      if (i % 20 === 19) this.game.dialogue.skip();
      this.game.update(FRAME);
      await new Promise((done) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = done; port2.postMessage(0); });
    }
  }

  async until(what: string, ready: () => boolean, seconds = 30) {
    await this.run(seconds, ready);
    if (!ready()) throw new Error(`Waited ${seconds} s in vain: ${what}`);
  }

  /** Waits until nobody is speaking. */
  async quiet() {
    await this.run(0.1);
    await this.until('silence', () => !this.game.dialogue.busy, 60);
    await this.run(0.1);
  }

  async flag(flag: StoryFlag, seconds = 30) { await this.until(`flag ${flag}`, () => this.game.progress.has(flag), seconds); }

  /** Walks in a straight line. Fails when something is in the way. */
  async walkTo(x: number, z: number, near = 0.15) {
    const left = () => new Vector3(x, 0, z).sub(this.game.player.feet().setY(0));
    let best = Infinity;
    let stuck = 0;
    while (left().length() > near) {
      const { player } = this.game;
      if (player.locked) await this.until('the end of a cutscene', () => !player.locked, 120);
      player.shift(left().clampLength(0, 2 * FRAME));
      await this.run(FRAME / 2);
      if (left().length() < best - 0.01) [best, stuck] = [left().length(), 0];
      else if (++stuck > 72) {
        const at = player.feet().toArray().map((n) => n.toFixed(2));
        throw new Error(`Could not walk to ${x}, ${z}: stuck at ${at}`);
      }
    }
  }

  /** Chooses something that can be pointed at: a person (`<name>.talk`), a phone, a button. */
  async select(name: string) {
    const thing = this.area.find<Selectable>(name);
    await this.until(`${name} can be chosen`, () => thing.enabled(), 10);
    this.reachable(name, thing.object, thing.range);
    this.game.select(thing);
    await this.run(0.1);
  }

  /** Picks an answer, starting at 0. */
  async choose(answer: number) {
    await this.until('a choice', () => !!this.game.menu, 60);
    this.game.menu!.selectables[answer].action();
    await this.run(0.1);
  }

  /** Opens (1), closes (0) or pulls a door, drawer or lever. */
  async move(name: string, value: number) {
    const part = this.area.find<Mechanism>(name);
    this.reachable(name, part.part);
    if (part.locked) throw new Error(`${name} is locked`);
    if (part.value > 0.5 !== value > 0.5) part.click();
    await this.until(`${name} reaches ${value}`, () => Math.abs(part.value - value) < 0.05, 5);
  }

  /** Takes an object and carries it to a place, through the air, bumping into whatever is in the way. */
  async carry(name: string, ...to: (V3 | Vector3)[]) {
    const prop = this.take(name);
    for (const at of to) await this.reach(at instanceof Vector3 ? at : new Vector3(...at));
    this.drop(prop);
    await this.run(0.5);
  }

  /** Puts an object in a socket. */
  async fill(name: string, socket: string) {
    const place = this.area.find<Socket>(socket);
    if (place.locked) throw new Error(`${socket} is locked`);
    const prop = this.take(name);
    this.reachable(socket, place.place);
    await this.over(place.position());
    await this.reach(place.position(), () => place.prop === prop);
    this.drop(prop);
    await this.run(0.2);
    if (place.prop !== prop) throw new Error(`${name} did not go into ${socket}`);
  }

  /** Holds a tool against a spot until the work is done. Afterwards the player still holds the tool. */
  async work(tool: string, spot: string) {
    const place = this.area.find<ToolSpot>(spot);
    const prop = this.take(tool);
    this.reachable(spot, place.place);
    await this.over(place.position());
    await this.reach(place.position(), () => place.done);
    await this.run(5, () => place.done);
    this.drop(prop);
    this.game.player.give(prop);
    if (!place.done) throw new Error(`${tool} did nothing at ${spot}`);
  }

  /** Takes an object along while walking, until `carry`, `fill` or `work` uses it or `stow` puts it away. */
  async hold(name: string) {
    this.game.player.give(this.free(name));
    await this.run(0.2);
  }

  /** Takes a carried item out of the sack. */
  async unpack(item: string) {
    const { sack, player, progress } = this.game;
    if (!progress.sack.includes(item)) throw new Error(`${item} is not in the sack`);
    for (let i = 0; i <= progress.sack.length + 1 && !player.held.some((p) => p.item === item); i++) sack.next(player.held[0] ?? null);
    if (!player.held.some((p) => p.item === item)) throw new Error(`${item} did not come out of the sack`);
    await this.run(0.2);
  }

  /** Puts a carried item in the sack. */
  async stow(name: string) {
    const prop = this.area.find<Prop>(name);
    this.reachable(name, prop.mesh);
    prop.taken = true;
    if (!this.game.sack.stow(prop)) throw new Error(`${name} does not go in the sack`);
    await this.run(0.1);
  }

  /** Picks an object up without putting it down. Use `drop` afterwards. */
  take(name: string): Prop {
    const prop = this.free(name);
    this.game.player.letGo(prop);
    this.hand.position.copy(prop.mesh.position);
    this.hand.quaternion.identity();
    this.area.scene.add(this.hand);
    this.carrying = this.area.physics.carry(prop, this.hand);
    return prop;
  }

  private free(name: string): Prop {
    const prop = this.area.find<Prop>(name);
    this.reachable(name, prop.mesh);
    if (prop.heavy) throw new Error(`${name} is too heavy to pick up`);
    if (prop.stuck === Infinity) throw new Error(`${name} does not come off yet`);
    return prop;
  }
  private carrying: ReturnType<Area['physics']['carry']> | null = null;

  /** Moves the hand, with what it holds, in a straight line. */
  async reach(to: Vector3, done: () => boolean = () => false) {
    while (this.hand.position.distanceTo(to) > 0.005 && !done()) {
      this.hand.position.add(to.clone().sub(this.hand.position).clampLength(0, 1.5 * FRAME));
      await this.run(FRAME / 2);
    }
    await this.run(0.15, done);
  }

  /** Lifts the hand and brings it above a place, so that it does not drag through the furniture. */
  private async over(place: Vector3) {
    const height = Math.max(this.hand.position.y, place.y) + 0.15;
    await this.reach(this.hand.position.clone().setY(height));
    await this.reach(place.clone().setY(height));
  }

  drop(prop: Prop) {
    if (this.carrying?.prop === prop) this.area.physics.release(this.carrying);
    this.carrying = null;
  }

  private reachable(name: string, object: Object3D, range = ARM) {
    const far = object.getWorldPosition(new Vector3()).distanceTo(this.game.player.head());
    if (far > range + 0.3) throw new Error(`${name} is ${far.toFixed(1)} m away from the player`);
  }
}
