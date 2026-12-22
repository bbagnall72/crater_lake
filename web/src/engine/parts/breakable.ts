import { Quaternion, Vector3, type Mesh } from 'three';
import type { Collider } from '@dimforge/rapier3d-compat';
import type { Area, SolidLook } from '../area';
import { STONE } from '../physics';

const PIECES_LEFT_SECONDS = 12;

export interface BreakableOptions {
  name: string;
  /** What it looks like while whole. Only boxes. */
  look: SolidLook & { box: [number, number, number] };
  /** Weight times speed needed to break it. A 1 kg object thrown hard gives about 6; a 300 kg boulder rolling at 3 m/s gives 900. */
  strength: number;
  /** Pieces across, up and deep. Keep the total under 16. */
  pieces?: [number, number, number];
  onBreak?(): void;
}

/** A wall, crate or window that bursts into pieces when something hits it hard enough. */
export class Breakable {
  broken = false;
  private mesh: Mesh;
  private collider: Collider;

  constructor(private area: Area, private options: BreakableOptions) {
    this.mesh = area.decor(options.look);
    this.collider = area.makeSolid(this.mesh, options.look);
    area.physics.onTouch(this.collider, ({ push }) => { if (push >= options.strength) this.break(); });
    area.register(options.name, this);
  }

  break() {
    if (this.broken) return;
    this.broken = true;
    this.area.physics.removeCollider(this.collider);
    this.mesh.visible = false;
    this.area.sound.play('crash', this.mesh);
    const { box, color } = this.options.look;
    const count = this.options.pieces ?? [3, 3, 1];
    const size = box.map((length, i) => length / count[i]) as [number, number, number];
    const turn = this.mesh.getWorldQuaternion(new Quaternion());
    for (let i = 0; i < count[0] * count[1] * count[2]; i++) {
      const step = [i % count[0], Math.floor(i / count[0]) % count[1], Math.floor(i / count[0] / count[1])];
      const at = this.mesh.localToWorld(new Vector3(...step.map((s, axis) => (s + 0.5) * size[axis] - box[axis] / 2)));
      const piece = this.area.prop({ box: size.map((s) => s * 0.92) as [number, number, number], at: at.toArray(), color, material: STONE });
      piece.heavy = Math.max(...size) > 0.35;
      this.area.physics.moveTo(piece, at, turn);
      void this.area.wait(PIECES_LEFT_SECONDS + i * 0.1).then(() => { if (!piece.held) this.area.remove(piece); });
    }
    this.options.onBreak?.();
  }
}
