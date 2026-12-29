import { AdditiveBlending, type BufferGeometry, Group, Mesh, MeshBasicMaterial, Vector3, type IUniform } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import type { Daylight } from '../../engine/paint';
import { drawBoulder, ROADBLOCK } from '../../objects/roadblock';
import type { Grove } from './forest';
import { AT_LAKE, dice, dropAt } from './layout';
import { change } from '../../engine/shaders';
import { type Paints } from './paints';
import { PICTURES } from './pictures';

/**
 * The view is docs/art_reference/02.crater lake overview.jpeg, turned to dusk by tools/art/lake_view.py. It is laid over a
 * lake and land of the real size, from the place where the camera stood: the driver's eyes where the truck stops.
 */
const EYE = new Vector3(-0.47, dropAt(AT_LAKE) + 1.6, AT_LAKE - 0.3);
/** The camera: how far it looked down, how long its lens was, and the middle and the used rows of the picture, all in dots. */
const [WIDE, FOCAL, MIDDLE_X, MIDDLE_Y, FIRST, LAST] = [1344, 1230, 672, 378, 90, 640];
const HORIZON = 140;
const DOWN = Math.atan((MIDDLE_Y - HORIZON) / FOCAL);
/** Metres from the driver's eyes down to the water. */
const DEEP = 60;
/** Where the water ends in the picture, and the foot of the island. The same as in tools/art/lake_view.py. */
const SHORE = [[0, 262], [75, 281], [100, 263], [150, 247], [210, 228], [300, 211], [400, 192], [500, 188], [600, 183], [744, 184], [844, 188], [934, 194], [944, 260], [994, 266], [1054, 275], [1066, 300], [1090, 420], [1344, 440]];
const ISLAND = [[536, 266], [622, 281], [648, 296], [694, 299], [746, 300], [796, 290], [842, 284], [850, 272], [952, 264]];
/** The cut-out of the island: left, top, right, bottom in the first picture. It lies below the rest. */
const CUT = [536, 180, 952, 304];
const SHEET = [2048, 1031];

/** Beyond its sides the picture goes on with a strip of its edge, back and forth: this many dots of it. Mostly trees stand before it. */
const [LEFT, RIGHT] = [70, 170];
const fold = (x: number) => {
  if (x < 0) return LEFT - Math.abs((-x % (2 * LEFT)) - LEFT);
  return x > WIDE ? WIDE - RIGHT + Math.abs(((x - WIDE) % (2 * RIGHT)) - RIGHT) : x;
};

const line = (points: number[][], x: number) => {
  const next = points.findIndex(([px]) => px > x);
  const i = next < 0 ? points.length - 2 : Math.max(0, next - 1);
  const [[a, b], [c, d]] = [points[i], points[i + 1]];
  return b + (d - b) * Math.max(0, Math.min(1, (x - a) / (c - a)));
};
/** The way from the eye through a dot of the picture. */
function through(x: number, y: number) {
  const [right, up] = [(x - MIDDLE_X) / FOCAL, (MIDDLE_Y - y) / FOCAL];
  return new Vector3(right, up * Math.cos(DOWN) - Math.sin(DOWN), -Math.cos(DOWN) - up * Math.sin(DOWN)).normalize();
}
/** Where that way meets the water. */
function onWater(x: number, y: number) {
  const way = through(x, y);
  return way.multiplyScalar(-DEEP / way.y).add(EYE);
}

/** The lake with its island and its town at dusk, seen from the end of the road. Hidden in the haze until `clear`. */
export function addLake(area: Area, grove: Grove, daylight: Daylight, paints: Paints) {
  const shown: IUniform<number> = { value: 0 };
  /** `layer`: what has a higher one is drawn over the others. All of it lies behind everything else, however far it is. */
  const picture = (layer: number, paint: string, look = {}) => {
    const material = new MeshBasicMaterial({ map: PICTURES.lake, fog: false, side: 2, ...look });
    change(material, `lake ${layer}`, { shown, time: paints.time, grit: { value: PICTURES.grit }, haze: { value: area.scene.fog!.color } }, {
      varying: 'varying vec3 vThere;',
      after: `vThere = (modelMatrix * vec4(transformed, 1.0)).xyz; gl_Position.z = gl_Position.w * ${(0.99996 - layer * 0.00002).toFixed(6)};`,
      paintHead: `uniform float shown; uniform float time; uniform sampler2D grit; uniform vec3 haze;
        #define onSheet(at) texture2D(map, vec2((at).x, clamp((at).y, ${FIRST + 0.5}, ${LAST - 1}.0) - ${FIRST}.0) * ${(SHEET[0] / WIDE).toFixed(6)} / vec2(${SHEET.join('.0,')}.0))`,
      // Where the camera saw this point, in dots.
      paint: `
        vec3 way = vThere - vec3(${EYE.toArray().map((n) => n.toFixed(3)).join()});
        float deep = -way.z * ${Math.cos(DOWN).toFixed(6)} - way.y * ${Math.sin(DOWN).toFixed(6)};
        float up = way.y * ${Math.cos(DOWN).toFixed(6)} - way.z * ${Math.sin(DOWN).toFixed(6)};
        vec2 at = vec2(${MIDDLE_X}.0 + ${FOCAL}.0 * way.x / deep, ${MIDDLE_Y}.0 - ${FOCAL}.0 * up / deep);
        if (at.x < 0.0) at.x = ${LEFT}.0 - abs(mod(-at.x, ${2 * LEFT}.0) - ${LEFT}.0);
        else if (at.x > ${WIDE}.0) at.x = ${WIDE - RIGHT}.0 + abs(mod(at.x - ${WIDE}.0, ${2 * RIGHT}.0) - ${RIGHT}.0);
        ${paint}
        diffuseColor.rgb = mix(haze, diffuseColor.rgb, shown);`,
    });
    return material;
  };
  const add = (geometry: BufferGeometry, material: MeshBasicMaterial, order: number) => {
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = order;
    mesh.frustumCulled = false;
    area.scene.add(mesh);
    return mesh;
  };

  // The land behind the water stands on its shore and leans back.
  const land = new Builder();
  const [from, to] = [-900, WIDE + 900];
  land.surface(150, 5, (u, v) => {
    const x = from + (to - from) * u;
    const foot = line(SHORE, fold(x)) + 2;
    const far = onWater(x, foot).distanceTo(EYE) * (1 + 0.35 * v * v);
    return through(x, foot + (FIRST + 3 - foot) * v).multiplyScalar(far).add(EYE).toArray() as V3;
  });
  add(land.build(), picture(0, `
    vec4 there = onSheet(at);
    if (there.a < 0.5 || at.y < ${FIRST + 1}.0) discard;
    diffuseColor.rgb = there.rgb;`), 7);

  const water = new Builder();
  water.surface(150, 24, (u, v) => {
    const x = from + (to - from) * u;
    const shore = line(SHORE, fold(x)) - 3;
    return onWater(x, shore + (1100 - shore) * v ** 1.6).toArray() as V3;
  });
  add(water.build(), picture(1, `
    float near = clamp((at.y - 183.0) / 200.0, 0.0, 1.0);
    vec2 ripple = texture2D(grit, vThere.xz * vec2(0.011, 0.05) + time * vec2(0.004, 0.011)).rb + texture2D(grit, vThere.xz * vec2(0.021, 0.033) - time * vec2(0.006, 0.008)).br - 1.0;
    // Little waves shake what is mirrored, more so close by.
    vec4 there = onSheet(at + ripple * vec2(1.5, 3.5) * near);
    diffuseColor.rgb = there.rgb * (1.0 + (ripple.x + ripple.y) * 0.16 * (0.25 + near));`), 8);

  const island = new Builder();
  island.surface(40, 5, (u, v) => {
    const x = CUT[0] + (CUT[2] - CUT[0]) * u;
    const foot = line(ISLAND, x) + 3;
    const far = onWater(x, foot).distanceTo(EYE) * (1 + 0.16 * v);
    return through(x, foot + (CUT[1] - foot) * v).multiplyScalar(far).add(EYE).toArray() as V3;
  });
  const rows = Math.round(((LAST - FIRST) * SHEET[0]) / WIDE) + 4;
  add(island.build(), picture(2, `
    vec2 spot = (at - vec2(${CUT[0]}.0, ${CUT[1]}.0)) * ${(SHEET[0] / WIDE).toFixed(6)} + vec2(0.0, ${rows}.0);
    vec4 there = texture2D(map, spot / vec2(${SHEET.join('.0,')}.0));
    if (there.a < 0.5 || at.x < ${CUT[0] + 1}.0 || at.x > ${CUT[2] - 1}.0 || at.y < ${CUT[1] + 1}.0) discard;
    diffuseColor.rgb = there.rgb;`), 9);

  addBoats(area, shown);
  addLedge(area, grove, daylight, paints);

  return {
    /** The haze lifts. */
    clear() { void area.animate(3.5, (part) => { shown.value = part * part * (3 - 2 * part); }); },
  };
}

/** Three boats with a lamp each, on their way home. Far off, so only their dark shape, the lamp and its light on the water show. */
function addBoats(area: Area, shown: IUniform<number>) {
  const dark = new MeshBasicMaterial({ vertexColors: true, fog: false, side: 2 });
  const light = new MeshBasicMaterial({ vertexColors: true, fog: false, side: 2, blending: AdditiveBlending, transparent: true, depthWrite: false });
  const layered = (material: MeshBasicMaterial, layer: number) => change(material, `boat ${layer}`, {}, { after: `gl_Position.z = gl_Position.w * ${(0.99996 - layer * 0.00002).toFixed(6)};` });
  layered(dark, 3);
  layered(light, 3.5);
  const hull = new Builder();
  hull.box([5.6, 0.9, 1.8], [0, 0.35, 0], { color: 0x2b2f42 }).box([2, 1.1, 1.5], [-0.3, 1.3, 0], { color: 0x3a3d52 });
  const glow = new Builder();
  const spot = (y: number, wide: number, high: number, tone: number) => glow.surface(12, 1, (u, v) => { const a = u * Math.PI * 2; return [Math.cos(a) * wide * (1 - v), y + Math.sin(a) * high * (1 - v), 0.95]; }, { color: tone, tintAt: (_, v) => v });
  spot(2.6, 2, 2, 0x4a3418);
  spot(2.6, 0.42, 0.42, 0xffe2a8);
  spot(-4.2, 0.5, 4.2, 0x46341e); // on the water
  const [shape, shine] = [hull.build(), glow.build()];
  const ways: [from: [number, number], to: [number, number], seconds: number, start: number][] = [[[470, 262], [985, 283], 260, 0.2], [[420, 330], [880, 300], 200, 0.35], [[985, 292], [640, 330], 230, 0.1]];
  for (const [from, to, seconds, start] of ways) {
    const boat = new Group();
    const [a, b] = [onWater(...from), onWater(...to)];
    for (const [geometry, material, order] of [[shape, dark, 9.2], [shine, light, 9.4]] as const) {
      const mesh = new Mesh(geometry, material);
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      boat.add(mesh);
    }
    if (b.x < a.x) boat.scale.x = -1;
    area.scene.add(boat);
    area.onUpdate(() => {
      if (!boat.visible) return;
      boat.position.lerpVectors(a, b, Math.min(1, start + area.time / seconds % 1 * (1 - start)));
      boat.children.forEach((part) => { part.visible = shown.value > 0.7; });
    });
  }
}

/** Where the road comes to the edge: rough stones, bushes, and pines on both sides of the view. */
function addLedge(area: Area, grove: Grove, daylight: Daylight, paints: Paints) {
  const roll = dice(61);
  const edge = AT_LAKE - 5.9;
  const slope = (x: number, z: number) => dropAt(Math.max(z, edge)) + Math.min(0, (z - edge) * (0.75 + 0.1 * Math.sin(x))) - 0.05;
  const skirt = new Builder();
  skirt.surface(30, 5, (u, v) => {
    const [x, z] = [(u - 0.5) * 120, edge - 22 * v];
    return [x, slope(x, z) + 0.5 * Math.sin(x * 0.7) * Math.sin(z * 0.9) * v, z];
  }, { uvAt: (u, v) => [u * 9, v * 1.6], color: 0xb8a48e });
  area.scene.add(new Mesh(skirt.build(), daylight.paint({ map: PICTURES.rock })));
  const stones = new Builder();
  const rockCenters: V3[] = [];
  for (let i = 0; i < 46; i++) {
    const x = (roll() - 0.5) * 34;
    const z = edge + 0.5 - roll() * 1.6;
    // Low in front of the truck, where the view is; higher at the sides.
    const size = (0.22 + roll() * 0.4) * (1 + Math.max(0, Math.abs(x) - 5) * 0.09);
    const stone = drawBoulder(4);
    for (let k = 0; k < stone.corners; k++) {
      const p = stone.positions;
      const slant = 1 + p[k * 3 + 2] * 1.7;
      p[k * 3] = p[k * 3] * size * (6 + (i % 3) * 1.4) * slant + p[k * 3 + 1] * size * 1.5;
      p[k * 3 + 1] *= size * (3.8 + (i % 4) * 0.7) * slant;
      p[k * 3 + 2] *= size * (6 + (i % 5));
    }
    const at: V3 = [x, slope(x, z) + size * 0.1, z];
    stones.join(stone, at, [(roll() - 0.5) * 30, roll() * 360, (roll() - 0.5) * 30]);
    if (size > 0.9) rockCenters.push(at);
  }
  stones.shade((_, n) => 0.72 + 0.42 * Math.max(0, n.y));
  const rocks = new Mesh(stones.build(), paints.road({ map: ROADBLOCK, color: 0xe8d2bc }));
  area.scene.add(rocks);
  // A small core fits inside the rounded ledge boulders, regardless of how they turned.
  for (const [x, y, z] of rockCenters) {
    area.rooms.occluder([x - 0.16, y - 0.16, z - 0.16], [x + 0.16, y + 0.16, z + 0.16], null, () => rocks.visible);
  }
  // Seen from the truck the picture ends 28 degrees to each side. There the forest comes down to the edge.
  for (let i = 0; i < 30; i++) {
    const side = i % 2 ? 1 : -1;
    const [way, far] = [side * (0.55 + 0.6 * ((i >> 1) / 14)), 11 + roll() * 11];
    const [x, z] = [EYE.x + Math.sin(way) * far, Math.min(edge - 0.4, EYE.z - Math.cos(way) * far)];
    grove.tree((['spruce', 'pine', 'spruce'] as const)[i % 3], x, slope(x, z) - 0.3, z, 1.5 - slope(x, z) + 5 + roll() * 5, 0.75, 0.95);
  }
  const far = new Builder();
  for (const side of [-1, 1]) for (const [out, tall] of [[27, 17], [34, 21]]) far.surface(12, 3, (u, v) => {
    const way = side * (0.535 + (out - 27) * 0.006 + 1.15 * u);
    return [EYE.x + Math.sin(way) * out, -11 + v * tall * Math.min(1, 0.62 + u * 3), EYE.z - Math.cos(way) * out];
  }, { uvAt: (u, v) => [(side * u * out * 1.2) / (tall * 1.7) + out, 0.995 - v * 0.985], tintAt: (_, v) => 0.75 + 0.3 * v });
  const wall = new Mesh(far.build(), paints.wall);
  wall.renderOrder = 4;
  area.scene.add(wall);
  for (let i = 0; i < 130; i++) {
    const side = i % 3 ? 1 : -1;
    const [x, z] = [side * (6.5 + roll() * 9), edge + 1 + roll() * 12];
    if (side < 0 && z < AT_LAKE + 2.5 && z > AT_LAKE - 5.5) continue; // the road goes round here
    grove.plant(roll() < 0.6 ? 'grass' : 'fern', x, dropAt(z), z, 0.4 + roll() * 0.4, 0.3 + roll() * 0.4, 3, 0xe0dcb8, 0.5);
  }
  for (let i = 0; i < 120; i++) {
    const [x, z] = [(roll() - 0.5) * 36, edge + 0.7 - roll() * 1.8];
    const tall = Math.abs(x) < 6 ? 0.32 : 0.8;
    grove.plant(roll() < 0.35 ? 'fern' : roll() < 0.6 ? 'grass' : 'shrub', x, slope(x, z), z, tall * 1.2, tall * (0.6 + roll() * 0.6), 3, 0xe4e0c0, 0.5);
  }
}
