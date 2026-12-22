import { Box3, Group, Vector3, type Object3D } from 'three';
import type { Area, V3 } from '../area';
import type { Prop } from '../physics';

const PLAYER_WEIGHT = 75;
const DEPTH = 0.03;

export interface PadOptions {
  name: string;
  at: V3;
  /** Width and depth in metres. */
  size?: [number, number];
  parent?: Object3D;
  /** Kilograms needed. */
  weight?: number;
  /** Only objects with this tag count. Without it anything does. */
  accepts?: string;
  /** The player's own weight counts too. Off by default, so that a puzzle cannot be solved by standing on it. */
  player?: boolean;
  onPress?(props: Prop[]): void;
  onRelease?(): void;
}

/** A plate in the floor that sinks under weight. For ordered puzzles, look at `props` of several pads in `onPress`. */
export class Pad {
  pressed = false;
  /** What lies on it now, whether it counts or not. */
  props: Prop[] = [];
  private plate = new Group();
  private space: Box3;

  constructor(private area: Area, private options: PadOptions) {
    const [width, depth] = options.size ?? [0.5, 0.5];
    this.plate.position.set(...options.at);
    (options.parent ?? area.scene).add(this.plate);
    area.mover(this.plate);
    area.solid({ parent: this.plate, box: [width, 0.06, depth], at: [0, 0.03, 0], color: 0xc9a25a });
    area.decor({ parent: this.plate, box: [width + 0.1, 0.02, depth + 0.1], at: [0, 0.005, 0], color: 0x4d4a44 });
    this.space = new Box3(new Vector3(-width / 2, 0, -depth / 2), new Vector3(width / 2, 0.45, depth / 2));
    area.register(options.name, this);
    area.onUpdate((dt) => this.update(dt));
  }

  private update(dt: number) {
    const inside = (at: Vector3) => this.space.containsPoint(this.plate.worldToLocal(at.clone()));
    this.props = this.area.physics.props.filter((p) => !p.held && inside(p.mesh.position));
    const counting = this.props.filter((p) => !this.options.accepts || p.tag === this.options.accepts);
    let weight = counting.reduce((sum, p) => sum + p.body.mass(), 0);
    if (this.options.player && inside(this.area.game.player.feet().add(new Vector3(0, 0.1, 0)))) weight += PLAYER_WEIGHT;
    const pressed = weight >= (this.options.weight ?? 0.05);
    const low = this.options.at[1] - (pressed ? DEPTH : 0);
    this.plate.position.y += Math.max(-0.2 * dt, Math.min(0.2 * dt, low - this.plate.position.y));
    if (pressed === this.pressed) return;
    this.pressed = pressed;
    this.area.sound.play('thud', this.plate);
    if (pressed) this.options.onPress?.(counting);
    else this.options.onRelease?.();
  }
}
