import { Color, Mesh, MeshBasicMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import { Builder } from '../../engine/build';
import type { Area } from '../../engine/area';
import type { V3 } from '../../engine/shapes';
import { widowFigure, widowUV, type Camper } from './widowFigure';
import atlas from './widow.webp?url';

export { MUSIC } from './layout';

const WOOD = widowUV(408, 610, 252, 384);
const plain = () => widowUV(1000, 1000)(0, 0);
const BACK = -2.43;
const CEILING = .81;
const map = new TextureLoader().load(atlas);
map.colorSpace = SRGBColorSpace;

/** Clip rays at the cut in the shell. cameraPosition is supplied separately for each XR eye. */
function throughPane(material: MeshBasicMaterial, middle: Vector3, turn: number, w: number, h: number, trim: boolean) {
  material.userData.shines = true; // The atlas and vertex colours already carry the trailer light.
  const angle = turn * Math.PI / 180;
  const outward = new Vector3(Math.sin(angle), 0, Math.cos(angle));
  const right = new Vector3(Math.cos(angle), 0, -Math.sin(angle));
  const cut = middle.clone().addScaledVector(outward, -.03);
  material.customProgramCacheKey = () => (trim ? 'widow-room' : 'widow-figure');
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      widowCut: { value: cut }, widowOut: { value: outward },
      widowRight: { value: right }, widowHalf: { value: [w, h] },
    });
    shader.vertexShader = 'varying vec3 widowWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      widowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader = `
      varying vec3 widowWorld;
      uniform vec3 widowCut, widowOut, widowRight;
      uniform vec2 widowHalf;
    ` + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `
      #include <clipping_planes_fragment>
      vec3 eye = cameraPosition - widowCut;
      vec3 point = widowWorld - widowCut;
      float eyeDepth = dot(eye, widowOut);
      float pointDepth = dot(point, widowOut);
      if (eyeDepth <= 0.0) discard;
      ${trim ? '' : 'if (abs(dot(eye - point, widowRight)) > 1.5 * (eyeDepth - pointDepth)) discard;'}
      if (${trim ? 'pointDepth < -0.011' : 'true'}) {
        vec3 hit = mix(eye, point, eyeDepth / max(0.00001, eyeDepth - pointDepth));
        if (any(greaterThan(abs(vec2(dot(hit, widowRight), hit.y)), widowHalf))) discard;
      }
    `);
  };
}

export function* addWidowRoom(area: Area, middle: Vector3, turn: number, w: number, h: number, who: Camper | false) {
  const dancing = !!who;
  const neighbor = who === 'neighbor';
  // His window is higher in the wall.
  const FLOOR = neighbor ? -1.4 : -1.265;
  const room = area.group(middle.toArray(), turn);
  room.name = neighbor ? 'neighbor_room' : dancing ? 'widow_room' : 'widow_bedroom';
  const b = new Builder(plain);
  const panel = (a: V3, c: V3, d: V3, e: V3, color = 0xffffff) => b.quad([a, c, d, e], { color, uvAt: WOOD });
  const [l, r, f, t, z] = neighbor ? [-1.2, 1.45, FLOOR, CEILING, -.04] : dancing ? [-.78, 1.37, FLOOR, CEILING, -.04] : [-1.55, 1.35, FLOOR, CEILING, -.04];
  panel([l, f, BACK], [r, f, BACK], [r, t, BACK], [l, t, BACK]);
  panel([l, f, z], [l, f, BACK], [l, t, BACK], [l, t, z], 0xd8c5ad);
  panel([r, f, BACK], [r, f, z], [r, t, z], [r, t, BACK], 0xd8c5ad);
  panel([l, f, z], [r, f, z], [r, f, BACK], [l, f, BACK], 0x997b67);
  panel([l, t, BACK], [r, t, BACK], [r, t, z], [l, t, z], 0xd1bcaa);
  // The exterior skin supplies the front wall. Solid trim lines its cut and carries the central mullion.
  const trimStart = b.corners;
  for (const s of [-1, 1]) {
    b.box([.034, h * 2 + .05, .054], [s * (w + .009), 0, -.007], { color: 0x66635d });
    b.box([w * 2, .031, .054], [0, s * (h + .007), -.007], { color: 0x77736b });
  }
  b.box([.028, h * 2, .04], [.055, 0, -.008], { color: 0x625d52 });
  const trimEnd = b.corners;
  const pictures = neighbor ? [] : dancing ? [
    [-.53, .26, .27, .348, 408, 4, 216, 278],
    [-.52, -.10, .34, .284, 632, 4, 352, 294],
  ] : [
    [-.43, .24, .287, .388, 408, 306, 216, 292],
    [ .33, .24, .39, .323, 632, 306, 352, 292],
  ];
  for (const [x, y, width, height, u, v, pw, ph] of pictures) {
    b.box([width, height, .022], [x, y, BACK + .013], { color: 0x634221 });
    const front = BACK + .025;
    b.quad([[x-width/2, y-height/2, front], [x+width/2, y-height/2, front],
      [x+width/2, y+height/2, front], [x-width/2, y+height/2, front]], { uvAt: widowUV(u, v, pw, ph) });
  }
  if (dancing) {
    // The opposite window is 40 cm nearer the partition than this one.
    b.box([1.21, .74, .033], [.40, 0, BACK + .028], { color: 0x9e6d49 });
    for (const side of [-1, 1]) {
      b.surface(24, 5, (u, v) => {
        const x = .40 + side * .587 * (side < 0 ? 1 - u : u);
        const fold = Math.cos((x - .40) * 58) * (.015 + .007 * (1 - v));
        return [x, .69 * (v - .5), BACK + .071 + fold + (side > 0 ? .008 : 0)];
      }, { color: 0x745049 });
    }
  } else {
    // The raised bed platform leaves room beneath it for storage.
    const top = -.52;
    b.box([1.46, top - f - .11, 1.78], [-.14, (f + top - .11) / 2, -1.43], { color: 0x68442e });
    b.box([1.46, .15, 1.78], [-.14, top - .055, -1.43], { color: 0xe4d8c1 });
    b.box([1.49, .45, .06], [-.14, top + .05, -2.35], { color: 0x68442e });
    for (const [x, pillow] of [[-.51, 0xd8cdb7], [.23, 0xf1e7d3]]) {
      b.box([.56, .07, .32], [x, top + .05, -2.11], { color: pillow });
    }
    b.box([1.47, .075, 1.22], [-.14, top, -1.18], { color: 0x9b7967 });
    b.box([.74, .035, .15], [-.51, top + .05, -1.72], { color: 0xd2baa2 });
    b.box([.73, .075, .21], [.23, top, -1.88], { color: 0x9b7967 });
    b.box([.12, .22, .14], [.76, -.43, -2.04], { color: 0x765038 });
    b.rod(.024, .36, [.76, -.14, -2.04], { color: 0xa97643, sides: 8 });
    for (const x of [-.71, -.43, -.14, .15, .43]) {
      b.box([.012, .005, 1.06], [x, top + .04, -1.10], { color: 0xac8a73 });
    }
  }
  yield;
  const lamp: V3 = dancing ? [.47, .64, -1.87] : [.76, .15, -2.04];
  const [lx, ly, lz] = lamp;
  if (dancing) b.rod(.014, .12, [lx, ly + .125, lz], { color: 0xbd8b4c, sides: 8 });
  const shadeStart = b.corners;
  b.lathe([[.117, 0], [.115, .009], [.066, .147], [.062, .147], [.106, .01], [.117, 0]],
    [lx, ly - .06, lz], { color: 0xffdcad, sides: 12 });
  let corner = 0;
  b.shade((p, n) => {
    const i = corner++;
    if (i >= shadeStart) return new Color(3.0, 2.0, 1.12);
    if (i >= trimStart && i < trimEnd) return new Color(.21, .22, .25);
    const to = p.clone().set(lx - p.x, ly - p.y, lz - p.z);
    const distance = to.length();
    const light = .40 + 1.30 * Math.max(.14, to.normalize().dot(n)) / (.39 + distance * distance);
    return new Color(light, light * .8, light * .61);
  });
  const interior = new Mesh(b.build(), new MeshBasicMaterial({ map, vertexColors: true }));
  throughPane(interior.material, middle, turn, w, h, true);
  room.add(interior);
  const rooms = area.rooms;
  const section = rooms.add([l, f, BACK], [r, t, 0], room);
  rooms.portal(section, rooms.outside, [-w, -h, 0], [w, h, 0], room);
  rooms.track(interior, section);
  if (!dancing) return;
  yield;
  const figure = widowFigure(who);
  throughPane(figure.material, middle, turn, w, h, false);
  figure.mesh.position.set(neighbor ? .36 : .13, FLOOR, -1.07);
  room.add(figure.mesh);
  figure.dance(0);
  // The moving figure stays in the apparent room behind this pane.
  rooms.track(figure.mesh, section, true);
  const started = area.time;
  area.onPreview(() => { figure.mesh.visible = area.eyes().distanceToSquared(middle) < 25 * 25; });
  let drawn = -1;
  rooms.onDraw(figure.mesh, () => {
    if (drawn !== area.time) { drawn = area.time; figure.dance(area.time - started); }
  });
}
