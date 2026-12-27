import { InstancedMesh, Mesh, NormalBlending, Ray, SkinnedMesh, Sphere, Vector3, type Material, type Object3D } from 'three';
import { distanceTo } from './chunks';
import type { Game } from './game';

/** Larger drawings than this are not looked at one triangle at a time; they have simple solid shapes of their own. */
const MOST_CORNERS = 9000;
const FRESH = 60;

/**
 * How far one can see before something is in the way, solid or not. The unseen walls at the end of an area do not count. What the player holds does not count. Words that hang in
 * the air ask this, because words behind the thing they are drawn over make people cross-eyed.
 */
export class Clearance {
  private things: Mesh[] = [];
  private age = 0;
  private seenIn: unknown = null;
  private ray = new Ray();
  private ball = new Sphere();

  constructor(private game: Game) {}

  ahead(from: Vector3, way: Vector3, most: number): number {
    const { area, player } = this.game;
    if (this.seenIn !== area || ++this.age > FRESH) this.look();
    const solid = area.physics.clearDistance(from, way, most, true);
    this.ray.set(from, way);
    const held = player.held.map((p) => p.mesh);
    const inHand = (o: Object3D | null): boolean => !!o && (held.includes(o) || inHand(o.parent));
    let free = solid;
    for (const thing of this.things) {
      const { geometry } = thing;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      if (!this.ray.intersectsSphere(this.ball.copy(geometry.boundingSphere!).applyMatrix4(thing.matrixWorld)) || inHand(thing)) continue;
      free = distanceTo(thing, this.ray, free) ?? free;
    }
    return free;
  }

  /** Makes a list of the small things that can be seen now. */
  private look() {
    const { area, player, menu } = this.game;
    this.seenIn = area;
    this.age = 0;
    this.things = [];
    const visit = (o: Object3D) => {
      if (!o.visible || o === player.rig || o === menu) return;
      if (o instanceof Mesh && !(o instanceof InstancedMesh) && !(o instanceof SkinnedMesh)) {
        const { index, attributes } = o.geometry;
        const material = o.material as Material;
        if ((index ?? attributes.position).count < MOST_CORNERS && material.blending === NormalBlending && material.opacity > 0.3) this.things.push(o);
      }
      o.children.forEach(visit);
    };
    visit(area.scene);
  }
}
