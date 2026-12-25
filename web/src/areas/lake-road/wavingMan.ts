import { Bone, BufferGeometry, DoubleSide, Euler, Float32BufferAttribute, type Group, Matrix4, Mesh, type MeshBasicMaterial, Quaternion, Skeleton, SkinnedMesh, Sphere, Uint16BufferAttribute, Vector3 } from 'three';
import type { Figure } from '../../engine/parts/character';
import type { V3 } from '../../engine/shapes';
import data from './art/waving_man.json';

/**
 * The man by the lake, made from docs/art_reference/02.waving man.orthographic.jpeg by tools/art/waving_man.py: sheets that
 * go round each part of him, in the pose of the picture. Here he gets bones, and with them he waves, breathes and speaks.
 */
interface Part { across: number; place: number[]; points: number[] }
const parts = data as Record<string, Part>;
/** The points are in tenths of a millimetre. */
const FINE = 1 / 10000;

const BONES = ['ground', 'trunk', 'chest', 'head', 'jaw', 'armR', 'foreR', 'handR', 'armL', 'foreL', 'handL', 'bag'] as const;
type BoneName = (typeof BONES)[number];
/** Where each one turns, as he stands in the picture. The right arm is at -x. */
const JOINTS: Record<BoneName, [V3, BoneName | null]> = {
  ground: [[0, 0, 0], null], trunk: [[0, 0.93, 0], 'ground'], chest: [[0, 1.2, 0], 'trunk'], head: [[0, 1.53, 0.01], 'chest'], jaw: [[0, 1.6, 0.03], 'head'],
  armR: [[-0.166, 1.405, -0.027], 'chest'], foreR: [[-0.334, 1.216, -0.016], 'armR'], handR: [[-0.523, 1.007, 0.039], 'foreR'],
  armL: [[0.166, 1.405, -0.027], 'chest'], foreL: [[0.334, 1.216, -0.016], 'armL'], handL: [[0.523, 1.007, 0.039], 'foreL'],
  bag: [[0.18, 1.0, -0.1], 'trunk'],
};
const at = (name: BoneName) => new Vector3(...JOINTS[name][0]);
const ease = (from: number, to: number, x: number) => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

/** Which two bones a point follows, and how much the second. */
type Hold = [BoneName, BoneName, number];
function hold(name: string, p: Vector3): Hold {
  const side = p.x < 0 ? 'R' : 'L';
  if (name.startsWith('arm')) {
    const [shoulder, elbow, wrist] = [at(`arm${side}`), at(`fore${side}`), at(`hand${side}`)];
    const way = wrist.clone().sub(shoulder).normalize();
    const along = p.clone().sub(shoulder).dot(way);
    const bend = elbow.sub(shoulder).dot(way);
    if (along < bend - 0.07) return ['chest', `arm${side}`, ease(-0.05, 0.045, along)];
    return [`arm${side}`, `fore${side}`, ease(bend - 0.06, bend + 0.06, along)];
  }
  if (name === 'head') return ['head', 'jaw', ease(1.585, 1.555, p.y) * ease(0.02, 0.09, p.z)];
  if (name === 'crown' || name.endsWith('brim')) return ['head', 'head', 0];
  if (name === 'torso') {
    const shoulder = ease(0.13, 0.2, Math.abs(p.x)) * ease(1.22, 1.38, p.y) * 0.55;
    if (shoulder > 0.02) return ['chest', `arm${side}`, shoulder];
    return ['trunk', 'chest', ease(1.02, 1.25, p.y)];
  }
  if (name === 'basket') return ['bag', 'bag', 0];
  if (name === 'hips') return ['ground', 'trunk', ease(0.8, 0.98, p.y)];
  if (/^(palm|finger|thumb)/.test(name)) return [`hand${side}`, `hand${side}`, 0];
  return ['ground', 'ground', 0];
}

/** Joins the sheets into one mesh. */
function build(names: string[]): BufferGeometry {
  const [positions, uvs, indices, bones, weights]: number[][] = [[], [], [], [], []];
  for (const name of names) {
    const { across, place: [left, top, wide, high], points } = parts[name];
    const first = positions.length / 3;
    const rows = points.length / 3 / across;
    for (let i = 0; i < rows; i++) for (let k = 0; k < across; k++) {
      const n = (i * across + k) * 3;
      const p = new Vector3(points[n], points[n + 1], points[n + 2]).multiplyScalar(FINE);
      positions.push(p.x, p.y, p.z);
      uvs.push(left + (k / (across - 1)) * wide, top + (i / (rows - 1)) * high);
      const [one, two, part] = hold(name, p);
      bones.push(BONES.indexOf(one), BONES.indexOf(two), 0, 0);
      weights.push(1 - part, part, 0, 0);
      if (!i || !k) continue;
      const [a, b, c, d] = [first + (i - 1) * across + k - 1, first + (i - 1) * across + k, first + i * across + k - 1, first + i * across + k];
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(bones, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** The turn that brings one direction to another, with a second pair of directions that has to fit as well as it can. */
function turnTo(from: [Vector3, Vector3], to: [Vector3, Vector3]) {
  const frame = ([a, n]: [Vector3, Vector3]) => {
    const x = a.clone().normalize();
    const z = new Vector3().crossVectors(x, n).normalize();
    return new Matrix4().makeBasis(x, new Vector3().crossVectors(z, x), z);
  };
  return new Quaternion().setFromRotationMatrix(frame(to).multiply(frame(from).transpose()));
}

/** Turns of one arm for where its two halves point and where the palm looks. */
class Arm {
  private upper: Vector3;
  private lower: Vector3;
  private palm: Vector3;

  constructor(private side: 'R' | 'L', private bones: Record<BoneName, Bone>) {
    const [shoulder, elbow, wrist] = [at(`arm${side}`), at(`fore${side}`), at(`hand${side}`)];
    this.upper = elbow.clone().sub(shoulder).normalize();
    this.lower = wrist.sub(elbow).normalize();
    this.palm = new Vector3(side === 'R' ? 1 : -1, 0, 0);
  }

  point(upper: Vector3, lower: Vector3, palm: Vector3) {
    const { bones, side } = this;
    const shoulder = new Quaternion().setFromUnitVectors(this.upper, upper.normalize());
    const elbow = new Quaternion().setFromUnitVectors(this.lower.clone().applyQuaternion(shoulder), lower.normalize()).multiply(shoulder);
    // The hand hangs down in the picture, so its own line is steeper than that of the arm.
    const hand = turnTo([new Vector3(this.side === 'R' ? -0.41 : 0.41, -0.91, 0), this.palm], [lower, palm]);
    bones[`arm${side}`].quaternion.copy(shoulder);
    bones[`fore${side}`].quaternion.copy(shoulder.clone().invert().multiply(elbow));
    bones[`hand${side}`].quaternion.copy(elbow.clone().invert().multiply(hand));
  }
}

export function wavingMan(head: Bone, body: Group, material: MeshBasicMaterial): Figure {
  const bones = Object.fromEntries(BONES.map((name) => [name, name === 'head' ? head : new Bone()])) as Record<BoneName, Bone>;
  for (const name of BONES) {
    const [place, parent] = JOINTS[name];
    bones[name].position.set(...place);
    if (parent) { bones[name].position.sub(at(parent)); bones[parent].add(bones[name]); }
  }
  const lids = ['lid_right', 'lid_left'];
  material.side = DoubleSide;  // where parts bend apart, the inside of a sleeve is seen and not the air
  const mesh = new SkinnedMesh(build(Object.keys(parts).filter((name) => !lids.includes(name))), material);
  mesh.add(bones.ground);
  body.add(mesh);
  mesh.updateMatrixWorld(true);
  // The bones are measured from him and not from where he stands.
  const inverses = BONES.map((name) => new Matrix4().makeTranslation(at(name).negate()));
  mesh.bind(new Skeleton(BONES.map((name) => bones[name]), inverses), new Matrix4());
  mesh.boundingSphere = new Sphere(new Vector3(0, 1, 0), 1.5);
  const shut = new Mesh(build(lids), material);
  shut.position.copy(at('head').negate());
  shut.geometry.deleteAttribute('skinIndex');
  shut.geometry.deleteAttribute('skinWeight');
  head.add(shut);

  const [waving, resting] = [new Arm('R', bones), new Arm('L', bones)];
  let [talk, blink] = [0, 2];
  return {
    update(dt, time, { speaking }) {
      const [sway, breath] = [Math.sin(time * 0.9), Math.sin(time * 1.7)];
      bones.trunk.rotation.set(0.01 * Math.sin(time * 0.7), 0.02 * sway, 0.012 * sway);
      bones.chest.rotation.set(-0.012 * breath, 0, 0.016 * Math.sin(time * 5.2));
      bones.chest.scale.set(1 + 0.006 * breath, 1, 1 + 0.014 * breath);
      bones.bag.rotation.set(0.02 * Math.sin(time * 1.3), 0, 0.03 * Math.sin(time * 1.8 + 1));
      // The arm that waves is his own: the elbow stays out to the side, and the forearm goes to and fro.
      const wave = Math.sin(time * 5.2);
      const lag = Math.sin(time * 5.2 - 0.7);
      waving.point(
        new Vector3(-0.8, 0.2 + 0.05 * wave, 0.42), new Vector3(-0.1 + 0.42 * wave, 1, 0.16),
        new Vector3(0.12, -0.12, 1),
      );
      bones.handR.quaternion.multiply(new Quaternion().setFromEuler(new Euler(0.22 * lag, 0, 0)));
      resting.point(new Vector3(0.36, -0.92, 0.02 + 0.02 * sway), new Vector3(0.2, -0.93, 0.34), new Vector3(-1, 0, -0.25));
      // The beard goes up and down with what he says.
      talk += ((speaking ? 1 : 0) - talk) * Math.min(1, dt * 12);
      bones.jaw.rotation.x = talk * (0.09 + 0.09 * Math.sin(time * 17) * Math.sin(time * 6.1 + 1));
      head.rotation.y = 0.05 * Math.sin(time * 0.5);
      head.rotation.z = 0.03 * Math.sin(time * 0.8 + 1);
      blink -= dt;
      shut.visible = blink < 0.13;
      if (blink < 0) blink = 2.2 + 2.5 * (0.5 + 0.5 * Math.sin(time * 91));
    },
  };
}
