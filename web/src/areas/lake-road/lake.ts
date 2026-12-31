import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial, ShapeUtils, Vector2, Vector3, type IUniform } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { dropAt } from './layout';
import { AT_LAKE, CAMPGROUND_TURN, DESCENT, FORK_Z, LAKE_LEVEL, roadPoint } from './shoreRoute';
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
const DEEP = EYE.y - LAKE_LEVEL;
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
export function addLake(area: Area, paints: Paints) {
  const shown: IUniform<number> = { value: 0 };
  /** `layer`: what has a higher one is drawn over the others. All of it lies behind everything else, however far it is. */
  const picture = (layer: number, paint: string, hasPictureUV = false) => {
    const material = new MeshBasicMaterial({ map: PICTURES.lake, fog: false, side: 2 });
    change(material, `lake ${layer}`, { shown, night: paints.night, time: paints.time, grit: { value: PICTURES.grit }, haze: { value: area.scene.fog!.color }, roadOffset: { value: area.scene.position } }, {
      head: 'uniform vec3 roadOffset;',
      varying: 'varying vec3 vThere; varying vec2 vPicture;',
      after: `vPicture = uv; vThere = (modelMatrix * vec4(transformed, 1.0)).xyz - roadOffset; gl_Position.z = gl_Position.w * ${(0.99996 - layer * 0.00002).toFixed(6)};`,
      paintHead: `uniform float shown; uniform float night; uniform float time; uniform sampler2D grit; uniform vec3 haze; uniform vec3 roadOffset;
        #define onSheet(at) texture2D(map, vec2((at).x, clamp((at).y, ${FIRST + 0.5}, ${LAST - 1}.0) - ${FIRST}.0) * ${(SHEET[0] / WIDE).toFixed(6)} / vec2(${SHEET.join('.0,')}.0))`,
      // Where the camera saw this point, in dots.
      paint: `
        vec3 way = vThere - vec3(${EYE.toArray().map((n) => n.toFixed(3)).join()});
        float deep = max(0.01, -way.z * ${Math.cos(DOWN).toFixed(6)} - way.y * ${Math.sin(DOWN).toFixed(6)});
        float up = way.y * ${Math.cos(DOWN).toFixed(6)} - way.z * ${Math.sin(DOWN).toFixed(6)};
        vec2 at = vec2(${MIDDLE_X}.0 + ${FOCAL}.0 * way.x / deep, ${MIDDLE_Y}.0 - ${FOCAL}.0 * up / deep);
        if (at.x < 0.0) at.x = ${LEFT}.0 - abs(mod(-at.x, ${2 * LEFT}.0) - ${LEFT}.0);
        else if (at.x > ${WIDE}.0) at.x = ${WIDE - RIGHT}.0 + abs(mod(at.x - ${WIDE}.0, ${2 * RIGHT}.0) - ${RIGHT}.0);
        ${hasPictureUV ? 'at = vPicture;' : ''}
        ${paint}
        diffuseColor.rgb = mix(haze, diffuseColor.rgb * mix(vec3(1.0), vec3(0.13, 0.19, 0.29), night), shown);`,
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
  const [from, join, to] = [-1050, 934, 1460];
  const photoX = (x: number) => x > join ? join - (x - join) * 0.39 : fold(x);
  const footRow = (x: number) => line(SHORE, photoX(x)) + 4;
  const rimFoot = (x: number) => {
    const p = onWater(Math.min(x, join), footRow(Math.min(x, join)));
    const east = Math.min(1, Math.max(0, (x - 700) / (join - 700)));
    p.z -= 345 * east * east * (3 - 2 * east);
    if (x > join) {
      p.x += (x - join) * 0.52;
      p.z += (x - join) * 0.17;
    }
    return p;
  };
  const west = rimFoot(from);
  const westBank = [[west.x, west.z], [-430, -817], [-250, -753], [-148, -676], [-55, -592]];
  const inlet = roadPoint(DESCENT - 112, -5.6);
  const southBank = [[inlet.x, inlet.z, DESCENT - 112], [243, -951, 555], [220, -900, 490],
    [199, -837, 420], [157, -763, 340], [108, -692, 264], [61, -630, 192], [8, -580, 28], [-55, -592, 0]];
  land.surface(192, 7, (u, v) => {
    const x = from + (to - from) * u, p = rimFoot(x);
    const slope = v * v * 82;
    const height = onWater(Math.min(x, join), footRow(x)).distanceTo(EYE) *
      (footRow(x) - FIRST - 3) / FOCAL;
    return [p.x + slope * Math.max(-0.45, Math.min(0.6, x / 1000)), LAKE_LEVEL - 1 + height * v, p.z - slope];
  }, {
    uvAt: (u, v) => {
      const x = from + (to - from) * u, row = footRow(x);
      return [photoX(x), row + (FIRST + 3 - row) * v];
    },
  });
  // West of the photograph the crater wall goes on round to the forest behind the lookout, equally high to the eye.
  const westRow = footRow(from);
  const westFar = Math.hypot(west.x - EYE.x, west.z - EYE.z);
  const westSteep = (LAKE_LEVEL - 1 + west.distanceTo(EYE) * (westRow - FIRST - 3) / FOCAL - EYE.y) / westFar;
  const westWay = Math.atan2(west.x - EYE.x, -(west.z - EYE.z));
  const ROUND = MathUtils.degToRad(105);
  const ring = (u: number) => {
    const way = westWay - ROUND * u;
    const far = westFar * (1 - 0.72 * MathUtils.smoothstep(u, 0, 1));
    return { x: EYE.x + Math.sin(way) * far, z: EYE.z - Math.cos(way) * far, far };
  };
  land.surface(48, 7, (u, v) => {
    const { x, z, far } = ring(u);
    const lean = 1 + v * v * 0.06 * MathUtils.smoothstep(u, 0, 0.2);
    const foot = LAKE_LEVEL - 1;
    const joint = 82 * v * v * (1 - MathUtils.smoothstep(u, 0, 0.2)); // it begins where the wall of the photograph ends
    return [EYE.x + (x - EYE.x) * lean - 0.45 * joint, foot + (EYE.y + westSteep * far * lean - foot) * v, EYE.z + (z - EYE.z) * lean - joint];
  }, { uvAt: (u, v) => [fold(from - ROUND * u * FOCAL), westRow + (FIRST + 3 - westRow) * v] });
  // Wooded slopes from the water and the washout to that wall.
  const inner = [...westBank.map(([x, z]) => [x + 7, LAKE_LEVEL, z - 7]), // a little over the water
    [-52, dropAt(FORK_Z - 18) - 2.5, FORK_Z - 19], [-62, dropAt(FORK_Z - 8) - 2, FORK_Z - 8], [-34, dropAt(FORK_Z) - 2, FORK_Z + 4], [-34, dropAt(FORK_Z + 25) - 2, FORK_Z + 25]];
  land.surface(56, 8, (u, v) => {
    const span = u * (inner.length - 1);
    const index = Math.min(inner.length - 2, Math.floor(span));
    const [a, b] = [inner[index], inner[index + 1]];
    const [x, y, z] = a.map((n, i) => MathUtils.lerp(n, b[i], span - index));
    const out = ring(u);
    const hills = Math.sin(Math.PI * v) * Math.min(1, u * 5) * (3 + 2.2 * Math.sin(41 * u + 9 * v) + 1.4 * Math.sin(97 * u - 17 * v));
    return [MathUtils.lerp(x, out.x, v), MathUtils.lerp(y, LAKE_LEVEL - 1, v ** 0.7) + hills, MathUtils.lerp(z, out.z, v)];
  }, { uvAt: (u, v) => [WIDE + 1 + u, 0.35 + 0.6 * v] });
  // The foot of the wooded descent closes the basin behind the driver on the shore road.
  const southRidge = southBank.map(([x, z, at], i) => {
    const p = roadPoint(at, i === 0 ? -5.6 : -10);
    return { x, z, top: at === 0 ? [-50, dropAt(FORK_Z - 18) - 2, FORK_Z - 19] : [p.x, p.y - 1.2, p.z] };
  });
  land.surface(72, 5, (u, v) => {
    const span = u * (southRidge.length - 1);
    const index = Math.min(southRidge.length - 2, Math.floor(span));
    const [a, b] = [southRidge[index], southRidge[index + 1]];
    const t = span - index;
    const { lerp } = MathUtils;
    const crown = Math.sin(Math.PI * u) * (2.6 + 1.5 * Math.sin(47 * u) + 0.9 * Math.sin(119 * u));
    return [lerp(lerp(a.x, b.x, t), lerp(a.top[0], b.top[0], t), v),
      lerp(LAKE_LEVEL - 1, lerp(a.top[1], b.top[1], t) + crown, v),
      lerp(lerp(a.z, b.z, t), lerp(a.top[2], b.top[2], t), v)];
  }, { uvAt: (u, v) => [WIDE + 1 + u, v] });
  add(land.build(), picture(1, `
    if (at.x > ${WIDE}.0) {
      float flecks = texture2D(grit, vThere.xz * 0.13 + vec2(0.0, vThere.y * 0.18)).r;
      float canopy = smoothstep(0.11, 0.55, at.y + (flecks - 0.5) * 0.28);
      diffuseColor.rgb = mix(vec3(0.12, 0.10, 0.082), vec3(0.040, 0.062, 0.058), canopy) * (0.4 + 1.1 * flecks);
    } else {
      vec4 there = onSheet(at);
      if (there.a < 0.5 || at.y < ${FIRST + 1}.0) discard;
      diffuseColor.rgb = there.rgb;
    }`, true), 8);

  // The same world-space shoreline meets the road on the east and the projected crater wall on the west.
  const edge: Vector2[] = [];
  const mark = (x: number, z: number) => edge.push(new Vector2(x, z));
  for (let x = from; x < join; x += 14) {
    const p = rimFoot(x);
    mark(p.x, p.z);
  }
  const head = rimFoot(join);
  mark(head.x, head.z);
  mark(186, -1630);
  for (let at = CAMPGROUND_TURN; at > DESCENT - 112; at -= 8) {
    const p = roadPoint(at, -5.6);
    mark(p.x, p.z);
  }
  for (const [x, z] of southBank.slice(0, -1)) mark(x, z);
  for (const [x, z] of westBank.slice(1).reverse()) mark(x, z);
  const water = new BufferGeometry();
  water.setAttribute('position', new Float32BufferAttribute(edge.flatMap(({ x, y }) => [x, LAKE_LEVEL, y]), 3));
  water.setAttribute('uv', new Float32BufferAttribute(edge.flatMap(() => [0, 0]), 2));
  water.setIndex(ShapeUtils.triangulateShape(edge, []).flat());
  add(water, picture(0, `
    float near = clamp((at.y - 183.0) / 200.0, 0.0, 1.0);
    vec2 ripple = texture2D(grit, vThere.xz * vec2(0.011, 0.05) + time * vec2(0.004, 0.011)).rb + texture2D(grit, vThere.xz * vec2(0.021, 0.033) - time * vec2(0.006, 0.008)).br - 1.0;
    vec4 there = onSheet(at + ripple * vec2(1.5, 3.5) * near);
    float photo = smoothstep(0.7, 0.97, there.a) * (1.0 - smoothstep(925.0, 1070.0, at.x)) * (1.0 - smoothstep(560.0, 640.0, at.y));
    float eyeAngle = abs(normalize(cameraPosition - roadOffset - vThere).y);
    float sky = 1.0 - eyeAngle;
    vec3 local = mix(vec3(0.034, 0.067, 0.108), vec3(0.125, 0.183, 0.277), sky * sky);
    photo *= smoothstep(0.055, 0.22, eyeAngle);
    diffuseColor.rgb = mix(local, there.rgb, photo) * (1.0 + (ripple.x + ripple.y) * 0.14);
    diffuseColor.rgb += vec3(0.36, 0.39, 0.49) * night * pow(max(0.0, ripple.y + 0.29), 3.0);`), 7);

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
  addBluff(area, paints);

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

/** The washout below the lookout's barricade. The road leaves by the wooded shoulder above it. */
function addBluff(area: Area, paints: Paints) {
  const bluff = new Builder();
  bluff.surface(20, 6, (u, v) => {
    const x = -65 + u * 65;
    const edge = FORK_Z - 15 + Math.min(4, Math.abs(x + 15) * 0.12);
    return [x - v * 8, dropAt(edge) - 27 * v + Math.sin(x * 0.83) * Math.sin(v * 20) * v, edge - 23 * v];
  }, { uvAt: (u, v) => [u * 5, v * 2], color: 0xc5ac92 });
  area.scene.add(new Mesh(bluff.build(), paints.road({ map: PICTURES.rock })));
}
