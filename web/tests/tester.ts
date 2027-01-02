import { MathUtils, Group, Quaternion, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../src/engine/area';
import type { Game } from '../src/engine/game';
import type { Selectable } from '../src/engine/hands';
import type { Mechanism } from '../src/engine/parts/mechanism';
import type { Chop, Crank, Hinge, Latch, Pry, Screw, Socket, Tie, ToolSpot } from '../src/engine/parts';
import type { Prop } from '../src/engine/physics';
import type { AreaId, StoryFlag } from '../src/story';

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
  /** Area crossings that are part of the current playthrough. */
  readonly through = new Set<AreaId>();

  constructor(readonly game: Game, private frame = (dt: number) => game.update(dt)) {
    const go = game.go.bind(game);
    game.go = (id, keepPlace, from) => {
      if (id === game.area.id || this.through.has(id)) return go(id, keepPlace, from);
      this.leftFor = id;
      return Promise.resolve();
    };
  }

  get area(): Area { return this.game.area; }

  /** Lets time pass. Spoken lines are skipped quickly. */
  async run(seconds: number, until: () => boolean = () => false) {
    const { port1, port2 } = new MessageChannel();
    let tick: () => void;
    port1.onmessage = () => tick();
    try {
      for (let i = 0; i < seconds / FRAME; i++) {
        if (until()) return;
        if (i % 20 === 19) this.game.dialogue.skip();
        this.frame(FRAME);
        await new Promise<void>((done) => { tick = done; port2.postMessage(0); });
      }
    } finally {
      port1.close();
      port2.close();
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

  /** Holds the walking stick where the headset is facing, until the next stick input. */
  async stick(x: number, y: number, seconds: number) {
    for (let i = 0; i < seconds / FRAME; i++) {
      this.game.player.walk(x, y, FRAME);
      await this.run(FRAME / 2);
    }
  }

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

  /** Pulls the flap of a tailgate, swings it out with the same hand, and lets go: it has to come down by itself. */
  async lower(name: string, gateName: string) {
    const [latch, gate] = [this.area.find<Latch>(name), this.area.find<Hinge>(gateName)];
    this.reachable(name, latch.part);
    if (!gate.locked) throw new Error(`${gateName} is not shut`);
    this.area.scene.add(this.hand);
    this.hand.position.copy(latch.part.getWorldPosition(new Vector3()));
    const out = new Vector3(0, 0, 1).transformDirection(gate.part.matrixWorld);
    const grip = latch.grab(this.hand);
    const step = async (way: Vector3, metres: number) => {
      this.hand.position.addScaledVector(way, metres);
      grip.update(FRAME);
      await this.run(FRAME / 2);
    };
    for (let i = 0; i < 25; i++) await step(out, 0.002);
    if (latch.value < 0.8) throw new Error(`${name} only moved to ${latch.value.toFixed(2)}`);
    for (let i = 0; i < 40 && gate.value < 0.3; i++) await step(out, 0.012);
    if (gate.value < 0.2) throw new Error(`${gateName} is at ${gate.value.toFixed(2)} after the pull`);
    grip.release();
    await this.until(`${gateName} comes down`, () => gate.value > 0.99, 3);
  }

  /** Opens a door from the inside with one hand: pulls its handle, and pushes the door without letting go. A locked door stays shut. */
  async pullOpen(name: string, doorName: string) {
    const [latch, door] = [this.area.find<Latch>(name), this.area.find<Hinge>(doorName)];
    this.reachable(name, latch.part);
    const place = latch.part.localToWorld(new Vector3(0, 0, 0.11));
    const inward = new Vector3(Math.sign(door.part.worldToLocal(place.clone()).x), 0, 0).transformDirection(door.part.matrixWorld);
    this.hand.position.copy(place);
    this.area.scene.add(this.hand);
    if (door.distance(place) < Infinity) throw new Error(`${doorName} can be opened from the inside without its handle`);
    if (latch.distance(place) > 0.03) throw new Error(`${name} is not where its handle is`);
    const grip = latch.grab(this.hand);
    const step = async (metres: number) => {
      this.hand.position.addScaledVector(inward, metres);
      grip.update(FRAME);
      await this.run(FRAME / 2);
    };
    for (let i = 0; i < 25; i++) await step(0.0025);
    if (latch.value < 0.8) throw new Error(`${name} only moved to ${latch.value.toFixed(2)}`);
    if (door.value > 0.02) throw new Error(`${doorName} moved before it was pushed`);
    for (let i = 0; i < 60 && door.value < 0.6; i++) await step(-0.012);
    if (door.locked ? door.value > 0 : door.value < 0.4) throw new Error(`${doorName} is at ${door.value.toFixed(2)} after the push`);
    grip.release();
    await this.until(`${name} springs back`, () => latch.value < 0.05, 3);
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
    const tip = prop.tip ? prop.mesh.localToWorld(prop.tip.clone()).sub(this.hand.position) : new Vector3();
    const goal = place.position().sub(tip);
    await this.over(goal);
    await this.reach(goal, () => place.done);
    for (let i = 0; i < 60 && place.motion !== 'hold' && !place.done; i++) {
      // Back and forth for rubbing, away and back for striking.
      const away = place.motion === 'rub' ? new Vector3(0, 0, i % 2 ? 0.05 : -0.05) : new Vector3(0, i % 2 ? 0 : 0.35, 0);
      await this.reach(goal.clone().add(away), () => place.done, 2.5);
    }
    if (place.motion === 'hold') await this.run(place.amount + 5, () => place.done);
    this.drop(prop);
    this.game.player.give(prop);
    await this.run(0.1);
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

  /**
   * Loosens a screw all the way: strokes with the tool while it is stiff, then twists with the fingers. Without a tool it
   * goes by hand from the start. Afterwards what was screwed in can be taken.
   */
  async unscrew(name: string, tool?: string) { await this.workThread(name, 1, tool); }

  /** Screws something in, with the fingers first and then tight with the tool. */
  async screw(name: string, tool?: string) { await this.workThread(name, -1, tool); }

  private async workThread(name: string, way: 1 | -1, tool?: string) {
    const thread = this.area.find<Screw>(name);
    this.reachable(name, thread.head);
    const done = () => (way > 0 ? thread.out : thread.tight);
    const axis = thread.axis();
    const fingers = async (enough: () => boolean) => {
      for (let i = 0; i < 80 && !enough(); i++) {
        const before = thread.in;
        const grip = thread.grab(this.hand, this.game.player);
        for (let turned = 0; turned < 2 && !enough(); turned += 0.09) {
          this.hand.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, way * 0.09));
          grip.update(FRAME);
          await this.run(FRAME / 2);
        }
        grip.release();
        await this.run(0.3, enough);
        if (thread.in === before) return;
      }
    };
    this.hand.position.copy(thread.position());
    this.area.scene.add(this.hand);
    if (way < 0) await fingers(done);
    if (tool && !done()) await this.strokes(thread, way, tool, () => (way > 0 ? !thread.stiff : thread.tight));
    this.hand.position.copy(thread.position());
    if (way > 0) await fingers(done);
    if (!done()) throw new Error(`${name} did not turn ${way > 0 ? 'out' : 'tight'}: ${thread.in.toFixed(2)} turns are in`);
  }

  /** Fits the tool, swings it a third of a turn, pulls it off, and goes back for the next stroke. */
  private async strokes(thread: Screw, way: number, tool: string, done: () => boolean, pry?: Pry) {
    const prop = this.take(tool);
    const rest = pry?.pry.rest;
    const tipAt = () => pry?.tipOf(prop) ?? prop.tip ?? new Vector3();
    const axis = thread.axis();
    const start = new Vector3();
    // Hold it level with the head, clear of the furniture.
    await this.reach(this.hand.position.clone().setY(Math.max(this.hand.position.y, thread.position().y) + 0.25));
    const along = rest ? tipAt().clone().normalize() : new Vector3(0, 1, 0);
    along.applyQuaternion(prop.mesh.quaternion);
    const aim = rest ? new Vector3(...rest).normalize().negate() : axis;
    this.hand.quaternion.premultiply(new Quaternion().setFromUnitVectors(along, aim));
    await this.run(0.3);
    const upright = new Quaternion();
    for (let i = 0; i < 40 && !done(); i++) {
      const tip = prop.mesh.localToWorld(tipAt().clone()).sub(this.hand.position);
      if (!i) {
        start.copy(thread.position()).sub(tip);
        upright.copy(this.hand.quaternion);
        await this.reach(start.clone().addScaledVector(rest ? aim.clone().negate() : axis, 0.2), () => thread.tool === prop); // it may click on along the way
      }
      await this.reach(start, () => thread.tool === prop);
      if (thread.tool !== prop) throw new Error(`${tool} does not fit on ${thread.options.name}: its tip is ${prop.mesh.localToWorld(tipAt().clone()).distanceTo(thread.position()).toFixed(2)} m away, held: ${prop.held}, stroke ${i + 1}, ${thread.in.toFixed(2)} turns in`);
      if (pry) await this.run(0.5);
      const arm = this.hand.position.clone().sub(thread.position());
      const radians = pry ? Math.min(0.05, 1.25 * FRAME / Math.max(0.3, 2 * tipAt().length())) : 0.05;
      for (let turned = 0; turned < 2 && !done(); turned += radians) {
        const step = new Quaternion().setFromAxisAngle(axis, way * radians);
        arm.applyQuaternion(step);
        this.hand.quaternion.premultiply(step);
        this.hand.position.copy(thread.position()).add(arm);
        await this.run(FRAME / 2);
      }
      await this.reach(this.hand.position.clone().addScaledVector(axis, 0.2));
      this.hand.quaternion.copy(upright);
      await this.reach(start.clone().addScaledVector(axis, 0.2));
    }
    this.drop(prop);
    this.game.player.give(prop);
    await this.run(0.1);
  }

  /** Swings an axe at something, from above and in front of it, until the blow lands. */
  async chop(tool: string, spot: string) {
    const place = this.area.find<Chop>(spot);
    const target = place.options.target();
    if (!target) throw new Error(`There is nothing to chop at ${spot}`);
    this.reachable(spot, target.mesh);
    const prop = this.take(tool);
    const at = place.position();
    const back = this.game.player.head().sub(at).setY(0).normalize();
    await this.reach(this.hand.position.clone().setY(at.y + 0.9), undefined, 1);
    // The head points away from the player, and the edge down.
    const wish = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), back);
    this.hand.quaternion.copy(wish.multiply(prop.mesh.quaternion.clone().invert()));
    await this.run(0.3);
    const tip = () => prop.mesh.localToWorld(prop.tip!.clone()).sub(this.hand.position);
    const landed = () => place.options.target() !== target;
    for (let i = 0; i < 4 && !landed(); i++) {
      const start = at.clone().sub(tip()).addScaledVector(back, 0.35);
      await this.reach(start.clone().setY(start.y + 0.5));
      await this.reach(at.clone().sub(tip()), landed, 4);
    }
    this.drop(prop);
    if (!landed()) throw new Error(`${tool} did not split ${spot}: its tip is ${prop.mesh.localToWorld(prop.tip!.clone()).distanceTo(at).toFixed(2)} m away`);
    this.game.player.give(prop);
    await this.run(0.2);
  }

  /** Fits a bar and pushes its other end until the thing gives way. */
  async pry(tool: string, spot: string) {
    const place = this.area.find<Pry>(spot);
    this.reachable(spot, place.head);
    await this.strokes(place, 1, tool, () => place.done, place);
    if (!place.done) throw new Error(`${tool} did not move ${spot}`);
  }

  /** Brings the back end of a pole near a place for it. It has to go in, too. */
  async backEnd(tool: string, spot: string) {
    const place = this.area.find<Pry>(spot);
    this.reachable(spot, place.head);
    const prop = this.take(tool);
    // The pole itself remembers which end was used last.
    const back = new Vector3(0, 0, prop.tip!.length());
    const rest = new Vector3(...place.pry.rest!).normalize();
    // Up first, turned so that its back end points at the place, and then in along itself.
    await this.reach(this.hand.position.clone().setY(1.9));
    this.hand.quaternion.premultiply(new Quaternion().setFromUnitVectors(back.clone().normalize().negate().applyQuaternion(prop.mesh.quaternion), rest));
    await this.run(0.5);
    const end = prop.mesh.localToWorld(back.clone()).sub(this.hand.position);
    const goal = place.position().sub(end);
    await this.reach(goal.clone().addScaledVector(rest, 0.6));
    await this.reach(goal, () => place.tool === prop);
    if (place.tool !== prop) throw new Error(`The back end of ${tool} does not go in at ${spot}, held: ${prop.held}`);
    this.drop(prop);
    await this.run(0.5);
  }

  /** Turns a crank by going round and round, until it reaches the given value, and then holds it there for `hold` seconds. It may be in something that drives. */
  async crank(name: string, value = 1, hold = 0) {
    const crank = this.area.find<Crank>(name);
    this.reachable(name, crank.part);
    if (crank.locked) throw new Error(`${name} is locked`);
    const axis = crank.line();
    const centre = () => crank.part.getWorldPosition(new Vector3());
    const arm = new Vector3(0.3, 0.5, 0.7).projectOnPlane(axis).setLength(0.15);
    this.hand.position.copy(centre()).add(arm);
    this.area.scene.add(this.hand);
    const grip = crank.grab(this.hand);
    for (let i = 0; i < 6000 && Math.abs(crank.value - value) > 1e-3; i++) {
      this.hand.position.copy(centre()).add(arm.applyAxisAngle(axis, MathUtils.clamp((value - crank.value) * crank.turns * 2 * Math.PI, -0.06, 0.06)));
      grip.update(FRAME);
      await this.run(FRAME / 2);
    }
    for (let left = hold; left > 0; left -= FRAME) {
      this.hand.position.copy(centre()).add(arm);
      grip.update(FRAME);
      await this.run(FRAME / 2);
    }
    grip.release();
    if (Math.abs(crank.value - value) > 1e-3) throw new Error(`${name} did not turn: it is at ${crank.value.toFixed(2)}`);
  }

  /** Winds a rope end round a post until it is tied. */
  async tie(rope: string, post: string) {
    const place = this.area.find<Tie>(post);
    const prop = this.take(rope);
    this.reachable(post, prop.mesh);
    await this.over(place.position().add(new Vector3(0, 0, 0.25)));
    await this.reach(place.position().add(new Vector3(0, 0, 0.25)));
    await this.round(place, () => !!place.rope);
    this.drop(prop);
    if (place.rope !== prop) throw new Error(`${rope} was not tied to ${post}`);
  }

  /** Unwinds the rope that is tied to a post. */
  async untie(post: string) {
    const place = this.area.find<Tie>(post);
    this.reachable(post, place.rope!.mesh);
    this.area.scene.add(this.hand);
    this.hand.position.copy(place.position()).add(new Vector3(0, 0, 0.25));
    const grip = place.grab(this.hand);
    await this.round(place, () => !place.rope, () => grip.update(FRAME));
    grip.release();
    if (place.rope) throw new Error(`${post} did not come undone`);
  }

  private async round(place: Tie, done: () => boolean, each = () => {}) {
    const centre = place.position();
    for (let angle = 0; angle < 60 && !done(); angle += 0.06) {
      this.hand.position.set(centre.x + Math.sin(angle) * 0.25, centre.y, centre.z + Math.cos(angle) * 0.25);
      each();
      await this.run(FRAME / 2);
    }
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
  async reach(to: Vector3, done: () => boolean = () => false, speed = 1.5) {
    while (this.hand.position.distanceTo(to) > 0.005 && !done()) {
      this.hand.position.add(to.clone().sub(this.hand.position).clampLength(0, speed * FRAME));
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
