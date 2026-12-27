import { Color, Mesh, MeshBasicMaterial, SRGBColorSpace, TextureLoader, Vector3 } from 'three';
import { Builder } from '../../engine/build';
import type { Area } from '../../engine/area';
import type { V3 } from '../../engine/shapes';
import { widowFigure, widowUV } from './widowFigure';
import atlas from './widow.webp?url';

export const MUSIC = { name: 'trailer_b', number: 1, window: 0 };

const WOOD = widowUV(408, 610, 252, 384);
const plain = () => widowUV(1000, 1000)(0, 0);
const BACK = -2.23;
const FLOOR = -1.265;
const CEILING = .81;
const HALF = .72;
const LAMP: V3 = [.48, .65, -1.78];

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
      if (${trim ? 'pointDepth < -0.011' : 'true'}) {
        vec3 hit = mix(eye, point, eyeDepth / max(0.00001, eyeDepth - pointDepth));
        if (any(greaterThan(abs(vec2(dot(hit, widowRight), hit.y)), widowHalf))) discard;
      }
    `);
  };
}

export function addWidowRoom(area: Area, middle: Vector3, turn: number, w: number, h: number) {
  const map = new TextureLoader().load(atlas);
  map.colorSpace = SRGBColorSpace;
  const room = area.group(middle.toArray(), turn);
  room.name = 'widow_room';
  const b = new Builder(plain);
  const panel = (a: V3, c: V3, d: V3, e: V3, color = 0xffffff) => b.quad([a, c, d, e], { color, uvAt: WOOD });
  const [l, r, f, t, z] = [-HALF, HALF, FLOOR, CEILING, -.04];
  b.surface(20, 16, (u, v) => [l + (r - l) * u, f + (t - f) * v, BACK], { uvAt: WOOD });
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
  for (const [x, y, width, height, u, v, pw, ph] of [
    [-.46, .35, .30, .385, 408, 4, 216, 278],
    [ .43, .36, .40, .334, 632, 4, 352, 294],
    [-.47, -.031, .39, .323, 632, 306, 352, 292],
    [ .45, -.018, .287, .388, 408, 306, 216, 292],
  ]) {
    b.box([width, height, .022], [x, y, BACK + .013], { color: 0x634221 });
    const front = BACK + .025;
    b.quad([[x-width/2, y-height/2, front], [x+width/2, y-height/2, front],
      [x+width/2, y+height/2, front], [x-width/2, y+height/2, front]], { uvAt: widowUV(u, v, pw, ph) });
  }
  b.rod(.014, .12, [.48, .775, -1.78], { color: 0xbd8b4c, sides: 8 });
  const shadeStart = b.corners;
  b.lathe([[.117, 0], [.115, .009], [.066, .147], [.062, .147], [.106, .01], [.117, 0]],
    [.48, .59, -1.78], { color: 0xffdcad, sides: 20 });
  let corner = 0;
  b.shade((p, n) => {
    const i = corner++;
    if (i >= shadeStart) return new Color(3.0, 2.0, 1.12);
    if (i >= trimStart && i < trimEnd) return new Color(.21, .22, .25);
    const to = p.clone().set(LAMP[0] - p.x, LAMP[1] - p.y, LAMP[2] - p.z);
    const distance = to.length();
    const light = .40 + 1.30 * Math.max(.14, to.normalize().dot(n)) / (.39 + distance * distance);
    return new Color(light, light * .8, light * .61);
  });
  const interior = new Mesh(b.build(), new MeshBasicMaterial({ map, vertexColors: true }));
  throughPane(interior.material, middle, turn, w, h, true);
  room.add(interior);
  const figure = widowFigure(map);
  throughPane(figure.mesh.material, middle, turn, w, h, false);
  figure.mesh.position.set(-.065, FLOOR, -1.03);
  room.add(figure.mesh);
  figure.dance(0);
  let time = 0;
  area.onUpdate((dt) => {
    time += dt;
    const near = area.game.player.head().distanceToSquared(middle) < 25 * 25;
    figure.mesh.visible = near;
    if (near) figure.dance(time);
  });
}
