// Gravel feathers into needles and bare soil at the road's shoulders, across both areas.
export const APPROACH_GROUND = `
  vec3 approachGround(vec2 p) {
    float drift = 0.5 + 0.32 * sin(p.x * 0.56 + p.y * 0.25) * sin(p.y * 0.42 - p.x * 0.29);
    float gravel = 1.0 - smoothstep(1.55, 3.75, abs(p.x) + (drift - 0.5) * 1.1);
    vec3 needles = mix(vec3(0.080, 0.061, 0.041), vec3(0.144, 0.150, 0.088), drift);
    return mix(needles, vec3(0.203, 0.154, 0.108) * (0.85 + drift * 0.23), gravel);
  }`;
