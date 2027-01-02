import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, MeshBasicMaterial, ShapeUtils, Vector2, Vector3, type IUniform } from 'three';
import type { Area, V3 } from '../../engine/area';
import { Builder } from '../../engine/build';
import { dropAt, groundAt } from './layout';
import { AT_LAKE, bankWidth, SHORE_END, DESCENT, FORK_Z, LAKE_LEVEL, roadPoint } from './shoreRoute';
import { change } from '../../engine/shaders';
import { type Paints } from './paints';
import { PICTURES } from './pictures';

/**
 * The original camera in docs/art_reference/02.crater lake overview.jpeg fixes the shore and island positions.
 * The water and crater rim have their own geometry and dusk colours.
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

const basinDepth = `
  float depth = gl_Position.w;
  if (depth > 120.0) {
    float distance = depth - 120.0;
    float compressed = 120.0 + 70.0 * distance / (70.0 + distance);
    gl_Position.z = -projectionMatrix[2][2] * depth + projectionMatrix[3][2] * depth / compressed;
  }`;

/** The lake with its island and its town at dusk, seen from the end of the road. Hidden in the haze until `clear`. */
export function addLake(area: Area, paints: Paints) {
  const shown: IUniform<number> = { value: 0 };
  /** Keep the distant basin inside the clip plane while preserving its depth order. */
  /** 1: the woods hide all of it, and it may go. */
  const gone = { value: 0 };
  const basin = (layer: number, paint: string) => {
    const material = new MeshBasicMaterial({ map: layer === 2 ? PICTURES.lake : null, vertexColors: layer === 1, fog: false, side: 2 });
    change(material, `lake ${layer}`, { shown, gone, night: paints.night, time: paints.time, grit: { value: PICTURES.grit }, haze: { value: area.scene.fog!.color }, roadOffset: { value: area.scene.position } }, {
      head: 'uniform vec3 roadOffset;',
      varying: 'varying vec3 vThere; varying vec2 vPicture;',
      after: `vPicture = uv; vThere = (modelMatrix * vec4(transformed, 1.0)).xyz - roadOffset;
${basinDepth}`,
      paintHead: 'uniform float shown; uniform float gone; uniform float night; uniform float time; uniform sampler2D grit; uniform vec3 haze; uniform vec3 roadOffset;',
      paint: `if (gone > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < gone) discard;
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
  const [from, join, to] = [-1050, 934, 1850];
  const footRow = (x: number) => x < 0
    ? 266 + 8 * Math.sin(-x * 0.004)
    : line(SHORE, x) + 4;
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
  // Lay the two ridgelines back from the same shore, so the gullies run down into the basin.
  const westFar = Math.hypot(west.x - EYE.x, west.z - EYE.z);
  const westWay = Math.atan2(west.x - EYE.x, -(west.z - EYE.z));
  const ring = (u: number) => {
    const way = westWay - MathUtils.degToRad(105) * u;
    const far = westFar * (1 - 0.72 * MathUtils.smoothstep(u, 0, 1));
    return { x: EYE.x + Math.sin(way) * far, z: EYE.z - Math.cos(way) * far };
  };
  const { lerp, smoothstep } = MathUtils;
  // Continue behind the east bank and join the west slope behind the lookout.
  const eastEnd = rimFoot(to);
  const eastWay = Math.atan2(eastEnd.x - EYE.x, EYE.z - eastEnd.z);
  const eastFar = Math.hypot(eastEnd.x - EYE.x, eastEnd.z - EYE.z);
  const eastRing = (u: number) => {
    const way = lerp(eastWay, westWay + MathUtils.degToRad(255), u);
    const far = lerp(eastFar, westFar * 0.28, smoothstep(u, 0, 1));
    return { x: EYE.x + Math.sin(way) * far, z: EYE.z - Math.cos(way) * far };
  };
  // The high points, shoulders and saddles of the crater. Angles are from the lookout.
  const crest = [[-155, 0.025], [-118, 0.065], [-92, 0.089], [-77, 0.073], [-69, 0.125], [-56, 0.205],
    [-49, 0.174], [-46, 0.187], [-42, 0.14], [-32, 0.126], [-23, 0.095], [-19, 0.112],
    [-12, 0.099], [-1, 0.087], [10, 0.119], [19, 0.104], [27, 0.129], [31, 0.151],
    [36, 0.137], [52, 0.104], [71, 0.127], [100, 0.088]];
  const crestAt = (angle: number) => {
    const next = crest.findIndex(([at]) => at > angle);
    const i = next < 0 ? crest.length - 2 : Math.max(next - 1, 0);
    const [[a, lo], [b, hi]] = [crest[i], crest[i + 1]];
    return lerp(lo, hi, smoothstep(angle, a, b) * 0.57 + MathUtils.clamp((angle - a) / (b - a), 0, 1) * 0.43);
  };
  const drawRim = (columns: number, base: (u: number) => { x: number; z: number }, rear: boolean) => {
    const first = land.corners;
    // Continue the wall below the basin so oblique views cannot see under its toe.
    const altitudeAt = (v: number) => Math.max(0, (20 * v - 1) / 19);
    land.surface(columns, 20, (u, row) => {
      const v = altitudeAt(row);
      const { x, z } = base(u);
      const dx = x - EYE.x, dz = z - EYE.z;
      const distance = Math.hypot(dx, dz);
      const angle = MathUtils.radToDeg(Math.atan2(dx, -dz));
      const a = angle * 0.138;
      const peak = rear
        ? crestAt(angle - 12) * 0.58 + 0.094 + 0.047 * Math.sin(a * 0.76 + 2) + 0.015 * Math.sin(a * 2.7)
        : crestAt(angle);
      const spurs = Math.sin(a * 2.1 + 0.42 * Math.sin(a * 3.8)) + 0.3 * Math.sin(a * 6.8 + 0.4);
      const channel = a * 2.9 + 1.3 * Math.sin(a * 0.9) + 1.1 * Math.sin(a * 1.4 + v * 4);
      const gully = Math.sin(channel) + smoothstep(v, 0.24, 0.72) * 0.36 * Math.sin(2 * channel + v * 7);
      const reach = v * (126 + 39 * Math.sin(a) + 16 * spurs) + (rear ? 390 + 82 * Math.sin(a * 0.61) : 0);
      const behind = smoothstep(Math.abs(angle), 90, 150);
      const height = (distance + reach) * (peak * (1 - 0.84 * behind) + 0.0065 * spurs + 0.0027 * gully);
      const rise = v ** (0.8 + 0.25 * Math.sin(a * 1.14)) * Math.max(0, height + EYE.y - LAKE_LEVEL - 54 * behind);
      const folds = Math.sin(Math.PI * v) * (6.5 * spurs + 5.8 * gully);
      return [x + dx * reach / distance, LAKE_LEVEL - 2 + rise + folds - 160 * Math.max(0, 1 - 20 * row), z + dz * reach / distance];
    }, { uvAt: (_, v) => [rear ? 1 : 0, altitudeAt(v)] });
    land.shade((_, n) => 0.94 + 0.14 * Math.abs(n.x * 0.63 + n.y * 0.41 + n.z * 0.66), first);
  };
  for (const rear of [false, true]) {
    drawRim(110, u => ring(1 - u), rear);
    drawRim(140, u => rimFoot(lerp(from, to, u)), rear);
    drawRim(40, eastRing, rear);
  }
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
  }, { uvAt: () => [-1, 0] });
  // The bluff starts at the same outer column as the road and ends below the waterline.
  const bluff = new Builder();
  bluff.surface(148, 7, (u, v) => {
    const station = u * (DESCENT - 112);
    const p = roadPoint(station, -bankWidth(station, true));
    let i = southBank.findIndex(([, , at]) => station >= at);
    i = Math.max(1, i);
    const [[ax, az, from], [bx, bz, to]] = [southBank[i - 1], southBank[i]];
    const t = (from - station) / (from - to);
    const { lerp } = MathUtils;
    const x = lerp(p.x - 0.12, lerp(ax, bx, t), v);
    const z = lerp(p.z, lerp(az, bz, t), v);
    const folds = 1.4 * Math.sin(station * 0.09 + v * 5) + 0.7 * Math.sin(station * 0.23 - v * 6);
    const y = lerp(groundAt(p.x, p.z) - 0.12, LAKE_LEVEL - 2, v) + folds * Math.sin(Math.PI * v);
    return [x, y, z];
  }, { uvAt: (u, v) => [u * 125, v * 7], color: 0x94887a, tintAt: (u, v) => 0.72 + 0.19 * v + 0.09 * Math.sin(u * 82 + v * 5) });
  const bank = add(bluff.build(), paints.road({ map: PICTURES.rock }), 0);
  bank.frustumCulled = true;
  bank.name = 'Shore bluff';

  add(land.build(), basin(1, `
    float rear = step(0.5, vPicture.x);
    float altitude = vPicture.y;
    vec2 place = vThere.xz;
    float angle = atan(place.x - (${EYE.x}), -(place.y - (${EYE.z})));
    // Slope coordinates keep the grain from stretching on near-vertical faces.
    vec2 face = vec2(angle, altitude);
    vec3 broad = texture2D(grit, face * vec2(4.4, 0.84) + rear * 0.37).rgb;
    vec3 fine = texture2D(grit, face * vec2(15.0, 3.1) + broad.rg * 0.14).rgb;
    // Tributaries diverge uphill. Broken rock and talus soften the edges of the cuts.
    float bend = sin(angle * 13.0 + altitude * 5.5);
    float course = angle * 53.0 + bend * 1.6 + broad.r * 2.0;
    float width = 0.14 + 0.25 * broad.b + 0.12 * (1.0 - altitude);
    float mainCut = 1.0 - smoothstep(0.04, width, abs(sin(course)));
    float fork = smoothstep(0.23, 0.84, altitude) * (0.6 + 0.8 * broad.g);
    float sideCut = (1.0 - smoothstep(0.03, width * 0.7, abs(sin(course + fork))))
      * smoothstep(0.23, 0.52, altitude);
    float ravine = max(mainCut, sideCut * 0.78) * smoothstep(0.22, 0.63, fine.r) * smoothstep(0.08, 0.32, altitude);
    float fan = (1.0 - smoothstep(0.1, width + 0.32, abs(sin(course + 0.16))))
      * smoothstep(0.08, 0.26, altitude) * (1.0 - smoothstep(0.30, 0.62, altitude));
    float bare = smoothstep(0.17, 0.65, altitude + (broad.g - 0.5) * 0.88 + fan * 0.26);
    vec3 stone = mix(vec3(0.060, 0.077, 0.099), vec3(0.132, 0.151, 0.167), broad.r * 0.55 + fine.g * 0.45);
    stone = mix(stone, vec3(0.054, 0.064, 0.078), ravine * 0.73);
    vec3 scree = mix(vec3(0.115, 0.111, 0.102), vec3(0.205, 0.187, 0.160), fine.b);
    stone = mix(stone, scree, fan * smoothstep(0.27, 0.73, fine.g));
    vec3 forest = mix(vec3(0.020, 0.031, 0.024), vec3(0.047, 0.060, 0.043), broad.b);
    vec3 slope = mix(forest, stone, bare) * vColor.rgb * (0.79 + 0.39 * fine.r);
    float distanceHaze = smoothstep(420.0, 2100.0, distance(cameraPosition - roadOffset, vThere));
    float mist = 0.11 + 0.24 * distanceHaze + 0.29 * rear;
    vec3 air = mix(vec3(0.098, 0.123, 0.171), haze * 0.9, 0.55);
    diffuseColor.rgb = mix(slope, air, mist);`), 8).name = 'Crater rim';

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
  const shore = roadPoint(SHORE_END, -5.6);
  mark(shore.x - 96, shore.z - 97);
  mark(shore.x - 41, shore.z - 25);
  mark(shore.x - 16, shore.z - 8);
  for (let at = SHORE_END; at > DESCENT - 112; at -= 8) {
    const p = roadPoint(at, -5.6);
    mark(p.x, p.z);
  }
  for (const [x, z] of southBank.slice(0, -1)) mark(x, z);
  for (const [x, z] of westBank.slice(1).reverse()) mark(x, z);
  const water = new BufferGeometry();
  water.setAttribute('position', new Float32BufferAttribute(edge.flatMap(({ x, y }) => [x, LAKE_LEVEL, y]), 3));
  water.setAttribute('uv', new Float32BufferAttribute(edge.flatMap(() => [0, 0]), 2));
  water.setIndex(ShapeUtils.triangulateShape(edge, []).flat());
  add(water, basin(0, `
    vec2 flow = vThere.xz;
    float longWave = texture2D(grit, flow * vec2(0.008, 0.087) + time * vec2(0.003, 0.011)).r - 0.5;
    float shortWave = texture2D(grit, flow * vec2(0.027, 0.13) - time * vec2(0.006, 0.008)).g - 0.5;
    float grazing = 1.0 - abs(normalize(cameraPosition - roadOffset - vThere).y);
    vec3 local = mix(vec3(0.030, 0.064, 0.104), vec3(0.100, 0.142, 0.205), grazing * grazing);
    diffuseColor.rgb = local * (1.0 + (longWave + shortWave * 0.54) * 0.20);
    diffuseColor.rgb += vec3(0.018, 0.022, 0.034) * night * max(0.0, longWave);`), 7).name = 'Lake water';

  const island = new Builder();
  island.surface(40, 5, (u, v) => {
    const x = CUT[0] + (CUT[2] - CUT[0]) * u;
    const foot = line(ISLAND, x) + 3;
    const far = onWater(x, foot).distanceTo(EYE) * (1 + 0.16 * v);
    return through(x, foot + (CUT[1] - foot) * v).multiplyScalar(far).add(EYE).toArray() as V3;
  });
  const rows = Math.round(((LAST - FIRST) * SHEET[0]) / WIDE) + 4;
  add(island.build(), basin(2, `
    vec3 way = vThere - vec3(${EYE.toArray().map(n => n.toFixed(3)).join()});
    float deep = max(0.01, -way.z * ${Math.cos(DOWN).toFixed(6)} - way.y * ${Math.sin(DOWN).toFixed(6)});
    float up = way.y * ${Math.cos(DOWN).toFixed(6)} - way.z * ${Math.sin(DOWN).toFixed(6)};
    vec2 at = vec2(${MIDDLE_X}.0 + ${FOCAL}.0 * way.x / deep, ${MIDDLE_Y}.0 - ${FOCAL}.0 * up / deep);
    vec2 spot = (at - vec2(${CUT[0]}.0, ${CUT[1]}.0)) * ${(SHEET[0] / WIDE).toFixed(6)} + vec2(0.0, ${rows}.0);
    vec4 there = texture2D(map, spot / vec2(${SHEET.join('.0,')}.0));
    if (there.a < 0.5 || at.x < ${CUT[0] + 1}.0 || at.x > ${CUT[2] - 1}.0 || at.y < ${CUT[1] + 1}.0) discard;
    diffuseColor.rgb = there.rgb;`), 9);

  addBoats(area, shown);

  return {
    fade(part: number) { gone.value = part; },
    /** The haze lifts. */
    clear() { void area.animate(3.5, (part) => { shown.value = part * part * (3 - 2 * part); }); },
  };
}

/** Three boats with a lamp each, on their way home. Far off, so only their dark shape, the lamp and its light on the water show. */
function addBoats(area: Area, shown: IUniform<number>) {
  const dark = new MeshBasicMaterial({ vertexColors: true, fog: false, side: 2 });
  const light = new MeshBasicMaterial({ vertexColors: true, fog: false, side: 2, blending: AdditiveBlending, transparent: true, depthWrite: false });
  const layered = (material: MeshBasicMaterial, layer: number) => change(material, `boat ${layer}`, {}, { after: basinDepth });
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
