import { settings } from '../../engine/settings';
import {
  Box3, Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, LinearMipmapLinearFilter, Matrix4, Mesh, OrthographicCamera, PlaneGeometry, Quaternion, Scene, SRGBColorSpace, Vector3,
  WebGLRenderTarget, type BufferGeometry, type IUniform, type MeshBasicMaterial,
} from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { barkAt } from '../../nature/bark';
import { change } from '../../engine/shaders';
import { batchCells, tileSurface } from './batches';
import type { GroundReader } from './ground';
import { dice, inland, THINGS, TREES, type TreeKind } from './layout';
import { SUN } from './models/light';
import { PICTURES } from './pictures';

/** Where each kind of leaf is on the picture, four across and two down. Every stem comes in at the middle of the lower edge. */
const LEAVES = { maple: [0, 0], oak: [1, 0], pine: [2, 0], spruce: [3, 0], fern: [0, 1], shrub: [1, 1], grass: [2, 1], dead: [3, 1] } as const;
type Leaf = keyof typeof LEAVES;
const KINDS: TreeKind[] = ['pine', 'spruce', 'birch', 'maple'];
/** Two different trees of each kind, drawn this tall and made larger or smaller for each one that stands there. */
const DRAWN: Record<TreeKind, number> = { pine: 16, spruce: 12.5, birch: 11.5, maple: 10.5 };
const FORMS = 2;
/** Up to so many metres away a tree has branches. Further off it is a picture of itself, always turned to the player. */
const NEAR = 25;
const FAR = 60;
const FADE = 2;
/** The picture of a tree: so many times its height is the picture wide and high. */
const FRAME = [0.56, 1.12];
const CELL = [384, 768];
/** Leaves out what stands behind the player: they can turn this far, in radians, before it is worked out again. */
const TURNED = 0.25;
class View {
  readonly at = new Vector3(1e6, 0, 0);
  private x = 0;
  private z = 0;
  private way = new Vector3();
  private throughMirrors = true;
  constructor(private area: Area, private step: number) {}

  /** True when the player went or turned far enough. */
  changed() {
    const { player } = this.area.game;
    const eye = player.head();
    player.camera.getWorldDirection(this.way);
    const long = Math.hypot(this.way.x, this.way.z);
    const [x, z] = long > 0.2 ? [this.way.x / long, this.way.z / long] : [this.x, this.z];
    const throughMirrors = this.area.time < 3;
    if (throughMirrors === this.throughMirrors && Math.hypot(eye.x - this.at.x, eye.z - this.at.z) < this.step && x * this.x + z * this.z > Math.cos(TURNED)) return false;
    this.at.copy(eye);
    this.throughMirrors = throughMirrors;
    [this.x, this.z] = [x, z];
    return true;
  }

  /** Whether something so wide can be seen. In the first moments everything counts, for the mirrors of the truck. */
  sees(x: number, z: number, wide: number) {
    const [dx, dz] = [x - this.at.x, z - this.at.z];
    const away = Math.hypot(dx, dz);
    if (this.throughMirrors || away < wide * 1.4) return true;
    return (dx * this.x + dz * this.z) / away > 0.24 - wide / away; // a headset sees 55 degrees to each side
  }
}

const [A, B, C] = [new Vector3(), new Vector3(), new Vector3()];

/** One flat picture of leaves that starts at `at` and goes `long` metres along `way`; `lean` turns it about that line. */
function card(b: Builder, leaf: Leaf, at: V3, way: Vector3, lean: number, wide: number, long: number, tint: Color, { sway = 0, foot = 0.6, out = null as Vector3 | null, flip = 1 } = {}) {
  const [column, row] = LEAVES[leaf];
  A.copy(way).normalize();
  B.set(-A.z, 0, A.x);
  if (B.lengthSq() < 1e-4) B.set(1, 0, 0);
  B.normalize().applyAxisAngle(A, lean).multiplyScalar(wide / 2);
  const first = b.corners;
  for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
    C.set(...at).addScaledVector(A, long * t).addScaledVector(B, s);
    b.positions.push(C.x, C.y, C.z);
    b.normals.push(...(out ?? A).toArray());
    b.uvs.push((column + 0.5 + s * flip * 0.492) / 4, (row + 0.994 - t * 0.986) / 2);
    const light = foot + (1 - foot) * t;
    b.colors.push(tint.r * light, tint.g * light, tint.b * light);
    b.gloss.push(sway * t);
  }
  b.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

const LOOKS: Record<TreeKind, { bark: 'pine' | 'oak' | 'birch'; leaf: Leaf; thick: number; from: number; count: number; longest: number; shortest: number; tint: number }> = {
  pine: { bark: 'pine', leaf: 'pine', thick: 0.0145, from: 0.36, count: 40, longest: 3.4, shortest: 1.5, tint: 0xd3e6b4 },
  spruce: { bark: 'pine', leaf: 'spruce', thick: 0.0125, from: 0.07, count: 66, longest: 2.7, shortest: 0.6, tint: 0xc8dcb4 },
  birch: { bark: 'birch', leaf: 'maple', thick: 0.0085, from: 0.34, count: 36, longest: 2.7, shortest: 0.8, tint: 0xeef7a6 },
  maple: { bark: 'oak', leaf: 'maple', thick: 0.015, from: 0.29, count: 46, longest: 4.1, shortest: 1.2, tint: 0xe4f0b0 },
};

/** Draws one tree that stands on 0. */
function drawTree(kind: TreeKind, form: number): { wood: Builder; leaves: Builder } {
  const roll = dice(31 + form * 7 + KINDS.indexOf(kind) * 13);
  const { bark, leaf, thick, from, count, longest, shortest, tint } = LOOKS[kind];
  const tall = DRAWN[kind];
  const [wood, leaves] = [new Builder(), new Builder()];
  const lean = [(roll() - 0.5) * 0.004, (roll() - 0.5) * 0.004];
  const at = (up: number): V3 => { const y = up * tall; return [lean[0] * y * y, y, lean[1] * y * y]; };
  const sides = 8;
  wood.surface(sides, 6, (u, v) => {
    const a = u * Math.PI * 2;
    const up = v ** 1.3;
    const r = thick * tall * (1 - 0.8 * up) * (1 + 0.55 * Math.max(0, 1 - (up * tall) / 0.6) ** 2);
    const [x, y, z] = at(up * 0.97);
    return [x + Math.cos(a) * r, y - 0.12, z - Math.sin(a) * r];
  }, { uvAt: (u, v) => barkAt(bark, u, v ** 1.3 * tall), tintAt: (_, v) => 1.02 - 0.35 * v });
  // The dead stubs under the crown of a pine.
  if (kind === 'pine' || kind === 'birch') for (let i = 0; i < 7; i++) {
    const [a, up] = [roll() * 6.28, from * (0.55 + 0.6 * roll())];
    const [x, y, z] = at(up);
    const long = 0.5 + roll() * 0.9;
    wood.pipe([[x, y, z], [x + Math.cos(a) * long, y + 0.15 + roll() * 0.3, z + Math.sin(a) * long]], 0.016, { sides: 3, color: 0x8d8078, uvAt: undefined, uv: () => barkAt(bark, 0.2, 0.3) } as never);
  }
  const color = new Color();
  for (let i = 0; i < count; i++) {
    const part = (i + roll() * 0.6) / count;
    const up = from + (1 - from) * part;
    // Branches of a pine stand in whorls with air between them; the others are spread evenly.
    const level = kind === 'pine' ? from + (1 - from) * ((Math.floor(part * 9) + 0.25 * roll()) / 9 + 0.03) : up;
    const a = i * 2.39996 + roll() * 0.9;
    const needles = kind === 'pine' || kind === 'spruce';
    const round = kind === 'spruce' ? 1 - part : kind === 'pine' ? Math.sin(Math.PI * (0.3 + 0.66 * part)) : Math.sin(Math.PI * (0.14 + 0.84 * part)) ** 1.3;
    const long = (shortest + (longest - shortest) * round) * (needles ? 0.8 + roll() * 0.4 : 0.62 + roll() * 0.62);
    const pitch = kind === 'spruce' ? -0.3 + part * 0.75 : kind === 'pine' ? 0.02 + part * 0.75 : kind === 'birch' ? 0.35 + part * 0.7 : 0.1 + part * 1.0;
    const way = new Vector3(Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch));
    const out = new Vector3(Math.cos(a), 0.35 + part * 0.9, Math.sin(a)).normalize();
    color.set(tint).multiplyScalar((needles ? 2 : 1.5) * (0.62 + 0.42 * part) * (0.86 + roll() * 0.28));
    for (const turn of needles && kind === 'pine' ? [0.35, -0.75] : kind === 'spruce' ? [(roll() - 0.5) * 1.1] : [0.8, -0.7]) {
      card(leaves, leaf, at(Math.min(0.97, level)), way, turn + (roll() - 0.5) * 0.7, long * (kind === 'pine' ? 0.72 : needles ? 0.85 : 1), long, color, { sway: 0.03 + 0.05 * part, foot: 0.45, out, flip: roll() < 0.5 ? -1 : 1 });
    }
  }
  return { wood, leaves };
}

const LIGHT = `
  vec3 outward = normal;
  #ifdef USE_INSTANCING
    outward = mat3(instanceMatrix) * outward;
  #endif
  vColor.rgb *= 0.74 + 0.5 * max(0.0, dot(normalize(outward), vec3(${new Vector3(...SUN).normalize().toArray().map((n) => n.toFixed(3)).join()})));`;
/** `gloss` is how many metres a corner moves in the wind. Trees that stand apart move apart. */
const SWAY = `
  vec2 stand = position.xz;
  #ifdef USE_INSTANCING
    stand += instanceMatrix[3].xz;
  #endif
  float at = stand.x * 0.35 + stand.y * 0.27;
  float moved = gloss * (0.6 + 1.6 * gust);
  transformed.x += moved * (sin(time * 0.9 + at) * 0.6 + sin(time * 2.3 + at * 3.1) * 0.25);
  transformed.y += moved * sin(time * 1.6 + at * 2.3) * 0.3;`;

/** All trees and everything that grows on the ground. `gust` is how hard the wind blows. */
export function addForest(area: Area, daylight: Daylight, read: GroundReader, time: IUniform<number>, gust: IUniform<number>) {
  const leaves = () => daylight.paint({ map: PICTURES.foliage, alphaTest: 0.42, side: DoubleSide });
  const leafPaint = leaves();
  const barkPaint = daylight.paint({ map: PICTURES.bark });
  change(leafPaint, 'camp leaves', { time, gust }, { head: 'attribute float gloss; uniform float time; uniform float gust;', place: SWAY, after: LIGHT });
  change(barkPaint, 'camp bark', {}, { after: LIGHT });
  addTrees(area, daylight, leafPaint, barkPaint, leaves(), daylight.paint({ map: PICTURES.bark }), time, gust);
  addUndergrowth(area, leafPaint, read);
  addLawn(area, daylight, read, time, gust);
  addWall(area, daylight);
}

const TREE_DITHER = 'varying float treeDistance;';
const TREE_DISTANCE = 'treeDistance = distance(cameraPosition.xz, instanceMatrix[3].xz);';
const TREE_THRESHOLD = 'float threshold = fract(dot(floor(gl_FragCoord.xy), vec2(0.7548777, 0.5698403)));';
const treeFade = (range: number) => `smoothstep(${range - FADE}.0, ${range}.0, treeDistance)`;

function addTrees(area: Area, daylight: Daylight, leafPaint: MeshBasicMaterial, barkPaint: MeshBasicMaterial,
  nearLeaves: MeshBasicMaterial, nearBark: MeshBasicMaterial, time: IUniform<number>, gust: IUniform<number>) {
  const forms = KINDS.flatMap((kind) => Array.from({ length: FORMS }, (_, form) => {
    const { wood, leaves } = drawTree(kind, form);
    return { kind, wood: wood.build(), leaves: leaves.build() };
  }));
  const pictures = takePictures(area, forms, leafPaint, barkPaint);
  const roll = dice(5);
  const stands = TREES.map(([kind, x, z, tall], i) => ({
    form: KINDS.indexOf(kind) * FORMS + (i % FORMS), at: new Vector3(x, 0, z), tall, near: false, away: 0,
    place: new Matrix4().compose(new Vector3(x, 0, z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), roll() * 6.28), new Vector3().setScalar(tall / DRAWN[kind])),
    tint: new Color().setHSL(0.18 + roll() * 0.12, 0.25, 0.86 + roll() * 0.1),
  }));
  for (const { at, tall } of stands) if (at.x > -63 && at.x < 42 && at.z > -41 && at.z < 40) area.block({ cylinder: [Math.max(0.16, tall * 0.014), 3], at: [at.x, 1.5, at.z] });

  const fadeNear = `${TREE_THRESHOLD} if (threshold < ${treeFade(NEAR)}) discard;`;
  change(nearLeaves, 'camp near leaves', { time, gust }, {
    head: 'attribute float gloss; uniform float time; uniform float gust;',
    varying: TREE_DITHER, place: SWAY, after: `${LIGHT} ${TREE_DISTANCE}`, paint: fadeNear,
  });
  change(nearBark, 'camp near bark', {}, { varying: TREE_DITHER, after: `${LIGHT} ${TREE_DISTANCE}`, paint: fadeNear });
  const MOST = 34;
  const drawn = forms.map(({ wood, leaves }) => [wood, leaves].map((geometry, i) => {
    geometry.computeBoundingBox();
    const mesh = new InstancedMesh(geometry, i ? nearLeaves : nearBark, MOST);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.setColorAt(0, new Color());
    mesh.frustumCulled = false;
    mesh.renderOrder = i ? 2 : 1;
    area.scene.add(mesh);
    return mesh;
  }));
  // Middle trees use two crossed cutouts. Beyond the second fade only the facing cutout remains.
  const cards = [true, false].map((middle) => {
    const flat = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const paint = daylight.paint({ map: pictures.texture, alphaTest: 0.4, vertexColors: false, side: DoubleSide });
    const mesh = new InstancedMesh(flat, paint, stands.length);
    const cell = new InstancedBufferAttribute(new Float32Array(stands.length * 2), 2);
    flat.setAttribute('cell', cell);
    change(paint, middle ? 'camp middle trees' : 'camp far trees', {}, {
      head: 'attribute vec2 cell;', varying: TREE_DITHER, after: TREE_DISTANCE,
      place: `
        vec2 toEye = normalize(cameraPosition.xz - instanceMatrix[3].xz);
        ${middle ? 'if (cell.x >= 4.0) toEye = vec2(0.34 * toEye.x - 0.94 * toEye.y, 0.94 * toEye.x + 0.34 * toEye.y) * 0.85;' : ''}
        transformed = vec3(position.x * toEye.y, position.y, -position.x * toEye.x);
        vMapUv = (vec2(mod(cell.x, 4.0), cell.y) + vec2(uv.x, uv.y)) / vec2(4.0, 2.0);`,
      paint: middle
        ? `${TREE_THRESHOLD} if (threshold >= ${treeFade(NEAR)} || threshold < ${treeFade(FAR)}) discard;`
        : `${TREE_THRESHOLD} if (threshold >= ${treeFade(FAR)}) discard;`,
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.setColorAt(0, new Color());
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    area.scene.add(mesh);
    return { mesh, cell };
  });
  const cross = new InstancedMesh(cards[0].mesh.geometry.clone(), cards[0].mesh.material, stands.length);
  const crossCell = new InstancedBufferAttribute(new Float32Array(stands.length * 2), 2);
  cross.geometry.setAttribute('cell', crossCell);
  cross.frustumCulled = false;
  cross.renderOrder = 5;
  cross.setColorAt(0, new Color());
  cross.instanceMatrix.setUsage(DynamicDrawUsage);
  area.scene.add(cross);
  cards.push({ mesh: cross, cell: crossCell });

  const view = new View(area, 1.3);
  const size = new Vector3();
  const placed = new Matrix4();
  const bounds = new Box3();
  const boundsByStand = new Map(stands.map((stand) => [stand, drawn[stand.form].map((mesh, i) =>
    mesh.geometry.boundingBox!.clone().applyMatrix4(stand.place).expandByScalar(i ? 0.4 : 0))]));
  const arrange = (throughRoom: boolean) => {
    const counts = forms.map(() => [0, 0]);
    const totals = [0, 0, 0];
    for (const s of stands) {
      if (throughRoom) {
        const half = s.tall * FRAME[0] / 2 + 1.3;
        bounds.min.set(s.at.x - half, -0.25, s.at.z - half);
        bounds.max.set(s.at.x + half, s.tall * FRAME[1] + 0.3, s.at.z + half);
        if (!area.rooms.seesOutside(bounds)) continue;
      }
      s.near = s.away < NEAR + 1.5 && counts[s.form].every((count) => count < MOST);
      if (s.near) {
        if (!view.sees(s.at.x, s.at.z, 5)) continue;
        for (const [i, mesh] of drawn[s.form].entries()) {
          if (throughRoom && !area.rooms.seesOutside(boundsByStand.get(s)![i])) continue;
          const slot = counts[s.form][i]++;
          mesh.setMatrixAt(slot, s.place);
          mesh.setColorAt(slot, i ? s.tint : WHITE);
        }
        if (s.away < NEAR - FADE - 1.5) continue;
      }
      if (!view.sees(s.at.x, s.at.z, s.tall * FRAME[0] / 2 + 1.3)) continue;
      placed.compose(s.at, NO_TURN, size.set(s.tall * FRAME[0], s.tall * FRAME[1], s.tall * FRAME[0]));
      for (const [i, { mesh, cell }] of cards.entries()) {
        if (i === 1 ? s.away < FAR - FADE - 1.5 : s.away > FAR + 1.5) continue;
        const count = totals[i]++;
        mesh.setMatrixAt(count, placed);
        mesh.setColorAt(count, s.tint);
        cell.setXY(count, s.form % 4 + (i === 2 ? 4 : 0), Math.floor(s.form / 4));
      }
    }
    drawn.forEach((meshes, i) => meshes.forEach((mesh, j) => {
      mesh.count = counts[i][j];
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = true;
    }));
    cards.forEach(({ mesh, cell }, i) => {
      mesh.count = totals[i];
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor!.needsUpdate = cell.needsUpdate = true;
    });
  };
  let changed = true;
  let filtered = false;
  area.onUpdate(() => { changed = view.changed() || changed; });
  // Reuse the open-air lists while walking outside. Indoors the visible trees depend on the stereo portal cones.
  area.rooms.onDraw(cards[1].mesh, () => {
    const throughRoom = area.rooms.lookingThroughPortals;
    if (changed) {
      for (const stand of stands) stand.away = Math.hypot(stand.at.x - view.at.x, stand.at.z - view.at.z);
      stands.sort((a, b) => a.away - b.away);
    }
    if (throughRoom || filtered || changed) arrange(throughRoom);
    filtered = throughRoom;
    changed = false;
  });
}
const WHITE = new Color(1, 1, 1);
const NO_TURN = new Quaternion();

/** Takes a picture of each tree from the side, all on one sheet: four across and two up. */
function takePictures(area: Area, forms: { kind: TreeKind; wood: BufferGeometry; leaves: BufferGeometry }[], leafPaint: MeshBasicMaterial, barkPaint: MeshBasicMaterial) {
  const target = new WebGLRenderTarget(CELL[0] * 4, CELL[1] * 2, { samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, colorSpace: SRGBColorSpace, anisotropy: 4 });
  target.texture.internalFormat = 'SRGB8_ALPHA8';
  const { renderer } = area.game.player;
  const scene = new Scene();
  const [headset, before, alpha] = [renderer.xr.enabled, renderer.getRenderTarget(), renderer.getClearAlpha()];
  const clear = renderer.getClearColor(new Color());
  const clears = renderer.autoClear;
  renderer.xr.enabled = false;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x33401f, 0); // the colour between the leaves, so that no dark or bright edge shows
  renderer.clear();
  renderer.autoClear = false;
  forms.forEach(({ kind, wood, leaves }, i) => {
    const tall = DRAWN[kind];
    const camera = new OrthographicCamera((-FRAME[0] / 2) * tall, (FRAME[0] / 2) * tall, FRAME[1] * tall, 0, 0, 60);
    camera.position.set(0, 0, 30);
    scene.clear();
    scene.add(new Mesh(wood, barkPaint), new Mesh(leaves, leafPaint));
    target.viewport.set((i % 4) * CELL[0], Math.floor(i / 4) * CELL[1], ...(CELL as [number, number]));
    target.scissor.copy(target.viewport);
    target.scissorTest = true;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
  });
  scene.clear();
  renderer.setRenderTarget(before);
  renderer.setClearColor(clear, alpha);
  renderer.autoClear = clears;
  renderer.xr.enabled = headset;
  return target;
}

const PIECE = 18; // metres: what grows on the ground is drawn piece by piece, and only near the player
const SEEN = 46;

/** Ferns, bushes, tall grass and dead wood: thick at the edge of the forest, and round the foot of trees and posts. */
function addUndergrowth(area: Area, paint: MeshBasicMaterial, read: GroundReader) {
  const roll = dice(23);
  const pieces = new Map<string, Builder>();
  const color = new Color();
  const plant = (leaf: Leaf, x: number, z: number, wide: number, high: number, cards: number, tint: number, spread: number) => {
    const key = `${Math.floor(x / PIECE)} ${Math.floor(z / PIECE)}`;
    let piece = pieces.get(key);
    if (!piece) pieces.set(key, piece = new Builder());
    const start = roll() * Math.PI;
    const light = Math.min(1.5, 0.45 + read(x, z).light * 0.95);
    for (let i = 0; i < cards; i++) {
      const a = start + (i / cards) * Math.PI * 2;
      const out = spread * (0.6 + roll() * 0.8);
      card(piece, leaf, [x + Math.cos(a) * wide * 0.12, -0.05, z + Math.sin(a) * wide * 0.12], new Vector3(Math.cos(a) * out, 1, Math.sin(a) * out), 0, wide * (0.85 + roll() * 0.3), high * (0.85 + roll() * 0.3),
        color.set(tint).multiplyScalar(light * (0.85 + roll() * 0.3)).clone(), { sway: high * 0.03, foot: 0.45, out: UP, flip: roll() < 0.5 ? -1 : 1 });
    }
  };
  const [w, e] = [-61.5, 40.6];
  /** Metres into the forest that surrounds the campground. */
  const outside = (x: number, z: number) => Math.max(w - x, x - e, -39.8 - z, x < -39.4 && z > -0.8 ? Math.min(-39.4 - x, z + 0.8) : -99);
  for (let i = 0; i < 5200; i++) {
    const [x, z] = [-72 + roll() * 124, -50 + roll() * 92];
    const deep = outside(x, z);
    if (deep < -0.7 || deep > 9 || inland(x, z) < 0.6 || (Math.abs(x - 36.7) < 3 && z < -20) || roll() < deep / 14) continue;
    const what = roll();
    if (what < 0.48) plant('fern', x, z, 0.7 + roll() * 0.5, 0.45 + roll() * 0.45, 4, 0xe8f6c8, 0.75);
    else if (what < 0.74) plant('shrub', x, z, 1 + roll() * 0.8, 0.7 + roll() * 0.9, 3, 0xe4f0c2, 0.4);
    else if (what < 0.95) plant('grass', x, z, 0.4 + roll() * 0.3, 0.3 + roll() * 0.4, 3, 0xd4ec9c, 0.35);
    else plant('dead', x, z, 1.3, 0.9 + roll() * 0.6, 3, 0xc4b8a8, 0.8);
  }
  // Round the trees inside, and along the water.
  for (const [, x, z] of TREES) {
    if (outside(x, z) > 0) continue;
    for (let i = 0; i < 5; i++) {
      const [a, r] = [roll() * 6.28, 0.25 + roll() * 0.7];
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      if (roll() < 0.35) plant('fern', px, pz, 0.45, 0.35 + roll() * 0.2, 3, 0xe8f6c8, 0.7);
      else plant('grass', px, pz, 0.32, 0.18 + roll() * 0.2, 3, 0xd4ec9c, 0.4);
    }
  }
  for (let i = 0; i < 5200; i++) {
    const [x, z] = [-63 + roll() * 78, -13 + roll() * 52];
    const d = inland(x, z);
    if (d < 0.35 || d > 2.2 || (x > 11.5 && z > 25)) continue;
    if (roll() < 0.2) plant('shrub', x, z, 0.9, 0.5 + roll() * 0.6, 3, 0xe4f0c2, 0.4);
    else plant('grass', x, z, 0.4, 0.3 + roll() * 0.45, 3, 0xd4ec9c, 0.35);
  }
  for (const [name, places] of Object.entries(THINGS)) {
    if (!/fence|post_|sign|hookup|flagpole|locker/.test(name)) continue;
    for (const [x, z, turn] of places) for (let i = 0; i < 5; i++) {
      const long = name === 'split_fence' ? roll() * 3 : (roll() - 0.5) * 0.5;
      const a = (turn * Math.PI) / 180;
      const [px, pz] = [x + Math.cos(a) * long + (roll() - 0.5) * 0.3, z - Math.sin(a) * long + (roll() - 0.5) * 0.3];
      if (read(px, pz).green > 0.04) plant('grass', px, pz, 0.26, 0.14 + roll() * 0.16, 3, 0xd4ec9c, 0.4);
    }
  }
  const meshes = [...pieces].map(([key, piece]) => {
    const mesh = new Mesh(piece.build(), paint);
    const [x, z] = key.split(' ').map((n) => (Number(n) + 0.5) * PIECE);
    mesh.renderOrder = 4;
    area.scene.add(mesh);
    area.rooms.occludable(mesh, 0.3);
    return { mesh, drawing: piece, x, z };
  });
  batchCells(area, paint, meshes, 5, 0.3);
  area.onUpdate(() => {
    const eye = area.game.player.head();
    for (const { mesh, x, z } of meshes) mesh.visible = Math.hypot(eye.x - x, eye.z - z) < SEEN;
  });
}
const UP = new Vector3(0, 1, 0);

/** Short grass round the player, wherever the ground is green. It goes along: every tuft has its own place on a grid. */
function addLawn(area: Area, daylight: Daylight, read: GroundReader, time: IUniform<number>, gust: IUniform<number>) {
  const [STEP, REACH, MOST] = [0.2, 7.5, 4600];
  // Five blades that lean out, each a single triangle.
  const tuft = new Builder();
  const roll = dice(77);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + roll() * 0.7;
    const [out, side, high] = [new Vector3(Math.cos(a), 0, Math.sin(a)), new Vector3(-Math.sin(a), 0, Math.cos(a)), 0.07 + roll() * 0.07];
    const foot = out.clone().multiplyScalar(0.012 + roll() * 0.05);
    const first = tuft.corners;
    for (const [s, up] of [[-1, 0], [1, 0], [0, 1]]) {
      const at = foot.clone().addScaledVector(side, s * 0.0055).addScaledVector(out, up * (0.02 + roll() * 0.055));
      tuft.positions.push(at.x, up ? high : -0.014, at.z);
      tuft.normals.push(0, 1, 0);
      tuft.uvs.push(0, 0);
      const light = up ? 1.3 : 0.62;
      tuft.colors.push(0.21 * light, 0.31 * light, 0.075 * light);
      tuft.gloss.push(up * 0.012);
    }
    tuft.indices.push(first, first + 1, first + 2);
  }
  const paint = daylight.paint({ side: DoubleSide });
  change(paint, 'camp lawn', { time, gust }, {
    head: 'attribute float gloss; uniform float time; uniform float gust;',
    // It grows out of the ground as the player comes nearer, so that nothing pops up.
    place: `transformed *= smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.62).toFixed(1)}, distance(cameraPosition.xz, instanceMatrix[3].xz)); ${SWAY}`,
  });
  const lawn = new InstancedMesh(tuft.build(), paint, MOST);
  lawn.instanceMatrix.setUsage(DynamicDrawUsage);
  lawn.setColorAt(0, new Color());
  lawn.frustumCulled = false;
  lawn.renderOrder = 4;
  area.scene.add(lawn);
  const known = new Map<string, { place: Matrix4; tint: Color } | null>();
  const chance = (i: number, j: number, k: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };
  const tuftAt = (i: number, j: number) => {
    const key = `${i} ${j}`;
    let made = known.get(key);
    if (made !== undefined) return made;
    const [x, z] = [(i + chance(i, j, 1)) * STEP, (j + chance(i, j, 2)) * STEP];
    const { light, green } = read(x, z);
    const inTent = [...(THINGS.tent_large ?? []), ...(THINGS.tent_canvas ?? []), ...(THINGS.office ?? [])].some(([tx, tz], k) => Math.hypot(x - tx, z - tz) < (k === 0 ? 2.9 : 3));
    made = null;
    if (green > 0.055 && !inTent && inland(x, z) > 0.6) {
      const size = (0.55 + 0.75 * chance(i, j, 3)) * Math.min(1, 0.5 + green * 3);
      made = {
        place: new Matrix4().compose(new Vector3(x, 0, z), new Quaternion().setFromAxisAngle(UP, chance(i, j, 4) * 6.28), new Vector3(1.1, size, 1.1)),
        tint: new Color().setScalar(Math.min(1.35, light * 0.98) * (0.88 + 0.24 * chance(i, j, 5))),
      };
    }
    known.set(key, made);
    return made;
  };
  const view = new View(area, 0.5);
  let saving = settings.batterySaver;
  area.onUpdate(() => {
    const moved = view.changed();
    if (!moved && saving === settings.batterySaver) return;
    saving = settings.batterySaver;
    const eye = view.at;
    let count = 0;
    const [ci, cj, r] = [Math.round(eye.x / STEP), Math.round(eye.z / STEP), Math.ceil(REACH / STEP)];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r && count < MOST; j++) {
      if (i * i + j * j > r * r || (saving && (i + j) % 2 !== 0)) continue;
      const made = tuftAt(ci + i, cj + j);
      if (!made || !view.sees((ci + i) * STEP, (cj + j) * STEP, 1)) continue;
      lawn.setMatrixAt(count, made.place);
      lawn.setColorAt(count++, made.tint);
    }
    lawn.count = count;
    lawn.instanceMatrix.needsUpdate = lawn.instanceColor!.needsUpdate = true;
  });
}

/** Behind the last trees the forest is a picture that stands upright. */
function addWall(area: Area, daylight: Daylight) {
  const lines: { points: [number, number][]; tall: number; dark: number }[] = [
    { points: [[-150, -19], [-88, -17], [-87, -62], [33, -63], [34, -96], [39.5, -96], [40.5, -63], [64, -62], [66, 40], [84, 50], [150, 64]], tall: 15, dark: 1.05 },
    { points: [[-150, -26], [-98, -24], [-97, -72], [74, -72], [76, 38], [150, 55]], tall: 20, dark: 0.9 },
  ];
  const builder = new Builder();
  for (const { points, tall, dark } of lines) {
    points.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = points[i];
      const long = Math.hypot(x1 - x0, z1 - z0);
      builder.surface(Math.max(1, Math.round(long / 8)), 3, (u, v) => [x0 + (x1 - x0) * u, -0.4 + v * tall, z0 + (z1 - z0) * u],
        { uvAt: (u, v) => [(i * 7 + u * long) / (tall * 2), 0.995 - v * 0.985], tintAt: (_, v) => dark * (0.8 + 0.5 * v), color: 0xf4ffdc });
    });
  }
  const mesh = new Mesh(builder.build(), daylight.paint({ map: PICTURES.forest, alphaTest: 0.4, side: DoubleSide }));
  mesh.renderOrder = 6;
  area.scene.add(mesh);
  tileSurface(area, mesh, 16);
}
