import { CircleGeometry, Mesh, ShaderMaterial } from 'three';

export function recordingDot() {
  const material = new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: true,
    vertexShader: `
      varying vec2 radius;
      void main() {
        radius = position.xy;
        // A direction, not a place on the screen: the two eyes of a headset look through differently cut pictures, and would see two dots.
        gl_Position = projectionMatrix * vec4(position.xy * 0.011 + vec2(0.0, 0.46), -1.0, 0.0);
        gl_Position.z = 0.0;
      }`,
    fragmentShader: `
      varying vec2 radius;
      void main() {
        float edge = smoothstep(0.72, 0.92, length(radius));
        gl_FragColor = vec4(mix(vec3(1.0, 0.20, 0.16), vec3(0.32, 0.06, 0.05), edge), 1.0);
      }`,
  });
  const dot = new Mesh(new CircleGeometry(1, 16), material);
  dot.frustumCulled = false;
  dot.renderOrder = 1000;
  return dot;
}
