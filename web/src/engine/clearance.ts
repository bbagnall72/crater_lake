import { InstancedMesh, Mesh, NormalBlending, Raycaster, SkinnedMesh, Vector3, type Material, type Object3D } from 'three';
import type { Game } from './game';

/** Larger drawings than this are not looked at one triangle at a time; they have simple solid shapes of their own. */
const MOST_CORNERS = 9000;
const FRESH = 60;

/**
 * How far one can see before something is in the way, solid or not. The unseen walls at the end of an area do not count. What the player holds does not count. Words that hang in
 * the air ask this, because words behind the thing they are drawn over make people cross-eyed.
 */
export class Clearance {
  private things: Object3D[] = [];
  private age = 0;
  private seenIn: unknown = null;
  private ray = new Raycaster();

  constructor(private game: Game) {}

  ahead(from: Vector3, way: Vector3, most: number): number {
    const { area, player } = this.game;
    if (this.seenIn !== area || ++this.age > FRESH) this.look();
    const solid = area.physics.clearDistance(from, way, most, true);
    this.ray.set(from, way);
    this.ray.far = solid;
    const held = player.held.map((p) => p.mesh);
    const inHand = (o: Object3D | null): boolean => !!o && (held.includes(o) || inHand(o.parent));
    return this.ray.intersectObjects(this.things, false).find((hit) => !inHand(hit.object))?.distance ?? solid;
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
