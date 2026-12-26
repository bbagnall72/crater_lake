import { CustomBlending, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { Area } from '../../engine/area';
import { SUN } from './models/light';
import { PICTURES } from './pictures';

const FAR = 232;
/** Half the size of the piece of sky with the moon in its middle, and half the width of the moon, in metres at that distance. */
const [HALF, MOON] = [64, 5.6];

/** The full moon with its glow, and thin clouds that drift across it. They are only near the moon, whose light makes them visible. */
export function addMoon(area: Area) {
  const paint = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: { moon: { value: PICTURES.moon }, clouds: { value: PICTURES.clouds }, time: { value: 0 } },
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform sampler2D moon; uniform sampler2D clouds; uniform float time; varying vec2 vAt;
      void main() {
        float out_ = length(vAt);
        float disc = smoothstep(${MOON.toFixed(1)}, ${(MOON - 0.12).toFixed(2)}, out_);
        vec3 face = texture2D(moon, vec2(0.5 + vAt.x / ${(MOON * 2.02).toFixed(3)}, 0.5 - vAt.y / ${(MOON * 2.02).toFixed(3)})).rgb;
        face = pow(face, vec3(1.15)) * vec3(3.0, 2.35, 1.35);
        float beside = max(0.0, out_ - ${MOON.toFixed(1)});
        float edge = smoothstep(${HALF.toFixed(1)}, ${(HALF * 0.35).toFixed(1)}, out_);
        float halo = (0.5 * exp(-beside * 0.5) + 0.16 * exp(-beside * 0.10)) * edge;
        // Two layers at their own pace: where both are thick there is a cloud.
        float a = texture2D(clouds, vAt * vec2(0.0062, 0.0105) + vec2(-time * 0.0040, time * 0.0004)).r;
        float b = texture2D(clouds, vAt * vec2(0.0145, 0.0230) + vec2(-time * 0.0066, 0.37)).r;
        float thick = smoothstep(0.44, 0.80, a * 0.68 + b * 0.32) * edge;
        float veil = thick * 0.82;
        // Lit from behind: bright where they are thin and near the moon.
        float through = (0.95 * exp(-out_ * 0.13) + 0.10) * (1.0 - 0.72 * thick);
        vec3 cloud = vec3(0.012, 0.016, 0.030) + vec3(0.62, 0.50, 0.32) * through * through + vec3(0.10, 0.10, 0.11) * through;
        vec3 light = face * disc + vec3(1.0, 0.80, 0.46) * halo * (1.0 - disc);
        gl_FragColor = vec4(light * (1.0 - veil) + cloud * veil, disc + (1.0 - disc) * veil);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new Mesh(new PlaneGeometry(HALF * 2, HALF * 2), paint);
  sky.name = 'moon';
  sky.renderOrder = 12;
  const way = new Vector3(...SUN).normalize().multiplyScalar(FAR);
  area.scene.add(sky);
  area.onUpdate((dt) => {
    paint.uniforms.time.value += dt;
    const { x, z } = area.game.player.head();
    sky.position.set(x + way.x, way.y, z + way.z);
    sky.lookAt(x, 0, z);
  });
}
