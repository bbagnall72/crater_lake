import { Box3, Object3D, Vector3 } from 'three';
import type { Area, V3 } from '../area';
import type { Prop } from '../physics';

export interface ZoneOptions {
  name: string;
  /** Middle of the space. */
  at: V3;
  size: V3;
  parent?: Object3D;
  /** Also notices loose objects. */
  props?: boolean;
  /** Works only the first time. */
  once?: boolean;
  onEnter?(who: 'player' | Prop): void;
  onLeave?(who: 'player' | Prop): void;
}

/** An invisible space that notices the player, or objects, going in and out. */
export class Zone {
  inside = new Set<'player' | Prop>();
  private space: Box3;
  private place = new Object3D();
  private used = false;

  constructor(private area: Area, private options: ZoneOptions) {
    this.space = new Box3().setFromCenterAndSize(new Vector3(), new Vector3(...options.size));
    this.place.position.set(...options.at);
    (options.parent ?? area.scene).add(this.place);
    area.register(options.name, this);
    area.onUpdate(() => this.update());
  }

  private update() {
    const { player } = this.area.game;
    const feet = player.feet();
    this.track('player', this.has(feet.clone().setY(feet.y + 0.2)) || this.has(player.head()));
    if (!this.options.props) return;
    for (const prop of this.area.physics.props) this.track(prop, this.has(prop.mesh.position));
  }

  private has(at: Vector3) { return this.space.containsPoint(this.place.worldToLocal(at.clone())); }

  private track(who: 'player' | Prop, isIn: boolean) {
    if (isIn === this.inside.has(who)) return;
    if (isIn) this.inside.add(who);
    else this.inside.delete(who);
    if (isIn && this.options.once && this.used) return;
    if (isIn) this.used = true;
    if (isIn) this.options.onEnter?.(who);
    else this.options.onLeave?.(who);
  }
}
