import { settings } from './settings';
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial } from 'three';

/** Round lights in the air, all drawn in one go: x, y, z and half the width of each in metres. With `soft` there is no bright middle: for the glow round something that is drawn itself. */
export function haloes(spots: number[][], color: Color, soft = false): Points {
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(spots.flatMap(([x, y, z]) => [x, y, z]), 3)).setAttribute('wide', new Float32BufferAttribute(spots.map((s) => s[3]), 1));
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { color: { value: color }, high: { value: 900 }, power: { value: 1 } },
    vertexShader: `attribute float wide; uniform float high; void main() {
      vec4 seen = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * seen;
      // Its light is in the air in front of it as well: a wall that it hangs on must not cut it.
      vec4 front = projectionMatrix * vec4(seen.xy, seen.z + min(0.35, wide * 0.6), 1.0);
      gl_Position.z = front.z / front.w * gl_Position.w;
      gl_PointSize = min(256.0, wide * high * projectionMatrix[1][1] / gl_Position.w);
    }`,
    fragmentShader: `uniform vec3 color; uniform float power; void main() {
      vec2 uv = gl_PointCoord - 0.5;
      float radius2 = dot(uv, uv);
      if (radius2 >= 0.25) discard;
      float out_ = sqrt(radius2) * 2.0;
      float soft = max(0.0, 1.0 - out_);
      float glow = ${soft ? 'soft * soft * soft' : 'soft * soft * soft * 0.7 + smoothstep(0.2, 0.06, out_)'};
      gl_FragColor = vec4(color * glow * power, 1.0);
      #include <colorspace_fragment>
    }`,
  });
  material.userData.bridgeEffect = soft ? 'haloSoft' : 'halo';
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 14;
  points.onBeforeRender = (renderer) => {
    geometry.setDrawRange(0, settings.batterySaver && soft ? 0 : spots.length);
    const target = renderer.getRenderTarget();
    material.uniforms.high.value = (target ? target.height : renderer.domElement.height) * (settings.batterySaver ? 0.72 : 1);
  };
  return points;
}
