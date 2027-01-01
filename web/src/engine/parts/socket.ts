import { BoxGeometry, type BufferGeometry, Group, Mesh, MeshBasicMaterial, Quaternion, TorusGeometry, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { Effect } from '../sound';
import type { Prop } from '../physics';
import { turnOf } from '../shapes';

const PULL_OUT = 0.06;
const REACH = 0.16;
/** How thick the lines of an outline are. */
const BAR = 0.012;

export interface SocketOptions {
  name: string;
  at: V3;
  /** Degrees about x, y and z that a fitted object is turned by. */
  turn?: V3;
  parent?: Object3D;
  /** Tag of the objects that fit. */
  accepts: string;
  /** Metres from the socket at which a held object snaps in. */
  reach?: number;
  /** Width and depth of what goes there: then its outline is the mark, and not a ring. */
  outline?: [number, number];
  /** Starts with this object in it. */
  holds?: Prop;
  /** The object cannot be pulled out. */
  locked?: boolean;
  sound?: { effect: Effect; pitch: number; volume: number };
  onFill?(prop: Prop): void;
  onEmpty?(prop: Prop): void;
  /** Someone let go of the wrong thing here. */
  onWrong?(prop: Prop): void;
  /** Someone pulled at the object while it was locked. */
  onLocked?(): void;
}

/** A place where an object clicks in: a spark plug hole, a key hole, a totem stand. */
export class Socket {
  prop: Prop | null = null;
  /** For parts that work on what sits in the socket, such as `Screw`. */
  onSeat?: (prop: Prop) => void;
  place = new Group();
  private marker: Mesh<BufferGeometry, MeshBasicMaterial> = new Mesh(new TorusGeometry(0.05, 0.006, 8, 24), new MeshBasicMaterial({ color: 0xffd27a }));
  private refused: Prop | null = null;
  private reach: number;
  private isLocked: boolean;

  constructor(private area: Area, readonly options: SocketOptions) {
    this.place.position.set(...options.at);
    this.place.quaternion.copy(turnOf(options.turn));
    (options.parent ?? area.scene).add(this.place);
    this.place.add(this.marker);
    this.marker.rotation.x = Math.PI / 2;
    if (options.outline) this.frame(options.outline);
    this.reach = options.reach ?? REACH;
    this.isLocked = options.locked ?? false;
    area.sockets.push(this);
    area.register(options.name, this);
    area.onUpdate(() => this.update());
    if (options.holds) this.insert(options.holds, true);
  }

  /** A bar along each side, in place of the ring. */
  private frame([wide, deep]: [number, number]) {
    const { material } = this.marker;
    this.marker.geometry = new BoxGeometry(wide + BAR, BAR, BAR / 2).translate(0, deep / 2, 0);
    for (const [w, d, x, y] of [[wide + BAR, BAR, 0, -deep / 2], [BAR, deep, -wide / 2, 0], [BAR, deep, wide / 2, 0]]) this.marker.add(new Mesh(new BoxGeometry(w, d, BAR / 2).translate(x, y, 0), material));
  }

  get locked() { return this.isLocked; }
  set locked(locked: boolean) {
    this.isLocked = locked;
    if (this.prop) this.prop.stuck = locked ? Infinity : PULL_OUT;
  }

  fits(prop: Prop) { return !this.prop && prop.tag === this.options.accepts; }

  position() { return this.place.getWorldPosition(new Vector3()); }

  /** Clicks an object in, wherever it is now. */
  insert(prop: Prop, silently = false) {
    const hand = this.area.physics.handOf(prop);
    this.area.game.player.letGo(prop);
    this.area.physics.takeAway(prop);
    this.prop = prop;
    this.area.physics.moveTo(prop, this.position(), this.place.getWorldQuaternion(new Quaternion()));
    this.area.physics.fix(prop, this.isLocked ? Infinity : PULL_OUT);
    prop.onRefuse = () => this.options.onLocked?.();
    this.area.game.recorder?.propEvent('fitted', hand, prop);
    prop.onFree = () => {
      this.area.game.recorder?.propEvent('unfitted', this.area.physics.handOf(prop), prop);
      this.prop = null;
      this.refused = prop; // it must be taken away before it can snap back in
      prop.onFree = prop.onRefuse = undefined;
      if (!this.options.sound) this.area.sound.play('click', prop.mesh);
      this.options.onEmpty?.(prop);
    };
    if (silently) return;
    const { effect, pitch, volume } = this.options.sound ?? { effect: 'click' as const, pitch: 1, volume: 1 };
    this.area.sound.play(effect, prop.mesh, pitch, volume);
    this.onSeat?.(prop);
    this.options.onFill?.(prop);
    // Keep hold of it, so that the same movement can start to screw it in.
    if (hand && prop.worked) this.area.game.player.swapGrip(hand, prop.worked);
  }

  /** With several places side by side, it goes in the closest. */
  private nearestFor(prop: Prop) {
    const far = (socket: Socket) => socket.position().distanceTo(prop.mesh.position);
    return this.area.sockets.every((s) => s === this || !s.fits(prop) || far(s) >= far(this));
  }

  private update() {
    const at = this.position();
    let wanted = false;
    if (this.prop) {
      // Follows along when the socket is on something that moves.
      const turn = this.place.getWorldQuaternion(new Quaternion());
      if (this.prop.mesh.position.distanceTo(at) > 1e-3 || this.prop.mesh.quaternion.angleTo(turn) > 1e-3) this.area.physics.moveTo(this.prop, at, turn);
    } else {
      if (this.refused && this.refused.mesh.position.distanceTo(at) > this.reach * 1.3) this.refused = null;
      for (const prop of this.area.physics.props) {
        if (prop.held && this.fits(prop)) wanted = true;
        if (prop === this.refused || prop.stuck || prop.mesh.position.distanceTo(at) > this.reach) continue;
        if (this.fits(prop)) {
          if (this.nearestFor(prop)) return this.insert(prop);
          continue;
        }
        if (!prop.held && !prop.heavy) {
          this.refused = prop;
          this.options.onWrong?.(prop);
        }
      }
    }
    this.marker.visible = wanted;
    if (wanted) this.marker.material.color.setHex(0xffd27a).multiplyScalar(0.75 + 0.25 * Math.sin(this.area.time * 5));
  }
}
