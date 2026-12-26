import { Color, Mesh, PerspectiveCamera, Quaternion, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderTarget, type BufferGeometry } from 'three';
import type { Area } from './area';

/** Degrees that the picture is high and wide. The rest is the edge of the picture, smeared out. */
const [HIGH, WIDE] = [70, 104];
const SIZE = [512, 288];
/** Seconds after the player arrives: then everything stands in its place. A second mirror waits, so that no frame has to draw two pictures. */
const [WHEN, LATER] = [0.4, 0.35];
const waiting = new WeakMap<Area, number>();
const SHIFTS = 0.4;

const slope = (degrees: number) => Math.tan((degrees * Math.PI) / 360);

/**
 * A mirror that costs almost nothing. One picture is taken of what is behind it, once, and each point of the glass shows the
 * part of that picture that lies in the direction it reflects. So the view shifts as the player's head moves, but nothing in
 * it moves by itself. `turned` aims the glass to one side, in radians. Sideways the view shifts less than in a real mirror, and
 * `aside` pushes it over, so that the road and not the inside of the truck is seen from nearly everywhere.
 * `userData.take` takes a new picture, for a truck that has driven on.
 */
export function mirror(area: Area, geometry: BufferGeometry, turned = 0, aside = 0): Mesh {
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
  const { renderer, rig } = area.game.player;
  const before = waiting.get(area) ?? 0;
  waiting.set(area, before + 1);
  const take = () => {
    const camera = new PerspectiveCamera(HIGH, slope(WIDE) / slope(HIGH), 0.06, 700);
    glass.getWorldPosition(camera.position);
    // A camera looks along its -z, and the glass faces along z.
    glass.getWorldQuaternion(camera.quaternion).multiply(new Quaternion(0, 1, 0, 0));
    camera.updateMatrixWorld();
    const { right, up, away, ready } = material.uniforms;
    camera.matrixWorld.extractBasis(right.value, up.value, away.value);
    away.value.negate();
    const [shown, headset, shownOn] = [rig.visible, renderer.xr.enabled, renderer.getRenderTarget()];
    rig.visible = glass.visible = renderer.xr.enabled = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(area.scene, camera);
    renderer.setRenderTarget(shownOn);
    renderer.xr.enabled = headset;
    rig.visible = shown;
    glass.visible = true;
    ready.value = 1;
  };
  glass.userData.take = take;
  void area.wait(WHEN + before * LATER).then(take);
  const full = area.scene.userData.daylight || 1;
  area.onUpdate(() => { material.uniforms.dim.value = (area.scene.userData.daylight ?? 1) / full; });
  material.addEventListener('dispose', () => target.dispose());
  return glass;
}
