import { MathUtils, Vector3, type Object3D } from 'three';
import type { Game } from './game';
import { itemName } from './items';
import type { Prop } from './physics';

const OPENING = new Vector3(0, 0.1, -0.12);
const STOW_REACH = 0.3;

/**
 * The player's bag. In VR: hold the left trigger to open it, move the left stick to change what pokes out, take it with the
 * right hand, or let go of something above it to put it in.
 */
export class Sack {
  open = false;
  private index = 0;
  private shown: Prop | null = null;
  private hand: Object3D | null = null;
  private moved = false;

  constructor(private game: Game) {}

  private get items() { return this.game.progress.sack; }

  hold(open: boolean, hand: Object3D) {
    this.hand = hand;
    if (open === this.open) return;
    this.open = open;
    if (open) this.show();
    else this.hide();
  }

  stick(x: number) {
    if (Math.abs(x) < 0.4) this.moved = false;
    if (Math.abs(x) < 0.7 || this.moved || !this.items.length) return;
    this.moved = true;
    this.index += Math.sign(x);
    this.show();
  }

  /** Called when the player lets go of something: near the open sack it goes in. */
  offer(prop: Prop, hand: Object3D) {
    if (!this.open || !this.hand || hand === this.hand) return;
    if (hand.getWorldPosition(new Vector3()).distanceTo(this.hand.getWorldPosition(new Vector3())) < STOW_REACH) this.stow(prop);
  }

  stow(prop: Prop): boolean {
    if (!prop.item) {
      this.game.toast('That does not go in the sack');
      return false;
    }
    this.game.progress.putInSack(prop.item);
    this.index = this.items.length - 1; // what went in last comes out first
    this.game.area.remove(prop);
    this.game.sound.play('thud');
    this.game.toast(`${itemName(prop.item)} is in the sack`);
    if (this.open) this.show();
    return true;
  }

  /** Normal screen, E: puts away what is held, or takes something out. */
  toggle(held: Prop | null) {
    if (held) this.stow(held);
    else this.takeOut();
  }

  /** Normal screen, Q: swaps what is held for the next item. */
  next(held: Prop | null) {
    if (held && !this.stow(held)) return;
    this.index = 0; // things go in at the end, so taking the first one works through them all
    this.takeOut();
  }

  /** Forgets what pokes out, when the area changes. */
  clear() {
    this.shown = null;
    this.open = false;
  }

  update() {
    if (!this.shown || !this.hand) return;
    if (this.shown.held) {
      this.game.area.physics.free(this.shown);
      this.game.progress.takeFromSack(this.shown.item!);
      this.shown = null;
      return;
    }
    this.game.area.physics.moveTo(this.shown, this.hand.localToWorld(OPENING.clone()), this.hand.parent!.quaternion);
  }

  private takeOut() {
    if (!this.items.length) return this.game.toast('The sack is empty');
    const id = this.items[MathUtils.euclideanModulo(this.index, this.items.length)];
    this.game.progress.takeFromSack(id);
    const prop = this.game.area.spawnItem(id, this.game.player.head());
    this.game.player.give(prop);
    this.game.toast(itemName(id));
  }

  private show() {
    this.hide();
    if (!this.items.length) return this.game.toast('The sack is empty');
    const id = this.items[MathUtils.euclideanModulo(this.index, this.items.length)];
    this.shown = this.game.area.spawnItem(id, this.hand!.localToWorld(OPENING.clone()));
    this.game.area.physics.fix(this.shown, 0.02);
    this.game.toast(itemName(id));
  }

  private hide() {
    if (this.shown) this.game.area.remove(this.shown);
    this.shown = null;
  }
}
