import { settings } from './settings';
import { Color, Mesh, PerspectiveCamera, Quaternion, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget, type BufferGeometry, type IUniform, type Texture } from 'three';
import type { Area } from './area';

/** Degrees that the picture is high and wide. The rest is the edge of the picture, smeared out. */
const [HIGH, WIDE] = [70, 104];
const SIZE = [512, 288];
/** Seconds after the player arrives: then everything stands in its place. A second mirror waits, so that no frame has to draw two pictures. */
const [WHEN, LATER] = [0.4, 0.35];
const waiting = new WeakMap<Area, number>();
const lastShot = new WeakMap<Area, number>();
const SHIFTS = 0.4;

const slope = (degrees: number) => Math.tan((degrees * Math.PI) / 360);

interface RoadView {
  road: Texture;
  trees: Texture;
  wheat: Texture;
  forestAt: number;
  eye: Vector3;
  level: IUniform<number>;
  roadShift: Vector2;
  haze: Color;
  light: IUniform<Color>;
}

const roads = new WeakMap<Area, RoadView>();
const mirrorRest = new WeakMap<Mesh, Quaternion>();

/** Uses the road behind the cab for any mirrors subsequently made in this area. */
export function roadMirrors(area: Area, view: RoadView) { roads.set(area, view); }

function roadGlass(geometry: BufferGeometry, view: RoadView, turned: number) {
  return new Mesh(geometry, new ShaderMaterial({
    uniforms: {
      road: { value: view.road }, trees: { value: view.trees }, wheat: { value: view.wheat },
      forestAt: { value: view.forestAt }, eye: { value: view.eye }, level: view.level, roadShift: { value: view.roadShift },
      haze: { value: view.haze }, light: view.light, turned: { value: turned },
      neutral: { value: new Vector3(Math.sin(turned), 0, Math.cos(turned)) },
    },
    vertexShader: `
      uniform vec3 eye, neutral; uniform float turned; varying vec3 origin; varying vec2 ray;
      uniform vec2 roadShift;
      vec3 facing(vec3 n) {
        float c = cos(turned), s = sin(turned);
        return normalize(mat3(modelMatrix) * vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s));
      }
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vec3 middle = modelMatrix[3].xyz;
        vec3 center = reflect(normalize(middle - eye), normalize(mat3(modelMatrix) * neutral));
        vec3 way = reflect(normalize(world.xyz - cameraPosition), facing(normal));
        float along = dot(way.xz, center.xz);
        float side = dot(way.xz, vec2(center.z, -center.x));
        // Aim each mirror's center down the road. The curvature and the viewer's motion still move the view.
        ray = vec2(0.88 * atan(side, along) - (middle.x + roadShift.x) / 11.0, (way.y - center.y) * 0.94 - 0.073);
        origin = world.xyz;
        origin.xz += roadShift;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D road, trees, wheat;
      uniform float forestAt, level; uniform vec3 haze, light;
      varying vec3 origin; varying vec2 ray;

      float fieldAt(float z) { return smoothstep(forestAt - 3.0, forestAt + 3.0, z); }
      float fogAt(float distance) { return smoothstep(16.0, 150.0, distance); }

      vec3 treeline(vec3 seen, vec3 sky, float ground, float side, float outwards, float tall, float offset) {
        float across = max(abs(ray.x), 0.001);
        float wall = (outwards - side * origin.x) / across;
        float u = origin.z + wall + offset;
        // Stagger the trees along the verge and break up the height of the canopy.
        wall += (0.65 * sin(u * 0.27) + 0.33 * sin(u * 0.79)) / across;
        float z = origin.z + wall;
        float y = origin.y - level + wall * ray.y;
        if (wall <= 0.0 || wall >= min(ground, 150.0) || z >= forestAt + 3.0 || y >= tall + 1.8) return seen;
        u = z + offset + side * 9.1;
        float top = tall + 1.13 * sin(u * 0.27) + 0.65 * sin(u * 0.85);
        float v = y / top;
        vec4 woods = texture2D(trees, vec2(u / (tall * 2.55), clamp(1.0 - v, 0.005, 0.995)));
        float cover = smoothstep(0.32, 0.68, woods.a) * (1.0 - smoothstep(0.97, 1.0, v)) * (1.0 - fieldAt(z));
        vec3 shade = woods.rgb * light * mix(0.68, 0.96, smoothstep(0.0, 0.62, v));
        return mix(seen, mix(shade, sky, fogAt(wall)), cover);
      }

      void main() {
        vec3 sky = haze * (1.0 + 0.13 * smoothstep(0.0, 0.4, ray.y));
        float ground = ray.y < -0.001 ? (origin.y - level) / -ray.y : 180.0;
        vec2 at = origin.xz + vec2(ray.x, 1.0) * ground;
        float edge = abs(at.x);
        float wide = edge <= 5.8 ? edge : 4.2 + abs(mod(edge - 5.8, 3.2) - 1.6);
        vec3 dirt = texture2D(road, vec2(0.5 + sign(at.x) * wide / 12.0, at.y / 48.0)).rgb;
        float field = fieldAt(at.y);
        float verge = smoothstep(1.85, 4.35, edge);
        float shade = 0.89 + 0.11 * sin(at.y * 0.43 + sin(at.x * 0.91));
        vec3 brush = mix(vec3(0.67, 0.77, 0.55), vec3(1.65, 1.24, 0.66), field);
        dirt *= mix(vec3(1.0), brush * shade, verge);
        vec3 seen = mix(dirt * light, sky, fogAt(ground));

        float side = sign(ray.x);
        seen = treeline(seen, sky, ground, side, 11.5, 9.7, 5.6);
        seen = treeline(seen, sky, ground, side, 5.8, 6.5, 0.0);

        // The stalks at the verge stand in front of the continuous top of the field.
        float tops = ray.y < -0.001 ? (origin.y - level - 0.65) / -ray.y : 180.0;
        vec2 cropAt = origin.xz + vec2(ray.x, 1.0) * tops;
        float cover = smoothstep(3.9, 5.3, abs(cropAt.x)) * fieldAt(cropAt.y);
        float rows = 0.9 + 0.1 * sin(cropAt.x * 2.2 + sin(cropAt.y * 0.81));
        vec3 gold = vec3(0.43, 0.32, 0.15) * light * rows;
        seen = mix(seen, mix(gold, sky, fogAt(tops)), cover * (1.0 - fogAt(tops)));

        float wall = (3.9 - side * origin.x) / max(abs(ray.x), 0.001);
        float z = origin.z + wall;
        float y = origin.y - level + wall * ray.y;
        float u = z + side * 9.1;
        float tall = 1.0 + 0.085 * sin(u * 1.17) + 0.035 * sin(u * 4.6);
        vec2 stalk = vec2(u * 1.2 + 0.22 * sin(u * 1.3), 1.0 - y / tall);
        vec2 dx = dFdx(stalk) * 0.496;
        vec2 dy = dFdy(stalk) * 0.496;
        if (wall > 0.0 && wall < min(ground, 150.0) && z > forestAt - 3.0 && y < 1.12) {
          vec2 uv = vec2(0.002, 0.502) + vec2(fract(stalk.x), clamp(stalk.y, 0.0, 1.0)) * 0.496;
          vec4 crop = textureGrad(wheat, uv, dx, dy);
          cover = smoothstep(0.25, 0.65, crop.a) * (1.0 - smoothstep(0.96, 1.0, y / tall)) * fieldAt(z);
          vec3 stalks = mix(crop.rgb * light, sky, fogAt(wall));
          seen = mix(seen, stalks, cover);
        }
        gl_FragColor = vec4(seen * vec3(0.86, 0.89, 0.92), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
}

/** Twist the glass while keeping the moving road reflection aimed relative to its original housing. */
export function aimMirror(glass: Mesh<BufferGeometry, ShaderMaterial>, pitch: number, yaw: number) {
  if (!mirrorRest.has(glass)) mirrorRest.set(glass, glass.quaternion.clone());
  glass.rotation.set(pitch, yaw, 0, 'YXZ');
  const { neutral, turned } = glass.material.uniforms;
  if (neutral) neutral.value.set(Math.sin(turned.value), 0, Math.cos(turned.value)).applyQuaternion(glass.quaternion.clone().invert());
}

/**
 * A mirror takes a picture when seen and moved. Each point of the glass shows the
 * part of that picture that lies in the direction it reflects. So the view shifts as the player's head moves, but nothing in
 * it moves by itself. `turned` aims the glass to one side, in radians. Sideways the view shifts less than in a real mirror, and
 * `aside` pushes it over, so that the road and not the inside of the truck is seen from nearly everywhere.
 * On a road registered with `roadMirrors` the glass draws the moving view itself.
 */
export function mirror(area: Area, geometry: BufferGeometry, turned = 0, aside = 0): Mesh<BufferGeometry, ShaderMaterial> {
  const road = roads.get(area);
  if (road) return roadGlass(geometry, road, turned);
  const target = new WebGLRenderTarget(SIZE[0], SIZE[1], { colorSpace: SRGBColorSpace });
  target.texture.internalFormat = 'RGBA8';
  // Drawn exactly as for the headset's screen. Otherwise every material would need a second program just for this picture.
  Object.assign(target, { isXRRenderTarget: true });
  const material = new ShaderMaterial({
    uniforms: {
      behind: { value: target.texture }, ready: { value: 0 }, dim: { value: 1 }, aside: { value: aside }, turned: { value: turned },
      right: { value: new Vector3() }, up: { value: new Vector3() }, away: { value: new Vector3() }, wide: { value: new Vector2(slope(WIDE), slope(HIGH)) }, empty: { value: new Color(0.36, 0.39, 0.41) },
    },
    vertexShader: `
      uniform float turned; uniform float aside; uniform vec3 right; uniform vec3 up; uniform vec3 away; uniform vec2 wide; varying vec2 at;
      void main() {
        float c = cos(turned), s = sin(turned);
        vec3 facing = mat3(modelMatrix) * vec3(normal.x * c + normal.z * s, normal.y, normal.z * c - normal.x * s);
        vec4 world = modelMatrix * vec4(position, 1.0);
        // Worked out for each corner, not for each point of the picture: the glass is small and has many corners.
        vec3 way = reflect(normalize(world.xyz - cameraPosition), normalize(facing));
        float far = max(dot(way, away), 0.05);
        at = vec2(dot(way, right) / far * float(${SHIFTS}) + aside, dot(way, up) / far) / wide * 0.5 + 0.5;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D behind; uniform float ready; uniform float dim; uniform vec3 empty; varying vec2 at;
      void main() {
        vec3 seen = mix(empty, texture2D(behind, clamp(at, 0.002, 0.998)).rgb, ready);
        gl_FragColor = vec4(seen * vec3(0.86, 0.89, 0.92) * dim, 1.0);
      }`,
  });
  const glass = new Mesh(geometry, material);
  glass.name = 'mirror_glass';
  const { renderer, rig } = area.game.player;
  const before = waiting.get(area) ?? 0;
  waiting.set(area, before + 1);
  const camera = new PerspectiveCamera(HIGH, slope(WIDE) / slope(HIGH), 0.06, 700);
  const beforePose = new Vector3(Infinity, 0, 0);
  const beforeTurn = new Quaternion();
  const turn = new Quaternion();
  const reverse = new Quaternion(0, 1, 0, 0);
  let seen = -Infinity, last = -Infinity;
  const first = WHEN + before * LATER;
  const full = area.scene.userData.daylight || 1;
  const toward = new Vector3(), normal = new Vector3();
  glass.onBeforeRender = (_renderer, _scene, eye) => {
    toward.setFromMatrixPosition(eye.matrixWorld).sub(normal.setFromMatrixPosition(glass.matrixWorld));
    normal.setFromMatrixColumn(glass.matrixWorld, 2);
    if (!area.rooms.auxiliary && toward.dot(normal) > 0) seen = area.time;
    material.uniforms.dim.value = (area.scene.userData.daylight ?? 1) / full;
  };
  area.onUpdate((dt) => {
    const now = area.time;
    if (now < first || now - seen > dt + 0.001 || now - last < LATER * (settings.batterySaver ? 3 : 1)) return;
    glass.getWorldPosition(camera.position);
    glass.getWorldQuaternion(camera.quaternion);
    const rest = mirrorRest.get(glass);
    if (rest) camera.quaternion.multiply(turn.copy(glass.quaternion).invert()).multiply(rest);
    if (camera.position.distanceToSquared(beforePose) < 0.0004 && camera.quaternion.angleTo(beforeTurn) < 0.015) return;
    if (now - (lastShot.get(area) ?? -Infinity) < LATER) return;
    lastShot.set(area, now);
    beforePose.copy(camera.position);
    beforeTurn.copy(camera.quaternion);
    last = now;
    camera.quaternion.multiply(reverse);
    camera.updateMatrixWorld();
    const { right, up, away, ready } = material.uniforms;
    camera.matrixWorld.extractBasis(right.value, up.value, away.value);
    away.value.negate();
    const shown = rig.visible, visible = glass.visible, headset = renderer.xr.enabled, shownOn = renderer.getRenderTarget();
    area.rooms.auxiliary = true;
    rig.visible = glass.visible = renderer.xr.enabled = false;
    try {
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(area.scene, camera);
      ready.value = 1;
    } finally {
      renderer.setRenderTarget(shownOn);
      renderer.xr.enabled = headset;
      rig.visible = shown;
      glass.visible = visible;
      area.rooms.auxiliary = false;
    }
  });
  material.addEventListener('dispose', () => target.dispose());
  return glass;
}
