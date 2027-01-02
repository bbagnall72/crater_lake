import { BufferAttribute, InstancedMesh, Mesh, NormalBlending, Ray, SkinnedMesh, Sphere, Vector3, type BufferGeometry, type Material, type Object3D } from 'three';
import { distanceTo } from './chunks';
import type { Game } from './game';

/** Larger drawings than this are not looked at one triangle at a time; they have simple solid shapes of their own. */
const MOST_CORNERS = 9000;
const FRESH = 60;

function sphereOf(geometry: BufferGeometry): Sphere {
  if (geometry.boundingSphere) return geometry.boundingSphere;
  const position = geometry.attributes.position;
  if (position instanceof BufferAttribute && position.array instanceof Float32Array &&
      position.itemSize === 3 && !position.normalized && position.count && !geometry.morphAttributes.position?.length) {
    // Same box centre and farthest vertex as three.js, without repeated attribute and vector calls.
    const points = position.array;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < points.length; i += 3) {
      minX = Math.min(minX, points[i]); maxX = Math.max(maxX, points[i]);
      minY = Math.min(minY, points[i + 1]); maxY = Math.max(maxY, points[i + 1]);
      minZ = Math.min(minZ, points[i + 2]); maxZ = Math.max(maxZ, points[i + 2]);
    }
    const x = (minX + maxX) * 0.5, y = (minY + maxY) * 0.5, z = (minZ + maxZ) * 0.5;
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      let radiusSquared = 0;
      for (let i = 0; i < points.length; i += 3) {
        const dx = x - points[i], dy = y - points[i + 1], dz = z - points[i + 2];
        radiusSquared = Math.max(radiusSquared, dx * dx + dy * dy + dz * dz);
      }
      return geometry.boundingSphere = new Sphere(new Vector3(x, y, z), Math.sqrt(radiusSquared));
    }
  }
  geometry.computeBoundingSphere();
  return geometry.boundingSphere!;
}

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
  private toCenter = new Vector3();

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
      const ball = this.ball.copy(sphereOf(thing.geometry)).applyMatrix4(thing.matrixWorld);
      if (!this.ray.intersectsSphere(ball)) continue;
      // The ray ends at the nearest obstruction. Drawings beyond it cannot move the caption.
      if (this.toCenter.subVectors(ball.center, from).dot(way) - ball.radius > free + 1e-6 || inHand(thing)) continue;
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
