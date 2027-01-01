import { Bone, Euler, Group, LatheGeometry, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Skeleton, SkinnedMesh, SRGBColorSpace, TextureLoader, Vector2, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import model from '../art/hand.glb?url';
import skinPicture from '../art/hand.webp?url';

/** How far a hand is closed, each from 0 (open) to 1 (a fist). */
export interface Pose { thumb: number; index: number; fingers: number; }

const SLEEVE = 0x39424a;
/** [Radius, metres from the wrist toward the elbow]. */
const CUFF: [number, number][] = [[0.03, 0.02], [0.037, -0.004], [0.041, 0], [0.042, 0.03], [0.044, 0.1], [0.048, 0.18], [0, 0.185]];
const QUICK = 18;
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
/** Degrees that the joints of a finger bend in a fist, from the knuckle on. */
const FIST = [78, 98, 62];
/** Bent this much when the hand is relaxed. A flat hand looks like a glove on a stick. */
const LOOSE = [12, 16, 10];
/** The hand as it holds a controller: the handle runs through the fist, and the knuckles look forward and a little down. */
const LIFT = 0.42;
const DEGREE = Math.PI / 180;
/** How far the fingers are bent when the tips of the thumb and the index finger meet, and where that is in the left hand's fist. */
export const PINCH: Pose = { thumb: 0.8, index: 0.65, fingers: 0.5 };
const TIPS = new Vector3(0.045, 0.019, -0.016).applyQuaternion(new Quaternion().setFromEuler(new Euler(Math.PI / 4 + LIFT, 0, 0)).invert());
/** A handle lies slantwise in the palm by at most this much, and the wrist bends by at most that much. */
const SLANT = 28 * DEGREE;
const WRIST = 42 * DEGREE;

interface Joint { bone: Bone; /** From the joint before it. */ from: Matrix4; }
type Finger = Joint[];

/** The left hand; the right one is its mirror image. Loaded once, in the background. */
export const handsReady = Promise.all([new GLTFLoader().loadAsync(model), new TextureLoader().loadAsync(skinPicture)]).then(([{ scene }, picture]) => {
  picture.flipY = false;
  picture.colorSpace = SRGBColorSpace;
  picture.anisotropy = 4;
  let mesh!: SkinnedMesh;
  scene.traverse((o) => { if (o instanceof SkinnedMesh) mesh = o; });
  return { mesh, picture };
}).catch((problem) => { console.warn('No hands', problem); return null; });

/**
 * What a hand looks like. It hangs in the `hold` of a hand, bends its fingers with the buttons, and closes around what it
 * holds. The model has the 25 joints of WebXR hands: -z runs toward the fingertip, y is the back of the hand.
 */
export class HandLook extends Group {
  readonly skin = new MeshLambertMaterial();
  private pose: Pose = { thumb: 0, index: 0, fingers: 0 };
  private fingers: Finger[] = [];
  private thumb: Finger = [];
  /** Turns the hand from holding a controller to holding a thing, and moves it there. */
  private around = new Quaternion();
  private shift = new Vector3();
  private elbow = new Quaternion();
  private arm = new Group();
  private bent = '';

  constructor(readonly side: 'left' | 'right') {
    super();
    void handsReady.then((made) => made && this.dress(made.mesh, made.picture));
  }

  private dress(source: SkinnedMesh, picture: MeshLambertMaterial['map']) {
    this.skin.map = picture;
    const bones = source.skeleton.bones.map((b) => new Bone().copy(b, false));
    const mesh = new SkinnedMesh(source.geometry, this.skin);
    mesh.name = 'player_hand';
    mesh.frustumCulled = false; // its size is measured with straight fingers
    const holder = new Group();
    holder.add(mesh, ...bones);
    holder.updateMatrixWorld(true);
    mesh.bind(new Skeleton(bones, source.skeleton.boneInverses));
    const joint = (name: string) => bones.find((b) => b.name === name)!;
    const chain = (names: string[]) => names.map((name, i): Joint => ({
      bone: joint(name), from: i ? joint(names[i - 1]).matrixWorld.clone().invert().multiply(joint(name).matrixWorld) : joint(name).matrixWorld.clone(),
    }));
    this.fingers = FINGERS.map((f) => chain(['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((part) => `${f}-finger-${part}`)));
    this.thumb = chain(['thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip']);
    const wrist = joint('wrist');
    // From the model to the hold: the middle of the fist is where the controller is, and the thumb is up and in front.
    const knuckle = joint('middle-finger-phalanx-proximal');
    const middle = new Vector3(0, -0.026, 0.012).applyMatrix4(knuckle.matrixWorld);
    const undo = new Quaternion().setFromRotationMatrix(wrist.matrixWorld).invert();
    holder.quaternion.copy(undo);
    holder.position.copy(middle).applyQuaternion(undo).negate();
    const inGrip = new Group();
    inGrip.add(holder);
    inGrip.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(-1, 0, 0), new Vector3(0, 1, 0)));
    const mirror = new Group();
    mirror.scale.x = this.side === 'left' ? 1 : -1;
    mirror.add(inGrip);
    this.add(mirror);
    // The sleeve of Wally's jacket, over the end of the wrist. It is not a part of the hand, so that the wrist can bend.
    this.updateMatrixWorld(true);
    const back = this.matrixWorld.clone().invert().multiply(wrist.matrixWorld);
    const sleeve = new Mesh(new LatheGeometry(CUFF.map((p) => new Vector2(...p)), 14), new MeshLambertMaterial({ color: SLEEVE }));
    sleeve.scale.z = 0.8;
    this.arm.position.setFromMatrixPosition(back);
    sleeve.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(0, 0, 1).transformDirection(back));
    this.arm.add(sleeve);
    this.add(this.arm);
    this.bent = '';
  }

  /** The end of the index finger, in the world. */
  fingertip(): Vector3 | null {
    const end = this.fingers[0]?.at(-1);
    return end ? end.bone.getWorldPosition(new Vector3()) : null;
  }

  /** Finger pads follow the same joints as the drawn hand, including when it curls. */
  contactPoints() {
    this.updateWorldMatrix(true, true);
    const points: { at: Vector3; radius: number }[] = [];
    for (const finger of [...this.fingers, this.thumb]) {
      for (let i = 1; i < finger.length; i++) {
        const at = new Vector3().setFromMatrixPosition(finger[i].bone.matrixWorld);
        const before = new Vector3().setFromMatrixPosition(finger[i - 1].bone.matrixWorld);
        const radius = i === 1 ? 0.012 : 0.009;
        if (i > 1 || finger === this.thumb) points.push({ at: before.lerp(at, 0.5), radius });
        points.push({ at, radius });
      }
    }
    return points;
  }

  /** Where the tips of the thumb and the index finger meet, measured in the hold. `rest` is how the controller lies in it. */
  static pinchPoint(side: 'left' | 'right', rest: Quaternion) {
    const at = TIPS.clone().applyQuaternion(rest.clone().multiply(new Quaternion().setFromEuler(new Euler(LIFT, 0, 0))));
    return side === 'left' ? at : at.setX(-at.x);
  }

  /** The thing it closes around, as a line through its middle: `at` and `along` are measured in the hold. */
  wrap(line: { at: Vector3; along: Vector3 } | null, rest: Quaternion, aligned = false) {
    const natural = rest.clone().multiply(new Quaternion().setFromEuler(new Euler(LIFT, 0, 0)));
    if (!line) {
      this.around.copy(natural);
      this.shift.set(0, 0, 0);
      this.elbow.identity();
      return;
    }
    const tube = new Vector3(0, 0, -1).applyQuaternion(natural);
    const along = line.along.clone().multiplyScalar(tube.dot(line.along) < 0 ? -1 : 1);
    const turn = new Quaternion().rotateTowards(new Quaternion().setFromUnitVectors(tube, along), Math.max(0, tube.angleTo(along) - (aligned ? 0 : SLANT)));
    this.around.copy(turn).multiply(natural);
    this.shift.copy(line.at);
    this.elbow.identity().rotateTowards(this.around.clone().invert().multiply(natural), WRIST);
  }

  update(dt: number, wish: Pose, onShaft = false) {
    const part = 1 - Math.exp(-QUICK * dt);
    this.quaternion.slerp(this.around, part);
    if (onShaft) this.position.copy(this.shift);
    else this.position.lerp(this.shift, part);
    this.arm.quaternion.slerp(this.elbow, part);
    for (const key of ['thumb', 'index', 'fingers'] as const) this.pose[key] += (wish[key] - this.pose[key]) * part;
    if (!this.fingers.length) return;
    const { thumb, index, fingers } = this.pose;
    const now = [thumb, index, fingers].map((n) => n.toFixed(2)).join();
    if (now === this.bent) return;
    this.bent = now;
    this.fingers.forEach((finger, i) => {
      // The little finger closes a little ahead of the others.
      const closed = i ? Math.min(1, fingers * (1 + 0.05 * i)) : index;
      this.bend(finger, FIST.map((most, k) => LOOSE[k] * (0.7 + 0.2 * i) * (1 - closed) + most * closed), (1 - closed) * [-3, 0, 2, 5][i]);
    });
    this.bend([this.thumb[0], ...this.thumb.slice(1)], [8 + 30 * thumb, 5 + 50 * thumb], 0, thumb);
  }

  private bend(finger: Finger, degrees: number[], spread: number, across = 0) {
    const at = new Matrix4();
    const turn = new Matrix4();
    finger.forEach(({ bone, from }, i) => {
      at.multiply(from);
      if (i === 0 && across) at.multiply(turn.makeRotationFromEuler(new Euler(-10 * DEGREE * across, -28 * DEGREE * across, 0)));
      if (i > 0 && degrees[i - 1]) at.multiply(turn.makeRotationFromEuler(new Euler(-degrees[i - 1] * DEGREE, i === 1 ? spread * DEGREE : 0, 0)));
      at.decompose(bone.position, bone.quaternion, bone.scale);
    });
  }
}
