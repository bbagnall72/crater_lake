import { Box3, Group, Vector3, type Object3D } from 'three';
import type { Game } from './game';
import { itemName } from './items';
import type { Prop } from './physics';
import type { Made } from './progress';
import { Panel } from './text';
import { labelOf, remember } from './things';

const CANVAS = 0x6f6a45;
const STRAP = 0x3f3a28;
const COLUMNS = 4;
const SHOWN = 8;
/** Metres from one thing to the next in the open backpack, and how large each is shown. */
const [WIDE, HIGH, SIZE] = [0.17, 0.2, 0.13];
/** How near a hand has to be to take something out, and how near the backpack to let something fall in. */
const TAKE_REACH = 0.12;
const DROP_REACH = 0.4;
/** Larger loose objects than this do not fit. */
const LARGEST = 0.75;
/** Walking this far from the open backpack closes it. */
const LEFT_BEHIND = 1.2;
/** Seconds before the first explanation is given again. */
const AGAIN = 20;

interface Cell { key: string; holder: Group; label: Panel; }

/**
 * The backpack on Wally's back. In VR: let go of something behind a shoulder and it goes in; close an empty hand there, or
 * press the left trigger, and the backpack hangs open in front, with everything in it to take. On a normal screen: E and Q.
 */
export class Sack {
  open = false;
  private pack: Group | null = null;
  private cells: Cell[] = [];
  private page = 0;
  private moved = false;
  /** Loose objects of this area, or brought along, that are in the backpack now. */
  private inside = new Map<string, Prop>();
  private shown = new Map<string, Object3D>();
  private explained = -Infinity;
  private last: Prop | null = null;

  constructor(private game: Game) {}

  private get keys() { return this.game.progress.sack; }

  // --- In and out ---------------------------------------------------------------------------------------------------

  fits(prop: Prop) {
    if (prop.item) return true;
    if (!prop.made || prop.heavy || prop.tethered || prop.stuck) return false;
    const { x, y, z } = new Box3().setFromObject(prop.mesh).getSize(new Vector3());
    return Math.max(x, y, z) < LARGEST;
  }

  stow(prop: Prop, silently = false, hand?: Object3D): boolean {
    const { progress, area, player } = this.game;
    if (!this.fits(prop)) {
      this.game.toast('That does not fit in the backpack');
      return false;
    }
    const label = labelOf(prop);
    this.game.recorder?.propEvent('backpackIn', hand ?? area.physics.handOf(prop), prop);
    player.letGo(prop);
    if (prop.item) {
      progress.putInSack(prop.item);
      area.remove(prop);
    } else {
      this.inside.set(progress.putLoose(remember(prop)), prop);
      area.physics.shelve(prop);
      prop.mesh.removeFromParent();
    }
    if (silently) return true;
    this.game.sound.play('thud');
    const first = !progress.marked('hint.stowed');
    progress.mark('hint.stowed');
    this.game.toast(!first ? `${label}: in your backpack`
      : player.flat ? `${label}: in your backpack. E takes it out again, Q shows the next thing.`
      : `${label}: in your backpack. To open it, press the left trigger, or grip behind your shoulder.`, first ? 9 : 2.5);
    if (this.open) this.fill();
    this.game.things.save();
    return true;
  }

  /** Takes something out. It has to be given to a hand straight away. */
  private bring(key: string): Prop {
    const { area, player, progress } = this.game;
    let prop = this.inside.get(key);
    // What was shown can be the thing itself, so it leaves the backpack before it goes back into the world.
    this.shown.get(key)?.removeFromParent();
    this.shown.delete(key);
    if (prop) {
      this.inside.delete(key);
      prop.mesh.scale.setScalar(1);
      area.scene.add(prop.mesh);
      area.physics.unshelve(prop);
      area.physics.moveTo(prop, player.head());
    } else prop = area.spawnItem(key, player.head());
    progress.takeFromSack(key);
    return prop;
  }

  /** Normal screen, E: puts away what is held, or takes something out. */
  toggle(held: Prop | null) {
    if (held) this.stow(held);
    else this.takeOut(this.keys.length - 1); // what went in last comes out first
  }

  /** Normal screen, Q: swaps what is held for the next thing. */
  next(held: Prop | null) {
    if (held && !this.stow(held)) return;
    this.takeOut(0); // things go in at the end, so taking the first one works through them all
  }

  private takeOut(index: number) {
    const key = this.keys[index];
    if (!key) return this.game.toast('Your backpack is empty');
    const prop = this.bring(key);
    this.game.player.give(prop);
    this.game.recorder?.propEvent('backpackOut', this.game.area.physics.handOf(prop), prop);
    this.game.toast(labelOf(prop));
  }

  // --- The open backpack in VR --------------------------------------------------------------------------------------

  /** Whether a hand is behind a shoulder, where the backpack is. */
  behind(hand: Object3D): boolean {
    const { x, y, z } = this.game.player.fromHead(hand.getWorldPosition(new Vector3()));
    if (Math.abs(x) > 0.45 || y > 0.2 || y < -0.5) return false;
    return z > 0.05 || (z > -0.04 && y > -0.3 && Math.abs(x) < 0.3);
  }

  /** Opens it in front of the player, or closes it. */
  flip() {
    if (this.open) return this.close();
    const { area, player } = this.game;
    if (player.seat) return; // at the wheel it would hang in front of the windscreen, and a hand is near the shoulder all the time
    this.open = true;
    this.page = 0;
    const head = player.head();
    const ahead = player.camera.getWorldDirection(new Vector3()).setY(0).normalize();
    const clear = area.physics.clearDistance(head.clone().setY(head.y - 0.35), ahead, 0.6);
    const pack = new Group();
    pack.position.copy(head).addScaledVector(ahead, Math.max(0.3, Math.min(0.5, clear - 0.08))).setY(head.y - 0.38);
    pack.rotation.set(-0.5, Math.atan2(-ahead.x, -ahead.z), 0, 'YXZ');
    area.scene.add(pack);
    this.pack = pack;
    this.game.sound.play('creak');
    this.fill();
  }

  close() {
    this.empty();
    this.pack?.traverse((o) => { if (o instanceof Panel) o.dispose(); });
    this.pack?.removeFromParent();
    this.pack = null;
    this.open = false;
  }

  /** Shows the next things, when there are more than fit. */
  stick(x: number) {
    if (Math.abs(x) < 0.4) this.moved = false;
    if (Math.abs(x) < 0.7 || this.moved || this.keys.length <= SHOWN) return;
    this.moved = true;
    this.page = this.page ? 0 : 1;
    this.fill();
  }

  /** The thing in the open backpack that a hand can take. */
  at(hand: Object3D): string | null {
    const at = hand.getWorldPosition(new Vector3());
    let [best, reach]: [string | null, number] = [null, TAKE_REACH];
    for (const { key, holder } of this.cells) {
      const far = holder.getWorldPosition(new Vector3()).distanceTo(at);
      if (far < reach) [best, reach] = [key, far];
    }
    return best;
  }

  /** Takes something out of the open backpack, which closes. */
  take(key: string, hand?: Object3D): Prop {
    const prop = this.bring(key);
    this.game.recorder?.propEvent('backpackOut', hand ?? null, prop);
    this.close();
    return prop;
  }

  /** Whether something that is let go of here goes in the backpack. */
  catches(hand: Object3D) {
    return this.behind(hand) || (!!this.pack && hand.getWorldPosition(new Vector3()).distanceTo(this.pack.position) < DROP_REACH);
  }

  private fill() {
    const pack = this.pack!;
    this.empty();
    pack.clear();
    const keys = this.keys.slice(this.page * SHOWN, (this.page + 1) * SHOWN);
    const rows = Math.max(1, Math.ceil(keys.length / COLUMNS));
    const [width, height] = [COLUMNS * WIDE + 0.06, rows * HIGH + 0.04];
    const { area } = this.game;
    area.decor({ parent: pack, box: [width, height, 0.02], at: [0, 0, -0.05], color: CANVAS });
    area.decor({ parent: pack, box: [width * 0.8, 0.16, 0.12], at: [0, -height / 2 - 0.07, -0.08], color: CANVAS });
    for (const side of [-0.2, 0.2]) area.decor({ parent: pack, box: [0.04, height + 0.18, 0.024], at: [side, -0.08, -0.049], color: STRAP });
    const more = this.keys.length > SHOWN ? '  (left stick: more)' : '';
    const title = new Panel({ width, height: 0.05, paper: '#3f3a28', centred: true, line: 0.03 }, keys.length ? `BACKPACK${more}` : 'BACKPACK: empty. Let go of things here.');
    title.position.set(0, height / 2 + 0.035, -0.03);
    pack.add(title);
    keys.forEach((key, i) => {
      const inRow = Math.min(COLUMNS, keys.length - Math.floor(i / COLUMNS) * COLUMNS);
      const holder = new Group();
      holder.position.set(((i % COLUMNS) - (inRow - 1) / 2) * WIDE, ((rows - 1) / 2 - Math.floor(i / COLUMNS)) * HIGH + 0.02, 0.02);
      const thing = this.look(key);
      holder.add(thing);
      const label = new Panel({ width: WIDE - 0.01, height: 0.035, paper: '#e9e2cc', ink: '#2d2a26', centred: true, line: 0.021 }, this.nameOf(key));
      label.position.set(0, -HIGH / 2 + 0.015, -0.03);
      holder.add(label);
      pack.add(holder);
      this.cells.push({ key, holder, label });
    });
  }

  private empty() {
    for (const { key, label } of this.cells) {
      this.shown.get(key)?.removeFromParent();
      label.dispose();
    }
    this.cells = [];
  }

  private nameOf(key: string) {
    const prop = this.inside.get(key);
    return prop ? labelOf(prop) : itemName(key);
  }

  /** The thing itself, small enough for its place. */
  private look(key: string): Object3D {
    const { area } = this.game;
    let thing = this.shown.get(key);
    const loose = this.inside.get(key);
    if (loose) thing = loose.mesh;
    else if (!thing) {
      const prop = area.spawnItem(key, new Vector3());
      area.physics.removeProp(prop);
      thing = prop.mesh;
    }
    this.shown.set(key, thing);
    thing.removeFromParent();
    thing.scale.setScalar(1);
    thing.position.set(0, 0, 0);
    // Tools lie along z: stood up, their working end is at the top. Flat and tall things are seen from the front.
    thing.rotation.set(0, 0, 0);
    let size = new Box3().setFromObject(thing).getSize(new Vector3());
    if (size.z > Math.max(size.x, size.y)) {
      thing.rotation.set(Math.PI / 2, 0, 0);
      size = new Vector3(size.x, size.z, size.y);
    }
    thing.scale.setScalar(Math.min(1, SIZE / Math.max(size.x, size.y)));
    return thing;
  }

  // --- Every frame, and between areas -------------------------------------------------------------------------------

  update() {
    const { player, progress, area } = this.game;
    if (this.pack && (player.seat || this.pack.position.distanceTo(player.head()) > LEFT_BEHIND)) this.close();
    const item = player.held.find((p) => p.item) ?? null;
    if (item && item !== this.last && !progress.marked('hint.stowed') && area.time - this.explained > AGAIN) {
      this.explained = area.time;
      this.game.toast(player.flat ? `${labelOf(item)}: press E to put it in your backpack.` : `${labelOf(item)}: reach back over your shoulder and let go. It goes in your backpack.`, 9);
    }
    this.last = item;
  }

  /** What to remember about the loose objects in it. */
  loose(): Record<string, Made> {
    return Object.fromEntries([...this.inside].map(([key, prop]) => [key, remember(prop)]));
  }

  /** Makes the loose objects that were brought along, in the new area. */
  unpack() {
    const { area, progress } = this.game;
    for (const key of [...this.keys]) {
      const made = progress.looseIn(key);
      if (!made) continue;
      const prop = area.remake(made);
      area.physics.shelve(prop);
      prop.mesh.removeFromParent();
      this.inside.set(key, prop);
    }
  }

  /** Forgets what belongs to the old area. */
  clear() {
    this.close();
    this.inside.clear();
    this.shown.clear();
    this.explained = -Infinity;
    this.last = null;
  }
}
