import {
  Box3, Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix4, Mesh, PlaneGeometry, Quaternion, Vector3,
  type BufferGeometry, type IUniform, type MeshBasicMaterial,
} from 'three';
import type { Area } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import type { V3 } from '../../engine/shapes';
import { barkAt } from '../../nature/bark';
import { change } from '../../engine/shaders';
import { batchCells, tileSurfaceSteps } from './batches';
import type { GroundReader } from './ground';
import { dice, inland, LAYOUT, THINGS, TREES, type TreeKind } from './layout';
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
const NEAR = 18;
const FAR = 60;
const FADE = 2;
/** The picture of a tree: so many times its height is the picture wide and high. */
const FRAME = [0.56, 1.12];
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
    const eye = this.area.eyes();
    player.camera.getWorldDirection(this.way).transformDirection(this.area.areaFromWorld);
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
export function* addForest(area: Area, daylight: Daylight, read: GroundReader, time: IUniform<number>, gust: IUniform<number>, dark: boolean, joining: boolean) {
  const color = dark ? 0x687665 : 0xffffff;
  const leaves = () => daylight.paint({ map: PICTURES.foliage, alphaTest: 0.42, side: DoubleSide });
  const leafPaint = daylight.paint({ map: PICTURES.foliage, alphaTest: 0.42, side: DoubleSide });
  change(leafPaint, 'camp leaves', { time, gust }, { head: 'attribute float gloss; uniform float time; uniform float gust;', place: SWAY, after: LIGHT });
  yield* addTrees(area, daylight, leaves(), daylight.paint({ map: PICTURES.bark }), time, gust, color, joining);
  yield;
  yield* addUndergrowth(area, leafPaint, read, joining);
  yield;
  if (!joining) yield* addWall(area, daylight, color);
}

const TREE_DITHER = 'varying float treeDistance;';
const TREE_DISTANCE = 'treeDistance = distance(cameraPosition.xz, (modelMatrix * instanceMatrix[3]).xz);';
const TREE_THRESHOLD = 'float threshold = fract(dot(floor(gl_FragCoord.xy), vec2(0.7548777, 0.5698403)));';
const treeFade = (range: number) => `smoothstep(${range - FADE}.0, ${range}.0, treeDistance)`;

function* addTrees(area: Area, daylight: Daylight,
  nearLeaves: MeshBasicMaterial, nearBark: MeshBasicMaterial, time: IUniform<number>, gust: IUniform<number>, color: number, joining: boolean) {
  const forms: { kind: TreeKind; wood: BufferGeometry; leaves: BufferGeometry }[] = [];
  for (const kind of KINDS) for (let form = 0; form < FORMS; form++) {
    const { wood, leaves } = drawTree(kind, form);
    forms.push({ kind, wood: wood.build(), leaves: leaves.build() });
    yield;
  }
  const roll = dice(5);
  const trees = [...TREES];
  if (joining) {
    const scatter = dice(541);
    for (let row = 0; row < 5; row++) for (let x = -99; x < 119; x += 3.9) {
      const px = x + scatter() * 4;
      const mouth = Math.abs(px - 36.7);
      const z = -47 - row * 5.7 - 4 * scatter() + Math.sin(px * 0.19) * 2.3;
      if (mouth < 4.5 || (mouth < 8 && z < -57)) continue;
      trees.push([scatter() < 0.72 ? 'spruce' : 'pine', px, z, 5.6 + row * 1.24 + 6.1 * scatter()]);
    }
    // A crossed-card batch closes the west flank without adding near-tree draws.
    const flank = new Builder();
    for (let row = 0; row < 3; row++) for (let i = 0; i < 13; i++) {
      const z = -76 + i * 4.35 + scatter() * 3;
      const x = 12 - row * 6 + Math.sin(z * 0.31) * 2.5 + scatter() * 3;
      const column = (scatter() < 0.8 ? 2 : 0) + i % 2;
      const tall = row === 0 && i % 3 !== 0 ? 3 + scatter() * 3 : 8.5 + scatter() * 7;
      const wide = tall * FRAME[0] * Math.SQRT1_2;
      for (const turn of [-1, 1]) {
        flank.surface(1, 1, (u, v) => [x + (u - 0.5) * wide, v * tall * FRAME[1], z + turn * (u - 0.5) * wide],
          { uvAt: (u, v) => [(column + 0.008 + 0.984 * u) / 4, (0.008 + 0.984 * v) / 2], tintAt: (_, v) => 0.78 + 0.22 * v });
      }
    }
    const edge = new Mesh(flank.build(), daylight.paint({ map: PICTURES.treeCards, alphaTest: 0.4, side: DoubleSide }));
    edge.renderOrder = 5;
    area.scene.add(edge);
    area.rooms.occludable(edge, 0.3);
    for (let i = 0; i < 76; i++) {
      const z = -52 + (i % 22) * 4.1 + scatter() * 3;
      trees.push(['spruce', 48 + Math.floor(i / 22) * 7 + scatter() * 7, z, 8 + scatter() * 8]);
    }
  }
  const entryX = LAYOUT.roads[0].line[0][0];
  const forestShade = new Color(color);
  const shade = new Color();
  const stands = trees.map(([kind, x, z, tall], i) => {
    const form = KINDS.indexOf(kind) * FORMS + (i % FORMS);
    const scale = tall / DRAWN[kind];
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), roll() * 6.28);
    // Set back any low crown that could reach the straight part of the driveway.
    if (joining && z < -22 && Math.abs(x - entryX) < 10) {
      const { position, gloss } = forms[form].leaves.attributes;
      const outside = Math.sign(x - entryX) || 1;
      let setback = 0;
      for (let at = 0; at < position.count; at += 4) {
        let bottom = Infinity, inward = 0;
        for (let corner = at; corner < at + 4; corner++) {
          C.fromBufferAttribute(position, corner).applyQuaternion(turn).multiplyScalar(scale);
          const wind = gloss.getX(corner) * scale;
          bottom = Math.min(bottom, C.y - wind);
          inward = Math.max(inward, -outside * C.x + wind * 2);
        }
        if (bottom < 2.1) setback = Math.max(setback, 4 + inward - Math.abs(x - entryX));
      }
      x += setback * outside;
    }
    const at = new Vector3(x, 0, z);
    const tint = new Color().setHSL(0.18 + roll() * 0.12, 0.25, 0.86 + roll() * 0.1);
    // The entrance forest and the canyon share the same evening light.
    const seam = joining ? 1 - MathUtils.smoothstep(z, -51, -29) : 0;
    tint.multiply(shade.copy(forestShade).lerp(WHITE, seam));
    return {
      form, at, tall, near: false, away: 0,
      place: new Matrix4().compose(at, turn, new Vector3().setScalar(scale)),
      tint,
    };
  });
  for (const [i, { at, tall }] of stands.entries()) {
    if (i % 32 === 0) yield;
    if (at.x > -63 && at.x < 42 && at.z > -41 && at.z < 40) area.block({ cylinder: [Math.max(0.16, tall * 0.014), 3], at: [at.x, 1.5, at.z] });
  }

  const nearRange = { value: NEAR };
  const rangeUniform = 'uniform float nearRange;';
  const nearFade = 'smoothstep(nearRange - 2.0, nearRange, treeDistance)';
  const fadeNear = `${TREE_THRESHOLD} if (threshold < ${nearFade}) discard;`;
  nearLeaves.userData.bridgeEffect = 'treeLeaves';
  nearBark.userData.bridgeEffect = 'treeNear';
  change(nearLeaves, 'camp near leaves', { time, gust, nearRange }, {
    head: 'attribute float gloss; uniform float time; uniform float gust;',
    varying: TREE_DITHER + rangeUniform, place: SWAY, after: `${LIGHT} ${TREE_DISTANCE}`, paint: fadeNear,
  });
  change(nearBark, 'camp near bark', { nearRange }, { varying: TREE_DITHER + rangeUniform, after: `${LIGHT} ${TREE_DISTANCE}`, paint: fadeNear });
  const MOST = 34;
  const drawn = forms.map(({ wood, leaves }) => [wood, leaves].map((geometry, i) => {
    geometry.computeBoundingBox();
    const mesh = new InstancedMesh(geometry, i ? nearLeaves : nearBark, MOST);
    mesh.count = 0;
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
    // These eight cutouts are the same drawTree forms viewed from the side over FRAME, four across and two up.
    const paint = daylight.paint({ map: PICTURES.treeCards, alphaTest: 0.4, vertexColors: false, side: DoubleSide });
    const mesh = new InstancedMesh(flat, paint, stands.length);
    const cell = new InstancedBufferAttribute(new Float32Array(stands.length * 2), 2);
    flat.setAttribute('cell', cell);
    paint.userData.bridgeEffect = middle ? 'treeMiddle' : 'treeFar';
    change(paint, middle ? 'camp middle trees' : 'camp far trees', middle ? { nearRange } : {}, {
      head: 'attribute vec2 cell;', varying: TREE_DITHER + (middle ? rangeUniform : ''), after: TREE_DISTANCE,
      place: `
        vec3 offset = cameraPosition - (modelMatrix * instanceMatrix[3]).xyz;
        vec2 toEye = normalize(vec2(dot(offset, modelMatrix[0].xyz), dot(offset, modelMatrix[2].xyz)));
        ${middle ? 'if (cell.x >= 4.0) toEye = vec2(0.34 * toEye.x - 0.94 * toEye.y, 0.94 * toEye.x + 0.34 * toEye.y) * 0.85;' : ''}
        transformed = vec3(position.x * toEye.y, position.y, -position.x * toEye.x);
        vMapUv = (vec2(mod(cell.x, 4.0), cell.y) + vec2(uv.x, uv.y)) / vec2(4.0, 2.0);`,
      paint: middle
        ? `${TREE_THRESHOLD} if (threshold >= ${nearFade} || threshold < ${treeFade(FAR)}) discard;`
        : `${TREE_THRESHOLD} if (threshold >= ${treeFade(FAR)}) discard;`,
    });
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    mesh.setColorAt(0, new Color());
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    area.scene.add(mesh);
    return { mesh, cell };
  });
  const cross = new InstancedMesh(cards[0].mesh.geometry.clone(), cards[0].mesh.material, stands.length);
  const crossCell = new InstancedBufferAttribute(new Float32Array(stands.length * 2), 2);
  cross.geometry.setAttribute('cell', crossCell);
  cross.frustumCulled = false;
  cross.renderOrder = 5;
  cross.count = 0;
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
      s.near = s.away < nearRange.value + 1.5 && counts[s.form].every((count) => count < MOST);
      if (s.near) {
        if (!throughRoom && !view.sees(s.at.x, s.at.z, 5)) continue;
        for (const [i, mesh] of drawn[s.form].entries()) {
          if (throughRoom && !area.rooms.seesOutside(boundsByStand.get(s)![i])) continue;
          const slot = counts[s.form][i]++;
          mesh.setMatrixAt(slot, s.place);
          mesh.setColorAt(slot, i ? s.tint : WHITE);
        }
        if (s.away < nearRange.value - FADE - 1.5) continue;
      }
      if (!throughRoom && !view.sees(s.at.x, s.at.z, s.tall * FRAME[0] / 2 + 1.3)) continue;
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
  const lastEye = new Vector3(Infinity, 0, 0);
  const draw = (throughRoom: boolean) => {
    const eye = joining ? area.rooms.viewCenter ?? view.at : view.at;
    if (changed || eye.distanceToSquared(lastEye) > 0.01) {
      lastEye.copy(eye);
      for (const stand of stands) stand.away = Math.hypot(stand.at.x - eye.x, stand.at.z - eye.z);
      stands.sort((a, b) => a.away - b.away);
    }
    if (throughRoom || filtered || changed) arrange(throughRoom);
    filtered = throughRoom;
    changed = false;
  };
  area.rooms.onDraw(cards[1].mesh, () => draw(area.rooms.lookingThroughPortals || joining));
  area.onPreview(() => { if (area.scene.parent) changed = view.changed() || changed; });
}
const WHITE = new Color(1, 1, 1);
const NO_TURN = new Quaternion();

const PIECE = 18; // metres: what grows on the ground is drawn piece by piece

/** Ferns, bushes, tall grass and dead wood: thick at the edge of the forest, and round the foot of trees and posts. */
function* addUndergrowth(area: Area, paint: MeshBasicMaterial, read: GroundReader, joining: boolean) {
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
    if (i % 100 === 0) yield;
    const [x, z] = [-72 + roll() * 124, -50 + roll() * 92];
    const deep = outside(x, z);
    if (deep < -0.7 || deep > 9 || inland(x, z) < 0.6 || (Math.abs(x - 36.7) < 3 && z < -20) || roll() < deep / 14) continue;
    const what = roll();
    if (what < 0.48) plant('fern', x, z, 0.7 + roll() * 0.5, 0.45 + roll() * 0.45, 4, 0xe8f6c8, 0.75);
    else if (what < 0.74) plant('shrub', x, z, 1 + roll() * 0.8, 0.7 + roll() * 0.9, 3, 0xe4f0c2, 0.4);
    else if (what < 0.95) plant('grass', x, z, 0.4 + roll() * 0.3, 0.3 + roll() * 0.4, 3, 0xd4ec9c, 0.35);
    else plant('dead', x, z, 1.3, 0.9 + roll() * 0.6, 3, 0xc4b8a8, 0.8);
  }
  if (joining) {
    for (let i = 0; i < 34; i++) {
      const z = -65 + roll() * 39;
      const x = 15 + Math.sin(z * 0.31) * 2.5 + roll() * 6;
      plant('shrub', x, z, 0.8 + roll() * 0.65, 0.55 + roll() * 0.58, 3, 0xe4f0c2, 0.45);
    }
    for (let i = 0; i < 330; i++) {
      const x = 7 + roll() * 65, z = -65 + roll() * 20;
      if (Math.abs(x - 36.7) < 2.7 + roll() * 0.9) continue;
      if (i % 40 === 0) yield;
      const fern = roll() < 0.62;
      plant(fern ? 'fern' : 'grass', x, z, 0.32 + roll() * 0.65, 0.23 + roll() * 0.65, 3, fern ? 0xcbd8b2 : 0xbcce96, fern ? 0.75 : 0.4);
    }
  }
  // Round the trees inside, and along the water.
  for (const [, x, z] of TREES) {
    if (outside(x, z) > 0) continue;
    yield;
    for (let i = 0; i < 5; i++) {
      const [a, r] = [roll() * 6.28, 0.25 + roll() * 0.7];
      const [px, pz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
      if (roll() < 0.35) plant('fern', px, pz, 0.45, 0.35 + roll() * 0.2, 3, 0xe8f6c8, 0.7);
      else plant('grass', px, pz, 0.32, 0.18 + roll() * 0.2, 3, 0xd4ec9c, 0.4);
    }
  }
  for (let i = 0; i < 5200; i++) {
    if (i % 100 === 0) yield;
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
  // Scattered short tufts share the same cells as the taller plants.
  const tents = [...THINGS.tent_large, ...THINGS.tent_canvas, ...THINGS.office];
  for (let i = 0; i < 2900; i++) {
    if (i % 100 === 0) yield;
    const [x, z] = [-62 + roll() * 102, -39 + roll() * 79];
    if (read(x, z).green < 0.08 || inland(x, z) < 0.65 || tents.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 3)) continue;
    plant('grass', x, z, 0.15 + roll() * 0.1, 0.065 + roll() * 0.08, 2, 0xd4ec9c, 0.4);
  }
  const meshes: Mesh[] = [];
  for (const piece of pieces.values()) {
    const mesh = new Mesh(piece.build(), paint);
    mesh.renderOrder = 4;
    area.scene.add(mesh);
    area.rooms.occludable(mesh, 0.3);
    meshes.push(mesh);
    yield;
  }
  yield* batchCells(area, paint, meshes, 5, 0.3);
}
const UP = new Vector3(0, 1, 0);

/** Behind the last trees the forest is a picture that stands upright. */
function* addWall(area: Area, daylight: Daylight, color: number) {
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
  const mesh = new Mesh(builder.build(), daylight.paint({ map: PICTURES.forest, color, alphaTest: 0.4, side: DoubleSide }));
  mesh.renderOrder = 6;
  area.scene.add(mesh);
  yield* tileSurfaceSteps(area, mesh, 16);
}
