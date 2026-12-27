import { BoxGeometry, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3, type ColorRepresentation } from 'three';
import type { Area } from './area';

/** No more than this many are in the air or on the ground at a time; the oldest are used again. */
const MOST = 24;
const [GRAVITY, SECONDS, SHRINKS] = [9.81, 6, 0.6];

/**
 * Bits of wood or stone that fly off. They are only seen, not solid: each flies in an arc, lies down where it lands and is gone
 * after a few seconds. All of them together are one draw, so any number of blows costs the same.
 */
export class Splinters {
  private bits = Array.from({ length: MOST }, () => ({ at: new Vector3(), speed: new Vector3(), turn: new Quaternion(), axis: new Vector3(0, 1, 0), spin: 0, size: new Vector3(), floor: 0, left: 0 }));
  private mesh: InstancedMesh;
  private next = 0;
  private busy = true;

  constructor(area: Area, color: ColorRepresentation = 0xc9a97c) {
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial({ color }), MOST);
    // Drawn from the start, though too small to see, so that the first blow does not have to wait for it to be prepared.
    this.mesh.frustumCulled = false;
    area.scene.add(this.mesh);
    area.onUpdate((dt) => this.update(dt));
  }

  /** `floor` is the height at which they come to lie. */
  fly(from: Vector3, count: number, way: Vector3, floor: number, seconds = SECONDS) {
    const some = () => Math.random() - 0.5;
    for (let i = 0; i < count; i++) {
      const bit = this.bits[this.next = (this.next + 1) % MOST];
      bit.at.copy(from).add(new Vector3(some(), some(), some()).multiplyScalar(0.08));
      bit.speed.set(some() * 2.6, 1 + Math.random() * 1.8, some() * 2.6).add(way);
      bit.axis.set(some(), some(), some()).normalize();
      bit.turn.setFromAxisAngle(bit.axis, Math.random() * 6);
      bit.spin = 8 + Math.random() * 16;
      bit.size.set(0.008 + Math.random() * 0.012, 0.006, 0.04 + Math.random() * 0.08);
      bit.floor = floor + 0.006;
      bit.left = seconds;
    }
    this.busy = true;
  }

  private update(dt: number) {
    if (!this.busy) return;
    this.busy = false;
    const [place, step, size] = [new Matrix4(), new Quaternion(), new Vector3()];
    this.bits.forEach((bit, i) => {
      bit.left = Math.max(0, bit.left - dt);
      if (bit.left) this.busy = true;
      if (bit.spin) {
        bit.speed.y -= GRAVITY * dt;
        bit.at.addScaledVector(bit.speed, dt);
        bit.turn.premultiply(step.setFromAxisAngle(bit.axis, bit.spin * dt));
        if (bit.at.y < bit.floor && bit.speed.y < 0) {
          bit.at.y = bit.floor;
          bit.spin = 0;
          bit.turn.setFromAxisAngle(bit.axis.set(0, 1, 0), Math.random() * 6);
        }
      }
      size.copy(bit.size).multiplyScalar(Math.max(1e-5, Math.min(1, bit.left / SHRINKS)));
      this.mesh.setMatrixAt(i, place.compose(bit.at, bit.turn, size));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
